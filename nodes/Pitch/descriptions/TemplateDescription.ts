import type { INodeProperties } from 'n8n-workflow';

export const templateOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['template'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description:
					"Get a template with its variables, whether from the workspace or Pitch's gallery",
				action: 'Get a template',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description:
					"List the published workspace templates, optionally with Pitch's built-in gallery templates",
				action: 'Get many templates',
			},
		],
		default: 'getAll',
	},
];

export const templateFields: INodeProperties[] = [
	// ----------------------------------------
	//             template: get
	// ----------------------------------------
	{
		displayName: 'Template Name or ID',
		name: 'templateId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTemplates' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['template'], operation: ['get'] } },
	},

	// ----------------------------------------
	//           template: getAll
	// ----------------------------------------
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['template'], operation: ['getAll'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1 },
		description: 'Max number of results to return',
		displayOptions: {
			show: { resource: ['template'], operation: ['getAll'], returnAll: [false] },
		},
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: { resource: ['template'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Include Gallery Templates',
				name: 'includeGalleryTemplates',
				type: 'boolean',
				default: false,
				description:
					'Whether to also include Pitch\'s built-in gallery templates after the workspace templates. Every template carries a source of "workspace" or "gallery". Ignored when \'Source\' is set. Rejected when the workspace admin has hidden gallery templates.',
			},
			{
				displayName: 'Source',
				name: 'source',
				type: 'options',
				options: [
					{
						name: 'Gallery',
						value: 'gallery',
						description: "Pitch's built-in gallery templates only",
					},
					{
						name: 'Workspace',
						value: 'workspace',
						description: 'The published templates of your workspace only',
					},
				],
				default: 'workspace',
				description:
					'Which templates to list. Gallery is rejected when the workspace admin has hidden gallery templates.',
			},
		],
	},
];
