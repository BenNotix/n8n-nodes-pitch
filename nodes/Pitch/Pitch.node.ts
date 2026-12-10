import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { folderFields, folderOperations } from './descriptions/FolderDescription';
import { jobFields, jobOperations } from './descriptions/JobDescription';
import { linkFields, linkOperations } from './descriptions/LinkDescription';
import { presentationFields, presentationOperations } from './descriptions/PresentationDescription';
import { teamspaceFields, teamspaceOperations } from './descriptions/TeamspaceDescription';
import { templateFields, templateOperations } from './descriptions/TemplateDescription';
import { workspaceFields, workspaceOperations } from './descriptions/WorkspaceDescription';
import {
	parseIdList,
	parseJsonParameter,
	pitchApiRequest,
	pitchApiRequestPaginated,
	requireJobId,
	toIsoDateTime,
	variablesFromUi,
	waitForPitchJob,
} from './GenericFunctions';

/** Add a body/query param only when the user actually provided a value. */
function addIfSet(params: IDataObject, key: string, value: unknown): void {
	if (value === undefined || value === null || value === '') {
		return;
	}
	if (Array.isArray(value) && value.length === 0) {
		return;
	}
	params[key] = value;
}

/** Display names of the required ID and name parameters, for error messages. */
const PARAMETER_LABELS: Record<string, string> = {
	folderId: 'Folder ID',
	jobId: 'Job ID',
	linkId: 'Link ID',
	name: 'Name',
	presentationId: 'Presentation ID',
	teamspaceId: 'Teamspace',
	templateId: 'Template',
	visitId: 'Visit ID',
};

/** Sharing-link toggles, mapped from their UI name to the API option key. */
const LINK_OPTION_KEYS: Record<string, string> = {
	allowDuplication: 'allow_duplication',
	allowPdfDownload: 'allow_pdf_download',
	collectEngagementAnalytics: 'collect_engagement_analytics',
	requirePasscode: 'require_passcode',
	requireVisitorConsentForAnalytics: 'require_visitor_consent_for_analytics',
	requireVisitorEmail: 'require_visitor_email',
};

/** List the folders of a teamspace (or of the private space) for a dropdown. */
async function folderOptions(
	this: ILoadOptionsFunctions,
	teamspaceParameter: string,
): Promise<INodePropertyOptions[]> {
	const teamspaceId = this.getCurrentNodeParameter(teamspaceParameter) as string | undefined;
	const qs: IDataObject = {};
	addIfSet(qs, 'teamspace_id', teamspaceId);
	const folders = await pitchApiRequestPaginated.call(this, '/folders', qs, true, 0);
	return [
		{ name: 'Top Level (No Folder)', value: '' },
		...folders
			.map((folder) => ({
				name: (folder.name as string) ?? (folder.folder_id as string),
				value: folder.folder_id as string,
			}))
			.sort((a, b) => a.name.localeCompare(b.name)),
	];
}

/** List the teamspaces of the workspace for a dropdown. */
async function teamspaceOptions(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const teamspaces = await pitchApiRequestPaginated.call(this, '/teamspaces', {}, true, 0);
	return teamspaces
		.map((teamspace) => ({
			name: (teamspace.name as string) ?? (teamspace.teamspace_id as string),
			value: teamspace.teamspace_id as string,
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export class Pitch implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Pitch',
		name: 'pitch',
		icon: { light: 'file:../../icons/pitch.svg', dark: 'file:../../icons/pitch.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Interact with the presentations of your Pitch workspace',
		defaults: {
			name: 'Pitch',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		builderHint: {
			searchHint:
				'Creates Pitch presentations from templates with variables, reads their content as Markdown, and manages folders, sharing links and link analytics. Template IDs come from the Template resource, presentation IDs from Presentation Search, and teamspace IDs from the Teamspace resource.',
		},
		credentials: [
			{
				name: 'pitchApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Folder',
						value: 'folder',
						description:
							'Create, browse, rename and move the folders of a teamspace or the private space',
					},
					{
						name: 'Job',
						value: 'job',
						description:
							'Check or await the asynchronous jobs behind presentation creation and edits',
					},
					{
						name: 'Presentation',
						value: 'presentation',
						description:
							'Create presentations from templates, read their content, update variables, search, rename and move them',
					},
					{
						name: 'Presentation Link',
						value: 'link',
						description:
							'Create and manage sharing links, and read their engagement analytics and visits',
					},
					{
						name: 'Teamspace',
						value: 'teamspace',
						description: 'List the teamspaces of the workspace',
					},
					{
						name: 'Template',
						value: 'template',
						description: 'List the presentation templates and inspect their variables',
					},
					{
						name: 'Workspace',
						value: 'workspace',
						description: 'Get the current workspace with its plan usage and quotas',
					},
				],
				default: 'presentation',
			},
			...presentationOperations,
			...presentationFields,
			...linkOperations,
			...linkFields,
			...folderOperations,
			...folderFields,
			...templateOperations,
			...templateFields,
			...teamspaceOperations,
			...teamspaceFields,
			...workspaceOperations,
			...workspaceFields,
			...jobOperations,
			...jobFields,
		],
	};

	methods = {
		loadOptions: {
			async getTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const workspaceTemplates = await pitchApiRequestPaginated.call(
					this,
					'/templates',
					{ source: 'workspace' },
					true,
					0,
				);
				let galleryTemplates: IDataObject[] = [];
				try {
					galleryTemplates = await pitchApiRequestPaginated.call(
						this,
						'/templates',
						{ source: 'gallery' },
						true,
						0,
					);
				} catch {
					// The workspace admin can hide gallery templates: list the workspace ones only
				}
				const toOptions = (templates: IDataObject[], suffix: string): INodePropertyOptions[] =>
					templates
						.map((template) => ({
							name: `${template.name as string}${suffix}`,
							value: template.template_id as string,
						}))
						.sort((a, b) => a.name.localeCompare(b.name));
				// Workspace templates first, then Pitch's gallery, each sorted by name
				return [...toOptions(workspaceTemplates, ''), ...toOptions(galleryTemplates, ' (Gallery)')];
			},

			async getTeamspaces(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return await teamspaceOptions.call(this);
			},

			async getTeamspacesWithPrivate(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return [{ name: 'Private Space', value: '' }, ...(await teamspaceOptions.call(this))];
			},

			async getFolders(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return await folderOptions.call(this, 'teamspaceId');
			},

			async getTargetFolders(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return await folderOptions.call(this, 'targetTeamspaceId');
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0);
		const operation = this.getNodeParameter('operation', 0);

		// Read a required string parameter (ID or name), trimmed and validated as non-empty
		const getId = (parameterName: string, itemIndex: number): string => {
			const value = (this.getNodeParameter(parameterName, itemIndex) as string).trim();
			if (value === '') {
				const label = PARAMETER_LABELS[parameterName] ?? parameterName;
				throw new NodeOperationError(this.getNode(), `'${label}' is empty`, {
					itemIndex,
					description: `Enter a value for '${label}'`,
				});
			}
			return value;
		};

		// Build a sharing-link request body out of a create/update fields collection
		const buildLinkBody = (fields: IDataObject, itemIndex: number): IDataObject => {
			const body: IDataObject = {};
			addIfSet(body, 'name', fields.name);
			addIfSet(body, 'slug', fields.slug);
			if (fields.disabled !== undefined) {
				body.disabled = fields.disabled === true;
			}
			const options: IDataObject = {};
			for (const [uiKey, apiKey] of Object.entries(LINK_OPTION_KEYS)) {
				if (fields[uiKey] !== undefined) {
					options[apiKey] = fields[uiKey] === true;
				}
			}
			if (typeof fields.passcode === 'string' && fields.passcode !== '') {
				if (fields.requirePasscode === false) {
					throw new NodeOperationError(
						this.getNode(),
						"A passcode is set but 'Require Passcode' is off",
						{
							itemIndex,
							description: "Turn on 'Require Passcode', or remove the passcode",
						},
					);
				}
				// The API rejects a passcode without the toggle, so setting one implies it
				options.passcode = fields.passcode;
				options.require_passcode = true;
			}
			if (fields.disableAfter !== undefined) {
				// An emptied value clears the expiry (the API accepts null)
				options.disable_after =
					fields.disableAfter === ''
						? null
						: toIsoDateTime.call(this, fields.disableAfter as string, itemIndex);
			}
			if (Object.keys(options).length > 0) {
				body.options = options;
			}
			return body;
		};

		// Run a content move, following the job when the API goes asynchronous
		const moveContent = async (body: IDataObject, itemIndex: number): Promise<IDataObject> => {
			const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
			addIfSet(
				body,
				'target_teamspace_id',
				(this.getNodeParameter('targetTeamspaceId', itemIndex, '') as string).trim(),
			);
			addIfSet(
				body,
				'target_folder_id',
				(this.getNodeParameter('targetFolderId', itemIndex, '') as string).trim(),
			);
			const response = await pitchApiRequest.call(this, 'POST', '/content/move', body);
			const data = (response.data ?? {}) as IDataObject;
			if (
				data.status === 'in-progress' &&
				typeof data.job_id === 'string' &&
				options.waitForCompletion !== false
			) {
				const job = await waitForPitchJob.call(
					this,
					data.job_id,
					(options.maxWaitTime as number) ?? 120,
					itemIndex,
				);
				// Same output shape as a synchronous move (the server decides which
				// path a given move takes), so downstream expressions stay stable
				return {
					status: 'complete',
					...((job.result as IDataObject) ?? {}),
					job_id: data.job_id,
				};
			}
			return data;
		};

		for (let i = 0; i < items.length; i++) {
			try {
				let responseData: IDataObject | IDataObject[] | undefined;

				if (resource === 'presentation') {
					if (operation === 'createFromTemplate') {
						const templateId = getId('templateId', i);
						const jsonParameters = this.getNodeParameter('jsonParameters', i, false) as boolean;
						let data: IDataObject[];
						if (jsonParameters) {
							const raw = parseJsonParameter.call(this, 'dataJson', 'Data (JSON)', i);
							data = Array.isArray(raw) ? raw : [raw];
							if (data.length === 0) {
								throw new NodeOperationError(
									this.getNode(),
									"'Data (JSON)' must contain at least one presentation to create",
									{ itemIndex: i },
								);
							}
							for (const entry of data) {
								if (typeof entry.name !== 'string' || entry.name.trim() === '') {
									throw new NodeOperationError(
										this.getNode(),
										"Every entry of 'Data (JSON)' needs a non-empty 'name'",
										{ itemIndex: i },
									);
								}
							}
						} else {
							const name = (this.getNodeParameter('name', i) as string).trim();
							if (name === '') {
								throw new NodeOperationError(this.getNode(), 'The presentation name is empty', {
									itemIndex: i,
								});
							}
							const entry: IDataObject = { name };
							const variables = variablesFromUi.call(this, i);
							if (Object.keys(variables).length > 0) {
								entry.variables = variables;
							}
							data = [entry];
						}

						const body: IDataObject = { template_id: templateId, data };
						addIfSet(
							body,
							'teamspace_id',
							(this.getNodeParameter('teamspaceId', i, '') as string).trim(),
						);
						addIfSet(
							body,
							'folder_id',
							(this.getNodeParameter('folderId', i, '') as string).trim(),
						);

						const response = await pitchApiRequest.call(
							this,
							'POST',
							'/presentations/batch-create-jobs',
							body,
						);
						const jobRef = (response.data ?? {}) as IDataObject;
						const options = this.getNodeParameter('options', i, {}) as IDataObject;
						if (options.waitForCompletion === false) {
							responseData = jobRef;
						} else {
							const job = await waitForPitchJob.call(
								this,
								requireJobId.call(this, jobRef, 'presentation creation', i),
								(options.maxWaitTime as number) ?? 120,
								i,
							);
							const created =
								((job.result as IDataObject | undefined)?.presentations as IDataObject[]) ?? [];
							// Return the created presentations with their titles and URLs,
							// falling back to the bare ID if a follow-up read is not allowed.
							// When the shared rate limit trips mid-list, stop hammering it:
							// the remaining items keep their bare ID too.
							const enriched: IDataObject[] = [];
							let enrichmentStopped = false;
							for (const presentation of created) {
								const presentationId = presentation.presentation_id as string;
								if (enrichmentStopped) {
									enriched.push({ presentation_id: presentationId });
									continue;
								}
								try {
									const full = await pitchApiRequest.call(
										this,
										'GET',
										`/presentations/${encodeURIComponent(presentationId)}`,
									);
									enriched.push((full.data ?? { presentation_id: presentationId }) as IDataObject);
								} catch (error) {
									if (error instanceof NodeApiError && error.httpCode === '429') {
										enrichmentStopped = true;
									}
									enriched.push({ presentation_id: presentationId });
								}
							}
							responseData = enriched;
						}
					} else if (operation === 'get') {
						const presentationId = getId('presentationId', i);
						const options = this.getNodeParameter('options', i, {}) as IDataObject;
						const qs: IDataObject = {};
						if (options.includeContent === true) {
							qs.include_content = true;
						}
						if (options.includeImages === true) {
							qs.include_images = true;
						}
						if (options.includeHiddenSlides === true) {
							qs.include_hidden_slides = true;
						}
						if (options.includeMetadata === false) {
							qs.include_metadata = false;
						}
						if (options.includeVariables === true) {
							qs.include_variables = true;
						}
						const response = await pitchApiRequest.call(
							this,
							'GET',
							`/presentations/${encodeURIComponent(presentationId)}`,
							undefined,
							qs,
						);
						responseData = (response.data ?? {}) as IDataObject;
					} else if (operation === 'move') {
						const ids = parseIdList(this.getNodeParameter('presentationIds', i) as string);
						if (ids.length === 0) {
							throw new NodeOperationError(this.getNode(), 'No presentation ID given', {
								itemIndex: i,
							});
						}
						responseData = await moveContent({ presentation_ids: ids }, i);
					} else if (operation === 'rename') {
						const presentationId = getId('presentationId', i);
						const name = getId('name', i);
						const response = await pitchApiRequest.call(this, 'POST', '/content/rename', {
							presentation_id: presentationId,
							name,
						});
						responseData = (response.data ?? {}) as IDataObject;
					} else if (operation === 'search') {
						const query = this.getNodeParameter('query', i) as string;
						const limit = this.getNodeParameter('limit', i, 50) as number;
						const response = await pitchApiRequest.call(
							this,
							'GET',
							'/presentations/search-by-title',
							undefined,
							{ query, limit },
						);
						responseData = (response.data as IDataObject[]) ?? [];
					} else if (operation === 'updateVariables') {
						const presentationId = getId('presentationId', i);
						const jsonParameters = this.getNodeParameter('jsonParameters', i, false) as boolean;
						let variables: IDataObject;
						if (jsonParameters) {
							const raw = parseJsonParameter.call(this, 'variablesJson', 'Variables (JSON)', i);
							if (Array.isArray(raw)) {
								throw new NodeOperationError(
									this.getNode(),
									"'Variables (JSON)' must be an object mapping names to values, not an array",
									{ itemIndex: i },
								);
							}
							variables = raw;
						} else {
							variables = variablesFromUi.call(this, i);
						}
						if (Object.keys(variables).length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Define at least one variable to update',
								{ itemIndex: i },
							);
						}
						const response = await pitchApiRequest.call(
							this,
							'POST',
							'/presentations/update-variables-jobs',
							{ presentation_id: presentationId, variables },
						);
						const jobRef = (response.data ?? {}) as IDataObject;
						const options = this.getNodeParameter('options', i, {}) as IDataObject;
						if (options.waitForCompletion === false) {
							responseData = jobRef;
						} else {
							responseData = await waitForPitchJob.call(
								this,
								requireJobId.call(this, jobRef, 'variable update', i),
								(options.maxWaitTime as number) ?? 120,
								i,
							);
						}
					}
				} else if (resource === 'link') {
					const presentationId = getId('presentationId', i);
					const linkBase = `/presentations/${encodeURIComponent(presentationId)}/managed-links`;

					if (operation === 'create') {
						const fields = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
						const response = await pitchApiRequest.call(
							this,
							'POST',
							linkBase,
							buildLinkBody(fields, i),
						);
						responseData = (response.managed_link ?? response) as IDataObject;
					} else if (operation === 'getAll') {
						const response = await pitchApiRequest.call(this, 'GET', linkBase);
						responseData = (response.managed_links as IDataObject[]) ?? [];
					} else if (operation === 'update') {
						const linkId = getId('linkId', i);
						const fields = this.getNodeParameter('updateFields', i, {}) as IDataObject;
						const body = buildLinkBody(fields, i);
						if (Object.keys(body).length === 0) {
							throw new NodeOperationError(this.getNode(), 'Set at least one field to update', {
								itemIndex: i,
							});
						}
						const response = await pitchApiRequest.call(
							this,
							'POST',
							`${linkBase}/${encodeURIComponent(linkId)}`,
							body,
						);
						responseData = (response.managed_link ?? response) as IDataObject;
					} else if (operation === 'getAnalytics') {
						const linkId = getId('linkId', i);
						const options = this.getNodeParameter('options', i, {}) as IDataObject;
						const qs: IDataObject = {};
						addIfSet(qs, 'interval', options.interval);
						if (options.includeSlideBreakdown === true) {
							qs.include_slide_breakdown = true;
						}
						const response = await pitchApiRequest.call(
							this,
							'GET',
							`${linkBase}/${encodeURIComponent(linkId)}/analytics`,
							undefined,
							qs,
						);
						responseData = (response.analytics ?? response) as IDataObject;
					} else if (operation === 'getVisits') {
						const linkId = getId('linkId', i);
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = this.getNodeParameter('limit', i, 50) as number;
						responseData = await pitchApiRequestPaginated.call(
							this,
							`${linkBase}/${encodeURIComponent(linkId)}/visits`,
							{},
							returnAll,
							limit,
						);
					} else if (operation === 'getVisit') {
						const linkId = getId('linkId', i);
						const visitId = getId('visitId', i);
						const response = await pitchApiRequest.call(
							this,
							'GET',
							`${linkBase}/${encodeURIComponent(linkId)}/visits/${encodeURIComponent(visitId)}`,
						);
						responseData = (response.visit ?? response) as IDataObject;
					}
				} else if (resource === 'folder') {
					if (operation === 'create') {
						const body: IDataObject = { name: getId('name', i) };
						addIfSet(
							body,
							'teamspace_id',
							(this.getNodeParameter('teamspaceId', i, '') as string).trim(),
						);
						addIfSet(
							body,
							'parent_id',
							(this.getNodeParameter('parentFolderId', i, '') as string).trim(),
						);
						const response = await pitchApiRequest.call(this, 'POST', '/folders', body);
						responseData = (response.data ?? {}) as IDataObject;
					} else if (operation === 'getAll') {
						const teamspaceId = (this.getNodeParameter('teamspaceId', i, '') as string).trim();
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = this.getNodeParameter('limit', i, 50) as number;
						const options = this.getNodeParameter('options', i, {}) as IDataObject;
						const qs: IDataObject = {};
						addIfSet(qs, 'teamspace_id', teamspaceId);
						if (options.sharedWithMe === true) {
							if (teamspaceId !== '') {
								throw new NodeOperationError(
									this.getNode(),
									"'Shared With Me' cannot be combined with a teamspace",
									{
										itemIndex: i,
										description:
											"Set 'Teamspace' to Private Space, or turn off 'Shared With Me' to list the folders of the teamspace",
									},
								);
							}
							qs.shared_with_me = true;
						}
						responseData = await pitchApiRequestPaginated.call(
							this,
							'/folders',
							qs,
							returnAll,
							limit,
						);
					} else if (operation === 'move') {
						const ids = parseIdList(this.getNodeParameter('folderIds', i) as string);
						if (ids.length === 0) {
							throw new NodeOperationError(this.getNode(), 'No folder ID given', {
								itemIndex: i,
							});
						}
						responseData = await moveContent({ folder_ids: ids }, i);
					} else if (operation === 'rename') {
						const folderId = getId('folderId', i);
						const name = getId('name', i);
						const response = await pitchApiRequest.call(this, 'POST', '/content/rename', {
							folder_id: folderId,
							name,
						});
						responseData = (response.data ?? {}) as IDataObject;
					}
				} else if (resource === 'template') {
					if (operation === 'get') {
						const templateId = getId('templateId', i);
						const response = await pitchApiRequest.call(
							this,
							'GET',
							`/templates/${encodeURIComponent(templateId)}`,
						);
						responseData = (response.data ?? {}) as IDataObject;
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = this.getNodeParameter('limit', i, 50) as number;
						const options = this.getNodeParameter('options', i, {}) as IDataObject;
						const qs: IDataObject = {};
						if (typeof options.source === 'string' && options.source !== '') {
							qs.source = options.source;
						} else if (options.includeGalleryTemplates === true) {
							// Deprecated by the API in favor of source, kept for existing workflows
							qs.include_gallery_templates = true;
						}
						responseData = await pitchApiRequestPaginated.call(
							this,
							'/templates',
							qs,
							returnAll,
							limit,
						);
					}
				} else if (resource === 'teamspace') {
					if (operation === 'get') {
						const teamspaceId = getId('teamspaceId', i);
						const response = await pitchApiRequest.call(
							this,
							'GET',
							`/teamspaces/${encodeURIComponent(teamspaceId)}`,
						);
						responseData = (response.data ?? {}) as IDataObject;
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = this.getNodeParameter('limit', i, 50) as number;
						responseData = await pitchApiRequestPaginated.call(
							this,
							'/teamspaces',
							{},
							returnAll,
							limit,
						);
					}
				} else if (resource === 'workspace') {
					if (operation === 'getCurrent') {
						const response = await pitchApiRequest.call(this, 'GET', '/workspaces/current');
						responseData = (response.data ?? {}) as IDataObject;
					}
				} else if (resource === 'job') {
					if (operation === 'get') {
						const jobId = getId('jobId', i);
						const response = await pitchApiRequest.call(
							this,
							'GET',
							`/jobs/${encodeURIComponent(jobId)}`,
						);
						responseData = (response.data ?? {}) as IDataObject;
					} else if (operation === 'wait') {
						const jobId = getId('jobId', i);
						const options = this.getNodeParameter('options', i, {}) as IDataObject;
						responseData = await waitForPitchJob.call(
							this,
							jobId,
							(options.maxWaitTime as number) ?? 120,
							i,
						);
					}
				}

				if (responseData === undefined) {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not supported for resource "${resource}"`,
						{ itemIndex: i },
					);
				}

				const executionData = this.helpers.constructExecutionMetaData(
					this.helpers.returnJsonArray(responseData),
					{ itemData: { item: i } },
				);
				returnData.push(...executionData);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeApiError || error instanceof NodeOperationError) {
					// Attach the failing item so multi-item runs stay debuggable. The
					// NodeApiError constructor short-circuits on re-wrapping, so the
					// context must be set in place
					const context = error.context as { itemIndex?: number };
					context.itemIndex ??= i;
					const alreadyWrapped = error;
					throw alreadyWrapped;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
