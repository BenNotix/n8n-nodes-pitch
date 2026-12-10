import type { INodeProperties } from 'n8n-workflow';

export const jobOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['job'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get the current status and result of an asynchronous job',
				action: 'Get a job',
			},
			{
				name: 'Wait For Completion',
				value: 'wait',
				description: 'Poll a job until it finishes and return its final result',
				action: 'Wait for a job to complete',
			},
		],
		default: 'get',
	},
];

export const jobFields: INodeProperties[] = [
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		required: true,
		default: '',
		description:
			'UUID of the job, as returned when it was started, including agent jobs started through the Pitch MCP server',
		displayOptions: { show: { resource: ['job'] } },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: { resource: ['job'], operation: ['wait'] } },
		options: [
			{
				displayName: 'Max Wait Time',
				name: 'maxWaitTime',
				type: 'number',
				default: 120,
				typeOptions: { minValue: 1 },
				description: 'Time (in seconds) to wait for the job to finish before failing',
			},
		],
	},
];
