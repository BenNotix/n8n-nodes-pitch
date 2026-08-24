import type { INodeProperties } from 'n8n-workflow';

export const teamspaceOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['teamspace'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get a teamspace by ID',
				action: 'Get a teamspace',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description:
					'List the teamspaces of the workspace (hidden ones only for admins, owners and their members)',
				action: 'Get many teamspaces',
			},
		],
		default: 'getAll',
	},
];

export const teamspaceFields: INodeProperties[] = [
	// ----------------------------------------
	//            teamspace: get
	// ----------------------------------------
	{
		displayName: 'Teamspace Name or ID',
		name: 'teamspaceId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTeamspaces' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['teamspace'], operation: ['get'] } },
	},

	// ----------------------------------------
	//          teamspace: getAll
	// ----------------------------------------
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['teamspace'], operation: ['getAll'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1 },
		description: 'Max number of results to return',
		displayOptions: {
			show: { resource: ['teamspace'], operation: ['getAll'], returnAll: [false] },
		},
	},
];
