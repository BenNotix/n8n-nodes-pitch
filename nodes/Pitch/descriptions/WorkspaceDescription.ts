import type { INodeProperties } from 'n8n-workflow';

export const workspaceOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['workspace'] } },
		options: [
			{
				name: 'Get Current',
				value: 'getCurrent',
				description: 'Get the workspace the API key is scoped to, with its plan usage and quotas',
				action: 'Get the current workspace',
			},
		],
		default: 'getCurrent',
	},
];

export const workspaceFields: INodeProperties[] = [];
