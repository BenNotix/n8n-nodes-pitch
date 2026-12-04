import type { INodeProperties } from 'n8n-workflow';

export const linkOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['link'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create a sharing link for a presentation',
				action: 'Create a presentation link',
			},
			{
				name: 'Get Analytics',
				value: 'getAnalytics',
				description: "Get a link's engagement analytics, aggregated across all of its visits",
				action: 'Get link analytics',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'List the sharing links of a presentation',
				action: 'Get many presentation links',
			},
			{
				name: 'Get Many Visits',
				value: 'getVisits',
				description: "List a link's individual visits, newest first",
				action: 'Get many link visits',
			},
			{
				name: 'Get Visit',
				value: 'getVisit',
				description: 'Get one visit of a link, including how long the visitor spent on each slide',
				action: 'Get a link visit',
			},
			{
				name: 'Update',
				value: 'update',
				description: "Update a link's label, slug, options or disabled state",
				action: 'Update a presentation link',
			},
		],
		default: 'create',
	},
];

/** Option fields shared by the create and update bodies. */
const linkOptionFields: INodeProperties[] = [
	{
		displayName: 'Allow Duplication',
		name: 'allowDuplication',
		type: 'boolean',
		default: false,
		description: 'Whether visitors may duplicate the presentation into their own workspace',
	},
	{
		displayName: 'Allow PDF Download',
		name: 'allowPdfDownload',
		type: 'boolean',
		default: false,
		description: 'Whether visitors may download the presentation as a PDF from the player',
	},
	{
		displayName: 'Collect Engagement Analytics',
		name: 'collectEngagementAnalytics',
		type: 'boolean',
		default: false,
		description:
			'Whether to record visits and per-slide engagement for this link, readable through the Get Analytics and visit operations',
	},
	{
		displayName: 'Disable After',
		name: 'disableAfter',
		type: 'dateTime',
		default: '',
		description:
			'Datetime after which the link stops resolving. Must be in the future. Leave empty for no expiry.',
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		description: 'Display label for the link. Defaults to the presentation name on creation.',
	},
	{
		displayName: 'Passcode',
		name: 'passcode',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		description:
			'Passcode visitors must enter. Setting one automatically enables Require Passcode.',
	},
	{
		displayName: 'Require Passcode',
		name: 'requirePasscode',
		type: 'boolean',
		default: false,
		description: 'Whether visitors must enter the passcode before viewing the presentation',
	},
	{
		displayName: 'Require Visitor Consent for Analytics',
		name: 'requireVisitorConsentForAnalytics',
		type: 'boolean',
		default: false,
		description: 'Whether visitors must consent before engagement analytics are collected',
	},
	{
		displayName: 'Require Visitor Email',
		name: 'requireVisitorEmail',
		type: 'boolean',
		default: false,
		description:
			'Whether visitors must enter their email address before viewing the presentation. Collected addresses appear on the visits.',
	},
	{
		displayName: 'Slug',
		name: 'slug',
		type: 'string',
		default: '',
		placeholder: 'e.g. q3-review-acme',
		description:
			'Human-readable portion of the link URL (letters, digits, underscores, dashes). A random suffix is always appended, so collisions are impossible.',
	},
];

export const linkFields: INodeProperties[] = [
	// ----------------------------------------
	//            link: all operations
	// ----------------------------------------
	{
		displayName: 'Presentation ID',
		name: 'presentationId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 9b1de5a2-8e34-4b0e-9c3f-1a2b3c4d5e6f',
		description: 'UUID of the presentation the link belongs to',
		displayOptions: { show: { resource: ['link'] } },
	},
	{
		displayName: 'Link ID',
		name: 'linkId',
		type: 'string',
		required: true,
		default: '',
		description: 'UUID of the managed link, as returned when it was created or listed',
		displayOptions: {
			show: {
				resource: ['link'],
				operation: ['getAnalytics', 'getVisit', 'getVisits', 'update'],
			},
		},
	},

	// ----------------------------------------
	//              link: create
	// ----------------------------------------
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['link'], operation: ['create'] } },
		options: linkOptionFields,
	},

	// ----------------------------------------
	//              link: update
	// ----------------------------------------
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		description: 'Only the fields you set are modified. Everything else keeps its value.',
		displayOptions: { show: { resource: ['link'], operation: ['update'] } },
		options: (
			[
				...linkOptionFields,
				{
					displayName: 'Disabled',
					name: 'disabled',
					type: 'boolean',
					default: false,
					description:
						'Whether the link is disabled. A disabled link stops resolving; set to false to re-enable it. There is no delete: disabling is how links are retired.',
				},
			] as INodeProperties[]
		).sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},

	// ----------------------------------------
	//           link: getAnalytics
	// ----------------------------------------
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: { show: { resource: ['link'], operation: ['getAnalytics'] } },
		options: [
			{
				displayName: 'Include Slide Breakdown',
				name: 'includeSlideBreakdown',
				type: 'boolean',
				default: false,
				description:
					'Whether to also return per-slide view counts and median time on slide, one entry per visible slide',
			},
			{
				displayName: 'Interval',
				name: 'interval',
				type: 'options',
				options: [
					{ name: '14 Days', value: '14-days' },
					{ name: '24 Hours', value: '24-hours' },
					{ name: '30 Days', value: '30-days' },
					{ name: '7 Days', value: '7-days' },
					{ name: '90 Days', value: '90-days' },
					{ name: 'All Time', value: 'all-time' },
				],
				default: 'all-time',
				description:
					'Time window the visit counts cover. Scopes the visit count and visits-over-time series only. The medians and the slide breakdown always cover every visit the link ever got.',
			},
		],
	},

	// ----------------------------------------
	//            link: getVisit
	// ----------------------------------------
	{
		displayName: 'Visit ID',
		name: 'visitId',
		type: 'string',
		required: true,
		default: '',
		description: 'UUID of the visit, as returned by the Get Many Visits operation',
		displayOptions: { show: { resource: ['link'], operation: ['getVisit'] } },
	},

	// ----------------------------------------
	//            link: getVisits
	// ----------------------------------------
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['link'], operation: ['getVisits'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1 },
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['link'], operation: ['getVisits'], returnAll: [false] } },
	},
];
