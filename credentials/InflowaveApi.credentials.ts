import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class InflowaveApi implements ICredentialType {
	name = 'inflowaveApi';

	displayName = 'Inflowave API';

	icon: Icon = {
		light: 'file:../nodes/Inflowave/inflowave.svg',
		dark: 'file:../nodes/Inflowave/inflowave.dark.svg',
	};

	documentationUrl = 'https://inflowave.io';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Create a scoped API key in Inflowave under Settings, API Keys. It starts with ifw_. Grant the scopes for the operations you plan to use.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.inflowave.io',
			url: '/api/account',
			method: 'GET',
		},
	};
}
