/**
 * End-to-end smoke test: runs the COMPILED node (dist/) against the in-process
 * mock Pitch API with a faithful stub of the n8n execution context.
 *
 * Build first, then run:  npm run build && npm run test:smoke
 */
const path = require('path');

const { NodeApiError } = require('n8n-workflow');

const { server, API_KEY } = require('./mock-pitch.js');

const PROJ = path.join(__dirname, '..', '..');
const { Pitch } = require(path.join(PROJ, 'dist/nodes/Pitch/Pitch.node.js'));

let PORT;
let assertions = 0;

async function httpRequest(options) {
	const url = new URL(options.url);
	for (const [k, v] of Object.entries(options.qs ?? {})) {
		url.searchParams.set(k, String(v));
	}
	const fetchOptions = { method: options.method ?? 'GET', headers: { ...(options.headers ?? {}) } };
	if (options.body !== undefined) {
		fetchOptions.body = JSON.stringify(options.body);
		fetchOptions.headers['Content-Type'] = 'application/json';
	}
	const response = await fetch(url, fetchOptions);
	const text = await response.text();
	const data = text === '' ? {} : JSON.parse(text);
	if (response.status >= 400) {
		// Same shape the n8n helpers surface for HTTP errors (axios-like)
		const error = new Error(`Request failed with status code ${response.status}`);
		error.response = { status: response.status, data };
		throw error;
	}
	return data;
}

function makeContext(params, items = [{ json: {} }], overrides = {}) {
	const credentials = {
		apiKey: API_KEY,
		baseUrl: `http://127.0.0.1:${PORT}/`, // trailing slash on purpose: must be trimmed
		...(overrides.credentials ?? {}),
	};
	return {
		getInputData: () => items,
		getNodeParameter: (name, _i, def) => {
			if (name in params) return params[name];
			if (def !== undefined) return def;
			throw new Error(`missing parameter: ${name}`);
		},
		getCurrentNodeParameter: (name) => params[name],
		getCredentials: async () => credentials,
		getNode: () => ({ name: 'Pitch', type: 'pitch', typeVersion: 1 }),
		continueOnFail: () => overrides.continueOnFail === true,
		helpers: {
			httpRequest,
			async httpRequestWithAuthentication(_credName, options) {
				try {
					return await httpRequest({
						...options,
						headers: { ...(options.headers ?? {}), 'X-API-KEY': credentials.apiKey },
					});
				} catch (error) {
					if (overrides.rawErrors === true) throw error;
					// Production n8n wraps HTTP failures into a NodeApiError before the
					// node sees them. Mirror that so the node's wrapped-error branch
					// (the one production exercises) is what gets tested
					throw new NodeApiError({ name: 'Pitch', type: 'pitch', typeVersion: 1 }, error);
				}
			},
			returnJsonArray: (data) => (Array.isArray(data) ? data.map((json) => ({ json })) : [{ json: data }]),
			constructExecutionMetaData: (items_, { itemData }) =>
				items_.map((it) => ({ ...it, pairedItem: itemData })),
		},
	};
}

function assert(cond, label) {
	assertions += 1;
	if (!cond) throw new Error(`ASSERTION FAILED: ${label}`);
	console.log(`  ok: ${label}`);
}

async function run(label, params, overrides = {}) {
	console.log(`\n== ${label}`);
	const node = new Pitch();
	const ctx = makeContext(params, [{ json: {} }], overrides);
	const [out] = await node.execute.call(ctx);
	return out;
}

async function expectError(label, params, messagePart, overrides = {}) {
	console.log(`\n== ${label}`);
	const node = new Pitch();
	const ctx = makeContext(params, [{ json: {} }], overrides);
	try {
		await node.execute.call(ctx);
	} catch (error) {
		// A wrapped NodeApiError may carry the API's own message in description
		const text = `${error.message} ${error.description ?? ''}`;
		assert(
			text.toLowerCase().includes(messagePart.toLowerCase()),
			`throws with "${messagePart}" (got: ${text.trim()})`,
		);
		return;
	}
	throw new Error(`ASSERTION FAILED: ${label} should have thrown`);
}

(async () => {
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	PORT = server.address().port;

	// --- Workspace ---
	{
		const out = await run('workspace.getCurrent', { resource: 'workspace', operation: 'getCurrent' });
		assert(out[0].json.name === 'Mock Workspace', 'workspace name returned');
		assert(out[0].json.received_api_key === API_KEY, 'X-API-KEY header sent');
		assert(out[0].pairedItem.item === 0, 'pairedItem set');
	}

	// --- Teamspaces: cursor pagination ---
	{
		const out = await run('teamspace.getAll returnAll (2 items per page)', {
			resource: 'teamspace', operation: 'getAll', returnAll: true,
		});
		assert(out.length === 3, 'all 3 teamspaces returned across pages');
	}
	{
		const out = await run('teamspace.getAll limit=2', {
			resource: 'teamspace', operation: 'getAll', returnAll: false, limit: 2,
		});
		assert(out.length === 2, 'limit respected');
	}
	{
		const out = await run('teamspace.get', {
			resource: 'teamspace', operation: 'get', teamspaceId: 'ts2',
		});
		assert(out[0].json.name === 'Marketing', 'teamspace fetched by ID');
	}

	// --- Folders ---
	{
		const out = await run('folder.getAll (private space)', {
			resource: 'folder', operation: 'getAll', teamspaceId: '', returnAll: true,
		});
		assert(out[0].json.folder_id === 'pf1', 'private-space folders listed when no teamspace given');
	}
	{
		const out = await run('folder.getAll (teamspace)', {
			resource: 'folder', operation: 'getAll', teamspaceId: 'ts1', returnAll: true,
		});
		assert(out[0].json.name === 'Folder of ts1', 'teamspace_id forwarded');
	}
	{
		const out = await run('folder.getAll (shared with me)', {
			resource: 'folder', operation: 'getAll', teamspaceId: '', returnAll: true,
			options: { sharedWithMe: true },
		});
		assert(out[0].json.folder_id === 'sf1', 'shared_with_me forwarded');
		assert(out[0].json.owner.name === 'Ada', 'folder owner returned');
	}
	await expectError('folder.getAll rejects Shared With Me together with a teamspace', {
		resource: 'folder', operation: 'getAll', teamspaceId: 'ts1', returnAll: true,
		options: { sharedWithMe: true },
	}, 'cannot be combined with a teamspace');
	{
		const out = await run('folder.create (teamspace, inside a folder)', {
			resource: 'folder', operation: 'create', name: 'Proposals',
			teamspaceId: 'ts1', parentFolderId: 'f1',
		});
		const body = server.lastFolderCreateBody;
		assert(body.name === 'Proposals', 'folder name sent');
		assert(body.teamspace_id === 'ts1' && body.parent_id === 'f1', 'teamspace and parent folder sent');
		assert(out[0].json.folder_id === 'new-folder', 'created folder returned');
	}
	{
		await run('folder.create (private space, top level)', {
			resource: 'folder', operation: 'create', name: 'Drafts', teamspaceId: '', parentFolderId: '',
		});
		const body = server.lastFolderCreateBody;
		assert(
			body.teamspace_id === undefined && body.parent_id === undefined,
			'empty teamspace and parent omitted (private space, top level)',
		);
	}
	await expectError('folder.create rejects an empty name', {
		resource: 'folder', operation: 'create', name: ' ', teamspaceId: '', parentFolderId: '',
	}, 'is empty');
	{
		const out = await run('folder.rename', {
			resource: 'folder', operation: 'rename', folderId: 'f1', name: 'New folder name',
		});
		assert(server.lastRenameBody.folder_id === 'f1', 'rename body carries folder_id');
		assert(out[0].json.previous_name === 'Old name', 'previous name returned');
	}

	// --- Templates ---
	{
		const out = await run('template.getAll + gallery', {
			resource: 'template', operation: 'getAll', returnAll: true,
			options: { includeGalleryTemplates: true },
		});
		assert(out.length === 2 && out[1].json.source === 'gallery', 'gallery templates included');
	}
	{
		const out = await run('template.getAll source=gallery', {
			resource: 'template', operation: 'getAll', returnAll: true,
			options: { source: 'gallery', includeGalleryTemplates: true },
		});
		assert(
			out.length === 1 && out[0].json.source === 'gallery',
			'source sent, deprecated flag dropped when source is set',
		);
	}
	{
		const out = await run('template.get', {
			resource: 'template', operation: 'get', templateId: 't1',
		});
		assert(out[0].json.variables[0].name === 'customer_name', 'template variables returned');
	}

	// --- Presentations ---
	{
		const out = await run('presentation.search', {
			resource: 'presentation', operation: 'search', query: 'Q3', limit: 10,
		});
		assert(out[0].json.title === 'Q3 result', 'search query forwarded');
		assert(out[0].json.received_limit === 10, 'search limit forwarded');
	}
	{
		const out = await run('presentation.get with content options', {
			resource: 'presentation', operation: 'get', presentationId: 'p1',
			options: { includeContent: true, includeVariables: true, includeMetadata: false },
		});
		assert(out[0].json.markdown.startsWith('# Slide 1'), 'markdown content included');
		assert(out[0].json.variables !== undefined, 'variables included');
		assert(out[0].json.metadata === undefined, 'metadata excluded on request');
	}
	{
		const out = await run('presentation.get with images', {
			resource: 'presentation', operation: 'get', presentationId: 'p1',
			options: { includeImages: true },
		});
		assert(out[0].json.images[0].slide_number === 1, 'slide images included');
	}
	{
		const out = await run('presentation.createFromTemplate (form variables, waits for job)', {
			resource: 'presentation', operation: 'createFromTemplate',
			templateId: 't1', jsonParameters: false, name: 'Q3 Review ACME',
			'variablesUi.variable': [{ name: 'customer_name', value: 'ACME' }],
			teamspaceId: 'ts1', folderId: 'f1', options: {},
		});
		const body = server.lastCreateBody;
		assert(body.template_id === 't1', 'template_id sent');
		assert(body.data[0].variables.customer_name === 'ACME', 'variables map built from rows');
		assert(body.teamspace_id === 'ts1' && body.folder_id === 'f1', 'target space and folder sent');
		assert(out[0].json.title === 'Deck created-1', 'created presentation enriched with a follow-up read');
	}
	{
		const out = await run('presentation.createFromTemplate (JSON batch of 2)', {
			resource: 'presentation', operation: 'createFromTemplate',
			templateId: 't1', jsonParameters: true,
			dataJson: '[{"name": "A", "variables": {"x": "1"}}, {"name": "B"}]',
			teamspaceId: '', folderId: '', options: {},
		});
		assert(server.lastCreateBody.teamspace_id === undefined, 'empty teamspace omitted (private space)');
		assert(out.length === 2, 'one output per created presentation');
	}
	{
		const out = await run('presentation.createFromTemplate (no wait)', {
			resource: 'presentation', operation: 'createFromTemplate',
			templateId: 't1', jsonParameters: false, name: 'Fire and forget',
			'variablesUi.variable': [], teamspaceId: '', folderId: '',
			options: { waitForCompletion: false },
		});
		assert(typeof out[0].json.job_id === 'string', 'job reference returned immediately');
	}
	{
		const out = await run('presentation.updateVariables (JSON)', {
			resource: 'presentation', operation: 'updateVariables',
			presentationId: 'p1', jsonParameters: true,
			variablesJson: '{"customer_name": "ACME"}', options: {},
		});
		assert(server.lastVariablesBody.presentation_id === 'p1', 'presentation_id sent');
		assert(out[0].json.status === 'complete', 'job followed to completion');
	}
	await expectError('presentation.updateVariables rejects an empty map', {
		resource: 'presentation', operation: 'updateVariables',
		presentationId: 'p1', jsonParameters: false, 'variablesUi.variable': [], options: {},
	}, 'at least one variable');
	{
		const out = await run('presentation.move (small, synchronous)', {
			resource: 'presentation', operation: 'move',
			presentationIds: 'p1, p2', targetTeamspaceId: 'ts2', targetFolderId: '', options: {},
		});
		assert(server.lastMoveBody.presentation_ids.length === 2, 'comma-separated IDs parsed');
		assert(server.lastMoveBody.target_teamspace_id === 'ts2', 'target teamspace sent');
		assert(out[0].json.status === 'complete' && out[0].json.moved_items === 2, 'synchronous move result');
	}
	{
		const out = await run('presentation.rename', {
			resource: 'presentation', operation: 'rename', presentationId: 'p1', name: 'Renamed deck',
		});
		assert(server.lastRenameBody.presentation_id === 'p1', 'rename body carries presentation_id');
		assert(out[0].json.name === 'Renamed deck', 'new name echoed');
	}

	// --- Folder move goes asynchronous and the job is followed ---
	{
		const out = await run('folder.move (large, follows the job)', {
			resource: 'folder', operation: 'move',
			folderIds: 'f1,f2,f3', targetTeamspaceId: '', targetFolderId: '', options: {},
		});
		assert(out[0].json.status === 'complete', 'asynchronous move polled to completion');
		assert(out[0].json.moved_items === 3, 'async move output matches the synchronous shape');
		assert(typeof out[0].json.job_id === 'string', 'job_id kept on the async path');
	}
	await expectError('folder.rename rejects a whitespace-only name', {
		resource: 'folder', operation: 'rename', folderId: 'f1', name: '   ',
	}, 'is empty');
	await expectError('createFromTemplate rejects empty Data (JSON)', {
		resource: 'presentation', operation: 'createFromTemplate',
		templateId: 't1', jsonParameters: true, dataJson: '[]',
		teamspaceId: '', folderId: '', options: {},
	}, 'at least one presentation');
	await expectError('updateVariables rejects non-object JSON', {
		resource: 'presentation', operation: 'updateVariables',
		presentationId: 'p1', jsonParameters: true, variablesJson: 'null', options: {},
	}, 'JSON object');
	await expectError('job.wait rejects a non-numeric Max Wait Time', {
		resource: 'job', operation: 'wait', jobId: 'job-error', options: { maxWaitTime: 'abc' },
	}, "not a valid 'Max Wait Time'");

	// --- Managed links ---
	{
		const out = await run('link.create with options', {
			resource: 'link', operation: 'create', presentationId: 'p1',
			additionalFields: {
				name: 'Investors', slug: 'investors',
				requirePasscode: true, passcode: 'secret', collectEngagementAnalytics: true,
				disableAfter: '2030-01-01T00:00:00.000Z',
			},
		});
		const body = server.lastLinkBody;
		assert(body.name === 'Investors' && body.slug === 'investors', 'name and slug at the top level');
		assert(body.options.require_passcode === true, 'toggles mapped to snake_case options');
		assert(body.options.passcode === 'secret', 'passcode inside options');
		assert(body.options.disable_after === '2030-01-01T00:00:00.000Z', 'expiry normalized to ISO 8601');
		assert(out[0].json.url.startsWith('https://pitch.com/v/'), 'created link returned');
	}
	{
		await run('link.create with a passcode alone', {
			resource: 'link', operation: 'create', presentationId: 'p1',
			additionalFields: { passcode: 'secret' },
		});
		assert(
			server.lastLinkBody.options.require_passcode === true,
			'a passcode alone implies require_passcode',
		);
	}
	await expectError('link.create rejects passcode with Require Passcode off', {
		resource: 'link', operation: 'create', presentationId: 'p1',
		additionalFields: { passcode: 'secret', requirePasscode: false },
	}, "'Require Passcode' is off");
	{
		const out = await run('link.getAll', {
			resource: 'link', operation: 'getAll', presentationId: 'p1',
		});
		assert(out.length === 2, 'both links returned as separate items');
	}
	{
		const out = await run('link.update disabled', {
			resource: 'link', operation: 'update', presentationId: 'p1', linkId: 'link-1',
			updateFields: { disabled: true },
		});
		assert(server.lastLinkUpdateBody.disabled === true, 'disabled flag sent');
		assert(out[0].json.disabled === true, 'updated link returned');
	}
	await expectError('link.update rejects an empty update', {
		resource: 'link', operation: 'update', presentationId: 'p1', linkId: 'link-1',
		updateFields: {},
	}, 'at least one field');
	{
		const out = await run('link.getAnalytics', {
			resource: 'link', operation: 'getAnalytics', presentationId: 'p1', linkId: 'link-1',
			options: { interval: '7-days', includeSlideBreakdown: true },
		});
		assert(out[0].json.received_interval === '7-days', 'interval forwarded');
		assert(out[0].json.received_breakdown === 'true', 'slide breakdown requested');
		assert(out[0].json.visits_count === 42, 'analytics unwrapped');
	}
	{
		const out = await run('link.getVisits returnAll (pagination)', {
			resource: 'link', operation: 'getVisits', presentationId: 'p1', linkId: 'link-1',
			returnAll: true,
		});
		assert(out.length === 3, 'all visits returned across pages');
	}
	{
		const out = await run('link.getVisit', {
			resource: 'link', operation: 'getVisit', presentationId: 'p1', linkId: 'link-1', visitId: 'v1',
		});
		assert(out[0].json.slides[0].time_seconds === 30, 'per-slide dwell time returned');
	}

	// --- Jobs ---
	{
		const out = await run('job.get unknown', {
			resource: 'job', operation: 'get', jobId: 'job-unknown',
		});
		assert(out[0].json.status === 'not-found', 'not-found status passed through on get');
	}
	await expectError('job.wait on an unknown job', {
		resource: 'job', operation: 'wait', jobId: 'job-unknown', options: { maxWaitTime: 5 },
	}, 'no job with ID');
	await expectError('job.wait surfaces the job error message', {
		resource: 'job', operation: 'wait', jobId: 'job-error', options: { maxWaitTime: 5 },
	}, 'not defined by the presentation');

	// --- Error handling (wrapped NodeApiError, as in production n8n) ---
	await expectError('429 becomes an actionable rate-limit error', {
		resource: 'presentation', operation: 'get', presentationId: 'rate-limited', options: {},
	}, 'rate limit');
	await expectError('404 surfaces the API message', {
		resource: 'presentation', operation: 'get', presentationId: 'missing', options: {},
	}, 'Presentation not found');

	// --- Error handling (raw transport errors, the fallback branch) ---
	await expectError('429 handled on the raw error path too', {
		resource: 'presentation', operation: 'get', presentationId: 'rate-limited', options: {},
	}, 'rate limit', { rawErrors: true });
	await expectError('404 message extracted on the raw error path too', {
		resource: 'presentation', operation: 'get', presentationId: 'missing', options: {},
	}, 'Presentation not found', { rawErrors: true });
	{
		const out = await run('continueOnFail turns the error into an item', {
			resource: 'presentation', operation: 'get', presentationId: 'missing', options: {},
		}, { continueOnFail: true });
		assert(typeof out[0].json.error === 'string', 'error captured as item on continueOnFail');
	}

	// --- loadOptions ---
	{
		console.log('\n== loadOptions');
		const node = new Pitch();
		const ctx = makeContext({ teamspaceId: 'ts1', targetTeamspaceId: '' });
		const templates = await node.methods.loadOptions.getTemplates.call(ctx);
		assert(
			templates.some((option) => option.name === 'Gallery Deck (Gallery)'),
			'gallery templates flagged in the dropdown',
		);
		assert(templates[0].name === 'Sales Deck', 'workspace templates listed before the gallery');
		const teamspaces = await node.methods.loadOptions.getTeamspacesWithPrivate.call(ctx);
		assert(teamspaces[0].name === 'Private Space' && teamspaces[0].value === '', 'private space first');
		assert(teamspaces.length === 4, 'all teamspaces listed after it');
		const folders = await node.methods.loadOptions.getFolders.call(ctx);
		assert(folders[0].value === '' && folders[1].name === 'Folder of ts1', 'folders follow the teamspace');
		const targetFolders = await node.methods.loadOptions.getTargetFolders.call(ctx);
		assert(targetFolders[1].name === 'Private Folder', 'target folders follow the target teamspace');
	}

	server.close();
	console.log(`\nAll ${assertions} assertions passed.`);
})().catch((error) => {
	console.error(`\n${error.message}`);
	process.exit(1);
});
