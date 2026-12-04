/**
 * In-process mock of the Pitch public API (https://api.pitch.com/api/v1),
 * faithful to the OpenAPI 3.1 spec: cursor pagination envelopes, asynchronous
 * job polling, the managed-link response shapes and the two error formats.
 */
const http = require('http');

const API_KEY = 'test-api-key';

/** Scripted job sequences: each GET /jobs/{id} shifts the next state. */
const jobStates = new Map();
let jobCounter = 0;

function scheduleJob(prefix, states) {
	jobCounter += 1;
	const jobId = `${prefix}-${jobCounter}`;
	jobStates.set(jobId, states.map((state) => ({ job_id: jobId, ...state })));
	return jobId;
}

const TEAMSPACES = [
	{ teamspace_id: 'ts1', workspace_id: 'ws1', name: 'Sales', join_policy: 'open' },
	{ teamspace_id: 'ts2', workspace_id: 'ws1', name: 'Marketing', join_policy: 'open' },
	{ teamspace_id: 'ts3', workspace_id: 'ws1', name: 'Product', join_policy: 'invite-only' },
];

const VISITS = [
	{ visit_id: 'v1', at: '2026-08-20T10:00:00Z', duration_seconds: 60, tracking_level: 'advanced' },
	{ visit_id: 'v2', at: '2026-08-19T10:00:00Z', duration_seconds: 30, tracking_level: 'basic' },
	{ visit_id: 'v3', at: '2026-08-18T10:00:00Z', duration_seconds: 15, tracking_level: 'basic' },
];

function json(res, status, body) {
	const payload = JSON.stringify(body);
	res.writeHead(status, { 'Content-Type': 'application/json' });
	res.end(payload);
}

/**
 * Slice a list into a `{data, pagination}` page driven by limit + cursor.
 * `pageCap` lets a route serve pages smaller than the requested limit, so the
 * client's cursor-following actually gets exercised.
 */
function paginate(list, query, pageCap = 100) {
	const limit = Math.min(Number(query.get('limit') ?? 20), pageCap);
	const offset = Number(query.get('cursor') ?? 0);
	const page = list.slice(offset, offset + limit);
	const hasMore = offset + page.length < list.length;
	const pagination = { has_more: hasMore };
	if (hasMore) {
		pagination.next_cursor = String(offset + page.length);
	}
	return { data: page, pagination };
}

async function readBody(req) {
	const chunks = [];
	for await (const chunk of req) {
		chunks.push(chunk);
	}
	const text = Buffer.concat(chunks).toString('utf8');
	return text === '' ? {} : JSON.parse(text);
}

const server = http.createServer((req, res) => {
	handle(req, res).catch((error) => {
		json(res, 500, { error: { message: `mock crashed: ${error.message}` } });
	});
});

async function handle(req, res) {
	const url = new URL(req.url, 'http://mock');
	const path = url.pathname;
	const query = url.searchParams;

	if (req.headers['x-api-key'] !== API_KEY) {
		// Bare top-level message, as observed live on unauthenticated requests
		return json(res, 401, { message: 'Missing API key in request' });
	}

	// --- Workspace ---
	if (path === '/api/v1/workspaces/current') {
		return json(res, 200, {
			data: {
				workspace_id: 'ws1',
				name: 'Mock Workspace',
				member_count: 3,
				usage: { included_ai: { quota: 100, usage: 5 } },
				received_api_key: req.headers['x-api-key'],
			},
		});
	}

	// --- Teamspaces ---
	if (path === '/api/v1/teamspaces') {
		return json(res, 200, paginate(TEAMSPACES, query, 2));
	}
	const teamspaceMatch = path.match(/^\/api\/v1\/teamspaces\/([^/]+)$/);
	if (teamspaceMatch) {
		const teamspace = TEAMSPACES.find((entry) => entry.teamspace_id === teamspaceMatch[1]);
		if (!teamspace) {
			return json(res, 404, { error: { message: 'Teamspace not found' } });
		}
		return json(res, 200, { data: teamspace });
	}

	// --- Folders ---
	if (path === '/api/v1/folders' && req.method === 'POST') {
		const body = await readBody(req);
		server.lastFolderCreateBody = body;
		return json(res, 201, {
			data: {
				folder_id: 'new-folder',
				parent_id: body.parent_id ?? null,
				name: body.name,
				created_at: '2026-12-04T09:00:00Z',
				updated_at: '2026-12-04T09:00:00Z',
			},
		});
	}
	if (path === '/api/v1/folders') {
		const teamspaceId = query.get('teamspace_id');
		if (teamspaceId && query.get('shared_with_me') === 'true') {
			return json(res, 400, {
				error: { message: 'shared_with_me cannot be combined with teamspace_id' },
			});
		}
		let folders;
		if (query.get('shared_with_me') === 'true') {
			folders = [
				{ folder_id: 'sf1', parent_id: null, name: 'Shared Folder', owner: { id: 'u2', name: 'Ada' } },
			];
		} else if (teamspaceId) {
			folders = [{ folder_id: 'f1', parent_id: null, name: `Folder of ${teamspaceId}` }];
		} else {
			folders = [{ folder_id: 'pf1', parent_id: null, name: 'Private Folder' }];
		}
		return json(res, 200, paginate(folders, query));
	}

	// --- Templates ---
	if (path === '/api/v1/templates') {
		const workspace = [{ template_id: 't1', name: 'Sales Deck', source: 'workspace' }];
		const gallery = [{ template_id: 't2', name: 'Gallery Deck', source: 'gallery' }];
		const source = query.get('source');
		let templates;
		if (source === 'gallery') {
			templates = gallery;
		} else if (source === 'workspace') {
			templates = workspace;
		} else if (query.get('include_gallery_templates') === 'true') {
			templates = [...workspace, ...gallery];
		} else {
			templates = workspace;
		}
		return json(res, 200, paginate(templates, query));
	}
	const templateMatch = path.match(/^\/api\/v1\/templates\/([^/]+)$/);
	if (templateMatch) {
		return json(res, 200, {
			data: {
				template_id: templateMatch[1],
				name: 'Sales Deck',
				variables: [
					{ id: 'var1', name: 'customer_name', value: 'placeholder', variable_type: 'text' },
				],
			},
		});
	}

	// --- Presentations ---
	if (path === '/api/v1/presentations/search-by-title') {
		return json(res, 200, {
			data: [
				{
					presentation_id: 'p1',
					title: `${query.get('query')} result`,
					breadcrumb: [{ name: 'Sales', teamspace_id: 'ts1' }],
					received_limit: Number(query.get('limit')),
				},
			],
		});
	}
	if (path === '/api/v1/presentations/batch-create-jobs' && req.method === 'POST') {
		const body = await readBody(req);
		server.lastCreateBody = body;
		const presentations = body.data.map((entry, index) => ({
			presentation_id: `created-${index + 1}`,
		}));
		const jobId = scheduleJob('job-create', [
			{ job_type: 'create-presentation-with-variables', status: 'in-progress' },
			{ job_type: 'create-presentation-with-variables', status: 'complete', result: { presentations } },
		]);
		return json(res, 201, { data: { job_id: jobId, status: 'in-progress' } });
	}
	if (path === '/api/v1/presentations/update-variables-jobs' && req.method === 'POST') {
		const body = await readBody(req);
		server.lastVariablesBody = body;
		const jobId = scheduleJob('job-vars', [
			{
				job_type: 'update-presentation-variables',
				status: 'complete',
				result: { presentation_id: body.presentation_id },
			},
		]);
		return json(res, 201, { data: { job_id: jobId, status: 'in-progress' } });
	}

	// --- Content ---
	if (path === '/api/v1/content/rename' && req.method === 'POST') {
		const body = await readBody(req);
		server.lastRenameBody = body;
		return json(res, 200, { data: { ...body, previous_name: 'Old name' } });
	}
	if (path === '/api/v1/content/move' && req.method === 'POST') {
		const body = await readBody(req);
		server.lastMoveBody = body;
		const total = (body.presentation_ids ?? []).length + (body.folder_ids ?? []).length;
		if (total >= 3) {
			const jobId = scheduleJob('job-move', [
				{ job_type: 'move-content', status: 'in-progress', progress: { moved_items: 1, total_items: total } },
				{ job_type: 'move-content', status: 'complete', result: { moved_items: total, total_items: total } },
			]);
			return json(res, 200, { data: { status: 'in-progress', job_id: jobId, total_items: total } });
		}
		return json(res, 200, { data: { status: 'complete', moved_items: total, total_items: total } });
	}

	// --- Managed links ---
	const linksMatch = path.match(/^\/api\/v1\/presentations\/([^/]+)\/managed-links(?:\/(.*))?$/);
	if (linksMatch) {
		const presentationId = linksMatch[1];
		const rest = linksMatch[2];
		if (rest === undefined || rest === '') {
			if (req.method === 'POST') {
				const body = await readBody(req);
				server.lastLinkBody = body;
				return json(res, 201, {
					managed_link: {
						id: 'link-1',
						presentation_id: presentationId,
						name: body.name ?? 'Mock deck',
						slug: body.slug ?? null,
						url: 'https://pitch.com/v/mock-abc123',
						disabled: false,
						options: body.options ?? {},
						created_at: '2026-08-24T09:00:00Z',
					},
				});
			}
			return json(res, 200, {
				managed_links: [
					{ id: 'link-1', presentation_id: presentationId, name: 'Link A', disabled: false },
					{ id: 'link-2', presentation_id: presentationId, name: 'Link B', disabled: true },
				],
			});
		}
		const analyticsMatch = rest.match(/^([^/]+)\/analytics$/);
		if (analyticsMatch) {
			return json(res, 200, {
				analytics: {
					presentation_id: presentationId,
					link_id: analyticsMatch[1],
					visits_count: 42,
					received_interval: query.get('interval'),
					received_breakdown: query.get('include_slide_breakdown'),
				},
			});
		}
		const visitMatch = rest.match(/^([^/]+)\/visits\/([^/]+)$/);
		if (visitMatch) {
			return json(res, 200, {
				visit: {
					visit_id: visitMatch[2],
					at: '2026-08-20T10:00:00Z',
					slides: [{ slide_id: 's1', slide_number: 1, views_count: 2, time_seconds: 30 }],
				},
			});
		}
		const visitsMatch = rest.match(/^([^/]+)\/visits$/);
		if (visitsMatch) {
			return json(res, 200, paginate(VISITS, query, 2));
		}
		const linkIdMatch = rest.match(/^([^/]+)$/);
		if (linkIdMatch && req.method === 'POST') {
			const body = await readBody(req);
			server.lastLinkUpdateBody = body;
			return json(res, 200, {
				managed_link: {
					id: linkIdMatch[1],
					presentation_id: presentationId,
					disabled: body.disabled ?? false,
					options: body.options ?? {},
				},
			});
		}
	}
	const presentationMatch = path.match(/^\/api\/v1\/presentations\/([^/]+)$/);
	if (presentationMatch) {
		const id = presentationMatch[1];
		if (id === 'rate-limited') {
			return json(res, 429, { error: { message: 'Too many requests' } });
		}
		if (id === 'missing') {
			return json(res, 404, { error: { code: 'not_found', message: 'Presentation not found' } });
		}
		const data = {
			presentation_id: id,
			title: `Deck ${id}`,
			editor_url: `https://app.pitch.com/app/presentation/${id}`,
			player_url: `https://pitch.com/v/${id}`,
		};
		if (query.get('include_content') === 'true') {
			data.markdown = '# Slide 1\n\nHello';
		}
		if (query.get('include_images') === 'true') {
			data.images = [
				{ slide_id: 's1', slide_number: 1, url: 'https://images.pitch.com/a.png', library_name: null },
			];
		}
		if (query.get('include_variables') === 'true') {
			data.variables = [{ name: 'customer_name', value: 'ACME' }];
		}
		if (query.get('include_metadata') !== 'false') {
			data.metadata = { breadcrumb: [{ name: 'Sales', teamspace_id: 'ts1' }] };
		}
		return json(res, 200, { data });
	}

	// --- Jobs ---
	const jobMatch = path.match(/^\/api\/v1\/jobs\/([^/]+)$/);
	if (jobMatch) {
		const jobId = jobMatch[1];
		if (jobId === 'job-error') {
			return json(res, 200, {
				data: {
					job_id: jobId,
					job_type: 'update-presentation-variables',
					status: 'error',
					error: { message: 'Variable "quarter" is not defined by the presentation' },
				},
			});
		}
		const states = jobStates.get(jobId);
		if (!states) {
			// The real API answers 200 with a not-found status, never a 404
			return json(res, 200, { data: { job_id: jobId, status: 'not-found' } });
		}
		const state = states.length > 1 ? states.shift() : states[0];
		return json(res, 200, { data: state });
	}

	return json(res, 404, { error: { message: `mock has no route for ${req.method} ${path}` } });
}

module.exports = { server, API_KEY };
