import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { jsonParse, NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

export type PitchContext = IExecuteFunctions | ILoadOptionsFunctions;

/** Entry point of the Pitch public API. */
const DEFAULT_BASE_URL = 'https://api.pitch.com';

/** Maximum page size accepted by the paginated list endpoints. */
export const PITCH_PAGE_SIZE_MAX = 100;

/** How often a pending asynchronous job is polled. */
const JOB_POLL_INTERVAL_MS = 2000;

const RATE_LIMIT_MESSAGE = 'The Pitch API rate limit was reached';

const RATE_LIMIT_DESCRIPTION =
	'All API keys of a user draw from one shared allowance. Wait a moment and retry, or space out the requests — the X-RateLimit-Remaining response header reports what is left.';

/**
 * Base URL from the credential — a hidden field that always holds the SaaS
 * entry point in real use, and lets the smoke tests point at a mock server.
 */
async function getBaseUrl(this: PitchContext): Promise<string> {
	const credentials = await this.getCredentials('pitchApi');
	const baseUrl = ((credentials.baseUrl as string | undefined) ?? '').trim() || DEFAULT_BASE_URL;
	return baseUrl.replace(/\/+$/, '');
}

/**
 * Human-readable message out of a Pitch error response. Most endpoints answer
 * `{"error": {"code", "message"}}`; auth failures answer a bare `{"message"}`.
 */
function extractPitchMessage(error: unknown): string | undefined {
	const data = (error as { response?: { data?: unknown } }).response?.data;
	if (data === null || data === undefined || typeof data !== 'object') {
		return undefined;
	}
	const envelope = (data as IDataObject).error;
	if (envelope !== null && typeof envelope === 'object') {
		const message = (envelope as IDataObject).message;
		if (typeof message === 'string' && message !== '') {
			return message;
		}
	}
	const message = (data as IDataObject).message;
	return typeof message === 'string' && message !== '' ? message : undefined;
}

/** HTTP status code carried by an error thrown from the n8n request helpers. */
function extractStatusCode(error: unknown): number | undefined {
	const fromResponse = (error as { response?: { status?: number } }).response?.status;
	if (typeof fromResponse === 'number') {
		return fromResponse;
	}
	const direct = (error as { statusCode?: number }).statusCode;
	return typeof direct === 'number' ? direct : undefined;
}

/**
 * Make an authenticated request against the Pitch API and return the parsed
 * JSON body. The endpoint is relative to `/api/v1`, e.g. `/templates`.
 */
export async function pitchApiRequest(
	this: PitchContext,
	method: IHttpRequestMethods,
	endpoint: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	const baseUrl = await getBaseUrl.call(this);
	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}/api/v1${endpoint}`,
		json: true,
	};
	if (body !== undefined) {
		options.body = body;
	}
	if (qs !== undefined && Object.keys(qs).length > 0) {
		options.qs = qs;
	}

	try {
		const response = await this.helpers.httpRequestWithAuthentication.call(
			this,
			'pitchApi',
			options,
		);
		return (response ?? {}) as IDataObject;
	} catch (error) {
		if (error instanceof NodeApiError) {
			// n8n's request helpers wrap HTTP failures into a NodeApiError before the
			// node sees them (Pitch's own message ends up in the description). Only
			// the generic 429 text is replaced with actionable guidance — the
			// constructor short-circuits on re-wrapping, so mutate in place.
			if (error.httpCode === '429') {
				error.message = RATE_LIMIT_MESSAGE;
				error.description = RATE_LIMIT_DESCRIPTION;
			}
			const alreadyWrapped = error;
			throw alreadyWrapped;
		}
		if (extractStatusCode(error) === 429) {
			throw new NodeApiError(this.getNode(), error as JsonObject, {
				message: RATE_LIMIT_MESSAGE,
				description: RATE_LIMIT_DESCRIPTION,
			});
		}
		const message = extractPitchMessage(error);
		throw new NodeApiError(
			this.getNode(),
			error as JsonObject,
			message !== undefined ? { message } : undefined,
		);
	}
}

/**
 * Fetch the items of a cursor-paginated list endpoint (`data` array plus a
 * `pagination.has_more`/`next_cursor` envelope). When `returnAll` is false,
 * stops after `limit` items.
 */
export async function pitchApiRequestPaginated(
	this: PitchContext,
	endpoint: string,
	qs: IDataObject,
	returnAll: boolean,
	limit: number,
): Promise<IDataObject[]> {
	const all: IDataObject[] = [];
	let cursor: string | undefined;

	for (;;) {
		const pageSize = returnAll
			? PITCH_PAGE_SIZE_MAX
			: Math.min(PITCH_PAGE_SIZE_MAX, limit - all.length);
		if (pageSize <= 0) {
			break;
		}
		const pageQs: IDataObject = { ...qs, limit: pageSize };
		if (cursor !== undefined) {
			pageQs.cursor = cursor;
		}
		const response = await pitchApiRequest.call(this, 'GET', endpoint, undefined, pageQs);
		const data = (response.data as IDataObject[]) ?? [];
		all.push(...data);

		const pagination = (response.pagination ?? {}) as IDataObject;
		if (
			data.length === 0 ||
			pagination.has_more !== true ||
			typeof pagination.next_cursor !== 'string'
		) {
			break;
		}
		if (!returnAll && all.length >= limit) {
			break;
		}
		cursor = pagination.next_cursor;
	}

	return returnAll ? all : all.slice(0, limit);
}

/**
 * Poll an asynchronous Pitch job until it completes and return the final job
 * object (with its `result`). Fails with the job's own error message when the
 * job errors, and treats `not-found` explicitly — the API answers HTTP 200
 * with that status for unknown job IDs instead of a 404.
 */
export async function waitForPitchJob(
	this: IExecuteFunctions,
	jobId: string,
	maxWaitTime: number,
	itemIndex: number,
): Promise<IDataObject> {
	// An expression can hand over anything — a non-numeric value would make the
	// NaN deadline unreachable and the poll loop run forever
	const maxWaitSeconds = Number(maxWaitTime);
	if (!Number.isFinite(maxWaitSeconds) || maxWaitSeconds <= 0) {
		throw new NodeOperationError(
			this.getNode(),
			`"${String(maxWaitTime)}" is not a valid Max Wait Time — give a number of seconds`,
			{ itemIndex },
		);
	}
	const deadline = Date.now() + maxWaitSeconds * 1000;
	for (;;) {
		const response = await pitchApiRequest.call(this, 'GET', `/jobs/${encodeURIComponent(jobId)}`);
		const job = (response.data ?? {}) as IDataObject;
		if (job.status === 'complete') {
			return job;
		}
		if (job.status === 'error') {
			const message = (job.error as IDataObject | undefined)?.message;
			throw new NodeOperationError(
				this.getNode(),
				`The Pitch job failed: ${typeof message === 'string' ? message : 'unknown error'}`,
				{ itemIndex },
			);
		}
		if (job.status === 'not-found') {
			throw new NodeOperationError(this.getNode(), `Pitch reports no job with ID ${jobId}`, {
				itemIndex,
			});
		}
		if (Date.now() >= deadline) {
			throw new NodeOperationError(
				this.getNode(),
				`The Pitch job did not finish within ${maxWaitSeconds} seconds — it keeps running server-side; check it later with the Job resource (job ID ${jobId})`,
				{ itemIndex },
			);
		}
		await sleep(JOB_POLL_INTERVAL_MS);
	}
}

/**
 * The job ID out of a job-starting response, with a hard failure when the
 * response carries none — polling `/jobs/undefined` would only produce a
 * misleading "no job with ID undefined" later.
 */
export function requireJobId(
	this: IExecuteFunctions,
	data: IDataObject,
	action: string,
	itemIndex: number,
): string {
	const jobId = data.job_id;
	if (typeof jobId !== 'string' || jobId === '') {
		throw new NodeOperationError(
			this.getNode(),
			`Pitch did not return a job ID for the ${action}`,
			{ itemIndex, description: `Response: ${JSON.stringify(data)}` },
		);
	}
	return jobId;
}

/** Split a comma-separated ID list into trimmed, non-empty entries. */
export function parseIdList(value: string): string[] {
	return value
		.split(',')
		.map((id) => id.trim())
		.filter((id) => id.length > 0);
}

/**
 * Read the Variables fixed collection (name/value rows) into the plain map the
 * API expects. Rows without a name are dropped.
 */
export function variablesFromUi(this: IExecuteFunctions, itemIndex: number): IDataObject {
	const rows = this.getNodeParameter('variablesUi.variable', itemIndex, []) as IDataObject[];
	const variables: IDataObject = {};
	for (const row of rows) {
		const name = typeof row.name === 'string' ? row.name.trim() : '';
		if (name === '') {
			continue;
		}
		variables[name] = row.value ?? '';
	}
	return variables;
}

/**
 * Parse a JSON parameter into an object or array of objects. n8n hands the
 * value over as a string when typed in the UI and as a parsed value when set
 * via expression — scalars and nulls (from either path) are rejected here so
 * they cannot surface as raw TypeErrors downstream.
 */
export function parseJsonParameter(
	this: IExecuteFunctions,
	parameterName: string,
	itemIndex: number,
): IDataObject | IDataObject[] {
	const shapeError = () =>
		new NodeOperationError(
			this.getNode(),
			`Parameter "${parameterName}" must contain a JSON object or an array of objects`,
			{ itemIndex },
		);
	const ensureShape = (value: unknown): IDataObject | IDataObject[] => {
		if (value === null || typeof value !== 'object') {
			throw shapeError();
		}
		if (
			Array.isArray(value) &&
			value.some((entry) => entry === null || typeof entry !== 'object' || Array.isArray(entry))
		) {
			throw shapeError();
		}
		return value as IDataObject | IDataObject[];
	};

	const raw = this.getNodeParameter(parameterName, itemIndex);
	if (typeof raw === 'object' && raw !== null) {
		return ensureShape(raw);
	}
	const text = String(raw ?? '').trim();
	if (text === '') {
		return {};
	}
	try {
		return ensureShape(jsonParse<unknown>(text));
	} catch (error) {
		if (error instanceof NodeOperationError) {
			const alreadyWrapped = error;
			throw alreadyWrapped;
		}
		throw new NodeOperationError(
			this.getNode(),
			`Parameter "${parameterName}" must contain valid JSON`,
			{ itemIndex },
		);
	}
}

/**
 * Convert an n8n dateTime parameter value to the ISO 8601 date-time string the
 * API expects, validating it on the way.
 */
export function toIsoDateTime(this: IExecuteFunctions, value: string, itemIndex: number): string {
	const ms = Date.parse(value);
	if (Number.isNaN(ms)) {
		throw new NodeOperationError(this.getNode(), `"${value}" is not a valid date`, { itemIndex });
	}
	return new Date(ms).toISOString();
}
