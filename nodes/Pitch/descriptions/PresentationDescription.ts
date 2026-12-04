import type { INodeProperties } from 'n8n-workflow';

export const presentationOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['presentation'] } },
		options: [
			{
				name: 'Create From Template',
				value: 'createFromTemplate',
				description:
					'Create one or more presentations from a template, substituting variable values',
				action: 'Create presentations from a template',
			},
			{
				name: 'Get',
				value: 'get',
				description:
					'Get a presentation: its editor and player URLs, metadata, variables, content as Markdown and images',
				action: 'Get a presentation',
			},
			{
				name: 'Move',
				value: 'move',
				description: 'Move presentations into a teamspace, folder or your private space',
				action: 'Move presentations',
			},
			{
				name: 'Rename',
				value: 'rename',
				description: 'Rename a presentation (its file name, not the title on its slides)',
				action: 'Rename a presentation',
			},
			{
				name: 'Search',
				value: 'search',
				description: 'Search presentations by title, across everything the API key can access',
				action: 'Search presentations by title',
			},
			{
				name: 'Update Variables',
				value: 'updateVariables',
				description: 'Update the text variables of an existing presentation',
				action: 'Update presentation variables',
			},
		],
		default: 'get',
	},
];

export const presentationFields: INodeProperties[] = [
	// ----------------------------------------
	//     presentation: createFromTemplate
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
		displayOptions: { show: { resource: ['presentation'], operation: ['createFromTemplate'] } },
	},
	{
		displayName: 'JSON Parameters',
		name: 'jsonParameters',
		type: 'boolean',
		default: false,
		description:
			'Whether to define the presentations to create as raw JSON instead of using the fields below. Allows creating several presentations in one job.',
		displayOptions: { show: { resource: ['presentation'], operation: ['createFromTemplate'] } },
	},
	{
		displayName: 'Presentation Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Q3 Review ACME',
		description: 'File name of the presentation to create',
		displayOptions: {
			show: {
				resource: ['presentation'],
				operation: ['createFromTemplate'],
				jsonParameters: [false],
			},
		},
	},
	{
		displayName: 'Data (JSON)',
		name: 'dataJson',
		type: 'json',
		default: '[]',
		description:
			'One object per presentation to create, each with a "name" and an optional "variables" map, e.g. <code>[{"name": "Q3 Review ACME", "variables": {"customer_name": "ACME"}}]</code>. A single object creates one presentation.',
		displayOptions: {
			show: {
				resource: ['presentation'],
				operation: ['createFromTemplate'],
				jsonParameters: [true],
			},
		},
	},
	{
		displayName: 'Teamspace Name or ID',
		name: 'teamspaceId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTeamspacesWithPrivate' },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['presentation'], operation: ['createFromTemplate'] } },
	},
	{
		displayName: 'Folder Name or ID',
		name: 'folderId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getFolders', loadOptionsDependsOn: ['teamspaceId'] },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['presentation'], operation: ['createFromTemplate'] } },
	},

	// ----------------------------------------
	//   presentation: get / rename / updateVariables
	// ----------------------------------------
	{
		displayName: 'Presentation ID',
		name: 'presentationId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 9b1de5a2-8e34-4b0e-9c3f-1a2b3c4d5e6f',
		description: 'UUID of the presentation. Use the Search operation to find it by title.',
		displayOptions: {
			show: { resource: ['presentation'], operation: ['get', 'rename', 'updateVariables'] },
		},
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: { resource: ['presentation'], operation: ['get'] } },
		options: [
			{
				displayName: 'Include Content',
				name: 'includeContent',
				type: 'boolean',
				default: false,
				description: "Whether to include the presentation's textual content as Markdown",
			},
			{
				displayName: 'Include Hidden Slides',
				name: 'includeHiddenSlides',
				type: 'boolean',
				default: false,
				description:
					"Whether to include hidden slides in the Markdown content and the image list. Only meaningful together with 'Include Content' or 'Include Images'.",
			},
			{
				displayName: 'Include Images',
				name: 'includeImages',
				type: 'boolean',
				default: false,
				description:
					'Whether to include the images placed on the slides, in slide order, each with its URL, slide and media library name',
			},
			{
				displayName: 'Include Metadata',
				name: 'includeMetadata',
				type: 'boolean',
				default: true,
				description: 'Whether to include location, ownership and edit-history metadata',
			},
			{
				displayName: 'Include Variables',
				name: 'includeVariables',
				type: 'boolean',
				default: false,
				description: "Whether to include the presentation's in-use variables",
			},
		],
	},

	// ----------------------------------------
	//          presentation: move
	// ----------------------------------------
	{
		displayName: 'Presentation IDs',
		name: 'presentationIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 9b1de5a2-8e34-4b0e-9c3f-1a2b3c4d5e6f, 4f8c2e17-0b6d-4a3e-8f21-6c5d4e3f2a1b',
		description: 'Comma-separated list of UUIDs of the presentations to move',
		displayOptions: { show: { resource: ['presentation'], operation: ['move'] } },
	},
	{
		displayName: 'Target Teamspace Name or ID',
		name: 'targetTeamspaceId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTeamspacesWithPrivate' },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['presentation'], operation: ['move'] } },
	},
	{
		displayName: 'Target Folder Name or ID',
		name: 'targetFolderId',
		type: 'options',
		typeOptions: {
			loadOptionsMethod: 'getTargetFolders',
			loadOptionsDependsOn: ['targetTeamspaceId'],
		},
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['presentation'], operation: ['move'] } },
	},

	// ----------------------------------------
	//         presentation: rename
	// ----------------------------------------
	{
		displayName: 'New Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		description:
			'The new file name of the presentation. Renaming does not change the title on its slides.',
		displayOptions: { show: { resource: ['presentation'], operation: ['rename'] } },
	},

	// ----------------------------------------
	//         presentation: search
	// ----------------------------------------
	{
		displayName: 'Search Query',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		description: 'Text to match against presentation titles',
		displayOptions: { show: { resource: ['presentation'], operation: ['search'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1, maxValue: 100 },
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['presentation'], operation: ['search'] } },
	},

	// ----------------------------------------
	//     presentation: updateVariables
	// ----------------------------------------
	{
		displayName: 'JSON Parameters',
		name: 'jsonParameters',
		type: 'boolean',
		default: false,
		description: 'Whether to pass the variables as raw JSON instead of using the fields below',
		displayOptions: { show: { resource: ['presentation'], operation: ['updateVariables'] } },
	},
	{
		displayName: 'Variables (JSON)',
		name: 'variablesJson',
		type: 'json',
		default: '{}',
		description:
			'Object mapping variable names to their new values, e.g. <code>{"customer_name": "ACME", "quarter": "Q3"}</code>. Only the variables present here are updated. Every name must be a text variable the presentation defines.',
		displayOptions: {
			show: {
				resource: ['presentation'],
				operation: ['updateVariables'],
				jsonParameters: [true],
			},
		},
	},

	// Shared by createFromTemplate and updateVariables (form mode)
	{
		displayName: 'Variables',
		name: 'variablesUi',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Variable',
		default: {},
		description: 'Template variable names mapped to their replacement values',
		displayOptions: {
			show: {
				resource: ['presentation'],
				operation: ['createFromTemplate', 'updateVariables'],
				jsonParameters: [false],
			},
		},
		options: [
			{
				displayName: 'Variable',
				name: 'variable',
				values: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						placeholder: 'e.g. customer_name',
						description: 'Name of a text variable the template defines',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						description: 'Replacement value for the variable',
					},
				],
			},
		],
	},

	// Shared by the three asynchronous operations
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: {
			show: {
				resource: ['presentation'],
				operation: ['createFromTemplate', 'move', 'updateVariables'],
			},
		},
		options: [
			{
				displayName: 'Max Wait Time',
				name: 'maxWaitTime',
				type: 'number',
				default: 120,
				typeOptions: { minValue: 1 },
				description: 'Time (in seconds) to wait for the Pitch job to finish before failing',
			},
			{
				displayName: 'Wait For Completion',
				name: 'waitForCompletion',
				type: 'boolean',
				default: true,
				description:
					'Whether to wait until the Pitch job has finished and return its final result, instead of returning the job ID immediately',
			},
		],
	},
];
