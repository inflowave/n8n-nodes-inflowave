import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import * as r from '../Inflowave/requests';
import { send } from '../Inflowave/transport';

export class InflowaveTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Inflowave Trigger',
		name: 'inflowaveTrigger',
		icon: { light: 'file:inflowave.svg', dark: 'file:inflowave.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts a workflow when something happens in your Inflowave CRM',
		defaults: { name: 'Inflowave Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'inflowaveApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				required: true,
				default: 'lead.created',
				options: [...r.WEBHOOK_EVENTS],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Include Lead Details',
						name: 'includeLead',
						type: 'boolean',
						default: true,
						description:
							'Whether to read the lead named in the event and add its readable fields. Events carry IDs, not contact details.',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				return data.webhookId !== undefined && data.event === this.getNodeParameter('event');
			},
			async create(this: IHookFunctions): Promise<boolean> {
				const event = this.getNodeParameter('event') as string;
				const url = this.getNodeWebhookUrl('default') as string;
				const res = (await send(this, r.subscribeWebhook(event, url))) as IDataObject;
				if (res.id === undefined || res.id === null) return false;
				const data = this.getWorkflowStaticData('node');
				data.webhookId = res.id as string | number;
				data.event = event;
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (data.webhookId === undefined) return true;
				try {
					await send(this, r.unsubscribeWebhook(data.webhookId as string | number));
				} catch (error) {
					this.logger.warn(`Could not remove the Inflowave webhook: ${(error as Error).message}`);
					return false;
				}
				delete data.webhookId;
				delete data.event;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const event = this.getNodeParameter('event') as string;
		const includeLead = (this.getNodeParameter('options', {}) as IDataObject).includeLead !== false;
		const body = this.getBodyData() as unknown;
		const rows = Array.isArray(body) ? body : [body];
		const out: IDataObject[] = [];

		for (const row of rows) {
			const { item, leadId } = r.normaliseEvent(row, event);
			let result: r.Json = item;
			if (includeLead && leadId) {
				try {
					const lead = r.unwrap(await send(this, r.getLead(leadId)), 'lead');
					result = r.mergeLead(item, lead);
				} catch (error) {
					// Lead deleted or unreadable: deliver the event as sent.
					this.logger.debug(`Lead ${leadId} not enriched: ${(error as Error).message}`);
				}
			}
			out.push(result as IDataObject);
		}

		return { workflowData: [this.helpers.returnJsonArray(out)] };
	}
}
