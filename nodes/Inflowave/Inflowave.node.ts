import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import * as r from './requests';
import { send, type Ctx } from './transport';

const requester = (ctx: Ctx): r.Requester => (spec) => send(ctx, spec);

const workspaceProperty = (resource: string, operations: string[]) => ({
	displayName: 'Workspace Name or ID',
	name: 'workspaceId',
	type: 'options' as const,
	typeOptions: { loadOptionsMethod: 'getSubAccounts' },
	required: true,
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	hint: 'The Inflowave workspace to act in',
	displayOptions: { show: { resource: [resource], operation: operations } },
});

const leadProperty = (operations: string[], resource = 'lead') => ({
	displayName: 'Lead Name or ID',
	name: 'leadId',
	type: 'options' as const,
	typeOptions: { loadOptionsMethod: 'getLeads' },
	required: true,
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	hint: 'The newest 50 leads are listed. Use an expression for any other lead ID.',
	displayOptions: { show: { resource: [resource], operation: operations } },
});

const pipelineProperty = (operations: string[]) => ({
	displayName: 'Pipeline Name or ID',
	name: 'pipelineId',
	type: 'options' as const,
	typeOptions: { loadOptionsMethod: 'getPipelines' },
	required: true,
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	displayOptions: { show: { resource: ['opportunity'], operation: operations } },
});

const stageProperty = (operations: string[], displayName: string) => ({
	displayName,
	name: 'stageId',
	type: 'options' as const,
	typeOptions: { loadOptionsMethod: 'getStages', loadOptionsDependsOn: ['pipelineId'] },
	required: true,
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	displayOptions: { show: { resource: ['opportunity'], operation: operations } },
});

const leadFieldProps = [
	{ displayName: 'Email', name: 'email', type: 'string' as const, placeholder: 'name@email.com', default: '' },
	{ displayName: 'Industry', name: 'industry', type: 'string' as const, default: '' },
	{
		displayName: 'Instagram Username',
		name: 'instagram_username',
		type: 'string' as const,
		default: '',
		description: 'Without the @',
	},
	{ displayName: 'Name', name: 'name', type: 'string' as const, default: '' },
	{ displayName: 'Notes', name: 'notes', type: 'string' as const, default: '' },
	{
		displayName: 'Opportunity Value',
		name: 'opportunity_value',
		type: 'number' as const,
		default: 0,
		description: 'Estimated deal value',
	},
	{ displayName: 'Phone', name: 'phone', type: 'string' as const, default: '' },
	{
		displayName: 'Pipeline Stage',
		name: 'pipeline_stage',
		type: 'string' as const,
		default: '',
		description: 'Stage name, for example "new" or "qualified"',
	},
];

export class Inflowave implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Inflowave',
		name: 'inflowave',
		icon: { light: 'file:inflowave.svg', dark: 'file:inflowave.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Work with leads, messages and deals in your Inflowave CRM',
		defaults: { name: 'Inflowave' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'inflowaveApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Form Submission', value: 'formSubmission' },
					{ name: 'Lead', value: 'lead' },
					{ name: 'Message', value: 'message' },
					{ name: 'Opportunity', value: 'opportunity' },
				],
				default: 'lead',
			},

			// ---------------------------------------------------------- Lead
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['lead'] } },
				options: [
					{ name: 'Add Tag', value: 'addTag', action: 'Add a tag to a lead' },
					{ name: 'Create', value: 'create', action: 'Create a lead' },
					{ name: 'Find', value: 'find', action: 'Find leads by search text' },
					{ name: 'Get', value: 'get', action: 'Get a lead' },
					{ name: 'Set Notes', value: 'setNotes', action: 'Replace the notes on a lead' },
					{ name: 'Update', value: 'update', action: 'Update a lead' },
				],
				default: 'create',
			},
			workspaceProperty('lead', ['create']),
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['lead'], operation: ['create'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['lead'], operation: ['create'] } },
				options: leadFieldProps.filter((p) => p.name !== 'name'),
			},
			leadProperty(['update', 'get', 'addTag', 'setNotes']),
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['lead'], operation: ['update'] } },
				options: leadFieldProps,
			},
			{
				displayName: 'Tag',
				name: 'tag',
				type: 'string',
				required: true,
				default: '',
				description: '1 to 60 characters',
				displayOptions: { show: { resource: ['lead'], operation: ['addTag'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'tagFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['lead'], operation: ['addTag'] } },
				options: [{ displayName: 'Color', name: 'color', type: 'color', default: '#10B981' }],
			},
			{
				displayName: 'Notes',
				name: 'note',
				type: 'string',
				typeOptions: { rows: 4 },
				required: true,
				default: '',
				description: 'Replaces the notes on the lead',
				displayOptions: { show: { resource: ['lead'], operation: ['setNotes'] } },
			},
			{
				displayName: 'Search',
				name: 'query',
				type: 'string',
				required: true,
				default: '',
				description: 'Name, email or Instagram username',
				displayOptions: { show: { resource: ['lead'], operation: ['find'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				required: true,
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 50 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['lead'], operation: ['find'] } },
			},

			// ------------------------------------------------------- Message
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['message'] } },
				options: [
					{ name: 'Send Email', value: 'sendEmail', action: 'Send an email' },
					{ name: 'Send SMS', value: 'sendSms', action: 'Send an SMS' },
				],
				default: 'sendSms',
			},
			workspaceProperty('message', ['sendSms', 'sendEmail']),
			{
				displayName: 'To Number',
				name: 'toNumber',
				type: 'string',
				required: true,
				default: '',
				placeholder: '+15551234567',
				description: 'E.164 format',
				displayOptions: { show: { resource: ['message'], operation: ['sendSms'] } },
			},
			{
				displayName: 'Message',
				name: 'message',
				type: 'string',
				typeOptions: { rows: 3 },
				required: true,
				default: '',
				description: 'Uses credits',
				displayOptions: { show: { resource: ['message'], operation: ['sendSms'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'smsFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['message'], operation: ['sendSms'] } },
				options: [
					{
						displayName: 'From Number Name or ID',
						name: 'fromNumberId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getPhoneNumbers' },
						default: '',
						description:
							'Defaults to your agency sending number. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
				],
			},
			{
				displayName: 'To Email',
				name: 'toEmail',
				type: 'string',
				required: true,
				default: '',
				description: 'One or more recipient addresses, separated by commas',
				displayOptions: { show: { resource: ['message'], operation: ['sendEmail'] } },
			},
			{
				displayName: 'Subject',
				name: 'subject',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['message'], operation: ['sendEmail'] } },
			},
			{
				displayName: 'HTML Body',
				name: 'htmlContent',
				type: 'string',
				typeOptions: { rows: 5 },
				required: true,
				default: '',
				displayOptions: { show: { resource: ['message'], operation: ['sendEmail'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'emailFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['message'], operation: ['sendEmail'] } },
				options: [
					{
						displayName: 'From Email',
						name: 'from_email',
						type: 'string',
						default: '',
						description: 'Must be on a domain verified in Inflowave',
					},
					{ displayName: 'From Name', name: 'from_name', type: 'string', default: '' },
					{
						displayName: 'Lead ID',
						name: 'lead_id',
						type: 'string',
						default: '',
						description: 'Logs the email on this lead',
					},
					{
						displayName: 'Plain-Text Body',
						name: 'text_content',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
					},
				],
			},

			// -------------------------------------------------- Opportunity
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['opportunity'] } },
				options: [
					{ name: 'Create', value: 'create', action: 'Create an opportunity' },
					{ name: 'Move to Stage', value: 'move', action: 'Move an opportunity to another stage' },
				],
				default: 'create',
			},
			pipelineProperty(['create', 'move']),
			stageProperty(['create'], 'Stage Name or ID'),
			leadProperty(['create'], 'opportunity'),
			{
				displayName: 'Opportunity Name or ID',
				name: 'opportunityId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getOpportunities', loadOptionsDependsOn: ['pipelineId'] },
				required: true,
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				displayOptions: { show: { resource: ['opportunity'], operation: ['move'] } },
			},
			stageProperty(['move'], 'New Stage Name or ID'),
			{
				displayName: 'Additional Fields',
				name: 'opportunityFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['opportunity'], operation: ['create'] } },
				options: [
					{ displayName: 'Deal Value', name: 'value', type: 'number', default: 0 },
					{ displayName: 'Title', name: 'title', type: 'string', default: '' },
				],
			},

			// ------------------------------------------- Form submission
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['formSubmission'] } },
				options: [{ name: 'Get Many', value: 'getAll', action: 'Get many form submissions' }],
				default: 'getAll',
			},
			{
				displayName: 'Limit',
				name: 'submissionLimit',
				required: true,
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 100 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['formSubmission'], operation: ['getAll'] } },
			},
		],
	};

	methods = {
		loadOptions: {
			async getSubAccounts(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return r.subAccountOptions(await send(this, r.listSubAccounts())) as INodePropertyOptions[];
			},
			async getPipelines(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return r.pipelineOptions(await send(this, r.listPipelines())) as INodePropertyOptions[];
			},
			async getStages(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const pipelineId = this.getCurrentNodeParameter('pipelineId') as string;
				if (!pipelineId) return [];
				return r.stageOptions(await send(this, r.listStages(pipelineId))) as INodePropertyOptions[];
			},
			async getPhoneNumbers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return r.phoneNumberOptions(await send(this, r.listPhoneNumbers())) as INodePropertyOptions[];
			},
			async getLeads(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return r.leadOptions(await send(this, r.listLeads())) as INodePropertyOptions[];
			},
			async getOpportunities(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const pipelineId = this.getCurrentNodeParameter('pipelineId') as string;
				if (!pipelineId) return [];
				return r.opportunityOptions(await send(this, r.listOpportunities(pipelineId))) as INodePropertyOptions[];
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		const request = requester(this);

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const get = <T>(name: string, fallback?: T) => this.getNodeParameter(name, i, fallback) as T;
				let results: unknown[] = [];

				if (resource === 'lead') {
					if (operation === 'create') {
						const f = { name: get<string>('name'), ...get<IDataObject>('additionalFields', {}) };
						const res = await send(this, r.createLead(get<string>('workspaceId'), f));
						results = [r.unwrap(res, 'lead')];
					} else if (operation === 'update') {
						const leadId = get<string>('leadId');
						const ws = await r.leadWorkspace(request, leadId);
						const res = await send(this, r.updateLead(leadId, get<IDataObject>('updateFields', {}), ws));
						results = [r.unwrap(res, 'lead')];
					} else if (operation === 'get') {
						const res = await send(this, r.getLead(get<string>('leadId')));
						results = [r.unwrap(res, 'lead')];
					} else if (operation === 'find') {
						const q = get<string>('query');
						results = q.trim() ? r.extractList(await send(this, r.findLeads(q, get<number>('limit', 50))), 'leads') : [];
					} else if (operation === 'addTag') {
						const leadId = get<string>('leadId');
						const ws = await r.leadWorkspace(request, leadId);
						const res = await send(this, r.addTag(leadId, get<string>('tag'), get<IDataObject>('tagFields', {}).color as string | undefined, ws));
						results = [r.unwrap(res, 'tag')];
					} else if (operation === 'setNotes') {
						const leadId = get<string>('leadId');
						const ws = await r.leadWorkspace(request, leadId);
						const res = await send(this, r.setLeadNotes(leadId, get<string>('note'), ws));
						results = [r.unwrap(res, 'data', 'lead')];
					}
				} else if (resource === 'message') {
					const workspaceId = get<string>('workspaceId');
					if (operation === 'sendSms') {
						const res = await send(
							this,
							r.sendSms(workspaceId, get<string>('toNumber'), get<string>('message'), get<IDataObject>('smsFields', {}).fromNumberId as string | undefined),
						);
						results = [r.unwrap(res)];
					} else if (operation === 'sendEmail') {
						const res = await send(
							this,
							r.sendEmail(
								workspaceId,
								get<string>('toEmail'),
								get<string>('subject'),
								get<string>('htmlContent'),
								get<IDataObject>('emailFields', {}),
							),
						);
						results = [r.unwrap(res)];
					}
				} else if (resource === 'opportunity') {
					const pipelineId = get<string>('pipelineId');
					const ws = await r.pipelineWorkspace(request, pipelineId);
					if (operation === 'create') {
						const res = await send(
							this,
							r.createOpportunity(
								pipelineId,
								get<string>('stageId'),
								get<string>('leadId'),
								(get<IDataObject>('opportunityFields', {}).value as number | undefined) || undefined,
								get<IDataObject>('opportunityFields', {}).title as string | undefined,
								ws,
							),
						);
						results = [r.unwrap(res)];
					} else if (operation === 'move') {
						const res = await send(
							this,
							r.moveOpportunity(pipelineId, get<string>('opportunityId'), get<string>('stageId'), ws),
						);
						results = [r.unwrap(res)];
					}
				} else if (resource === 'formSubmission') {
					results = r.extractList(await send(this, r.listFormSubmissions(get<number>('submissionLimit', 50))), 'submissions');
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown resource: ${resource}`, { itemIndex: i });
				}

				for (const json of results) {
					out.push({ json: json as IDataObject, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [out];
	}
}
