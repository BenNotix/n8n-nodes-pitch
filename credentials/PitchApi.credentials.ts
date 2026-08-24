import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class PitchApi implements ICredentialType {
	name = 'pitchApi';

	displayName = 'Pitch API';

	documentationUrl = 'https://github.com/BenNotix/n8n-nodes-pitch?tab=readme-ov-file#credentials';

	icon: Icon = { light: 'file:../icons/pitch.svg', dark: 'file:../icons/pitch.dark.svg' };

	properties: INodeProperties[] = [
		{
			displayName:
				'The Pitch API is available on Business and Enterprise plans. Create a personal API key in the Pitch app under Settings → Integrations → My API keys — copy it right away, it is shown only once. The key is scoped to your own data in one workspace.',
			name: 'notice',
			type: 'notice',
			default: '',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'Personal API key created in the Pitch app',
		},
		// Fixed SaaS entry point; overridable only programmatically (e.g. by the
		// smoke tests, which point it at a mock server).
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'hidden',
			default: 'https://api.pitch.com',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-KEY': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			// Mirrors the runtime normalization: default host, trailing slashes removed
			baseURL:
				'={{ ($credentials.baseUrl || "https://api.pitch.com").trim().replace(new RegExp("/+$"), "") }}',
			url: '/api/v1/workspaces/current',
		},
	};
}
