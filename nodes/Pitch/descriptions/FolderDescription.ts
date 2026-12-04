import type { INodeProperties } from 'n8n-workflow';

export const folderOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['folder'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description:
					'Create a folder in a teamspace or your private space, at the top level or inside another folder',
				action: 'Create a folder',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description:
					'List the folders of a teamspace, of your private space, or the folders shared with you',
				action: 'Get many folders',
			},
			{
				name: 'Move',
				value: 'move',
				description:
					'Move folders (with everything inside) into a teamspace, folder or your private space',
				action: 'Move folders',
			},
			{
				name: 'Rename',
				value: 'rename',
				description: 'Rename a folder',
				action: 'Rename a folder',
			},
		],
		default: 'getAll',
	},
];

export const folderFields: INodeProperties[] = [
	// ----------------------------------------
	//            folder: create
	// ----------------------------------------
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Customer Proposals',
		description: 'Name of the new folder',
		displayOptions: { show: { resource: ['folder'], operation: ['create'] } },
	},

	// ----------------------------------------
	//         folder: create / getAll
	// ----------------------------------------
	{
		displayName: 'Teamspace Name or ID',
		name: 'teamspaceId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTeamspacesWithPrivate' },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['folder'], operation: ['create', 'getAll'] } },
	},
	{
		displayName: 'Parent Folder Name or ID',
		name: 'parentFolderId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getFolders', loadOptionsDependsOn: ['teamspaceId'] },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['folder'], operation: ['create'] } },
	},

	// ----------------------------------------
	//            folder: getAll
	// ----------------------------------------
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['folder'], operation: ['getAll'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1 },
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['folder'], operation: ['getAll'], returnAll: [false] } },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: { resource: ['folder'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Shared With Me',
				name: 'sharedWithMe',
				type: 'boolean',
				default: false,
				description:
					"Whether to list the folders other members shared with you from their private spaces instead. Leave 'Teamspace' on Private Space when you use it.",
			},
		],
	},

	// ----------------------------------------
	//             folder: move
	// ----------------------------------------
	{
		displayName: 'Folder IDs',
		name: 'folderIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 4f8c2e17-0b6d-4a3e-8f21-6c5d4e3f2a1b, 7a1b9d02-3c4e-4f5a-9b6c-1d2e3f4a5b6c',
		description:
			'Comma-separated list of UUIDs of the folders to move. Everything inside a folder moves with it. Moved folders get new UUIDs. The old-to-new mapping (moved_folders) is only reported when the move completes synchronously; large moves run as a job whose result carries counts only.',
		displayOptions: { show: { resource: ['folder'], operation: ['move'] } },
	},
	{
		displayName: 'Target Teamspace Name or ID',
		name: 'targetTeamspaceId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTeamspacesWithPrivate' },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['folder'], operation: ['move'] } },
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
		displayOptions: { show: { resource: ['folder'], operation: ['move'] } },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: { resource: ['folder'], operation: ['move'] } },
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

	// ----------------------------------------
	//            folder: rename
	// ----------------------------------------
	{
		displayName: 'Folder ID',
		name: 'folderId',
		type: 'string',
		required: true,
		default: '',
		description: 'UUID of the folder to rename',
		displayOptions: { show: { resource: ['folder'], operation: ['rename'] } },
	},
	{
		displayName: 'New Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		description: 'The new name of the folder',
		displayOptions: { show: { resource: ['folder'], operation: ['rename'] } },
	},
];
