import type {
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IWebhookFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { BASE_URL, describeApiError, type RequestSpec } from './requests';

export type Ctx = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions | IWebhookFunctions;

/** Send a RequestSpec with the stored Inflowave credential. */
export async function send(ctx: Ctx, spec: RequestSpec): Promise<unknown> {
	const options: IHttpRequestOptions = {
		method: spec.method,
		url: `${BASE_URL}${spec.url}`,
		headers: { Accept: 'application/json', ...spec.headers },
		json: true,
	};
	if (spec.qs) options.qs = spec.qs;
	if (spec.body) options.body = spec.body;
	try {
		return await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'inflowaveApi', options);
	} catch (error) {
		const status = Number((error as { httpCode?: string }).httpCode);
		const body = (error as { cause?: { response?: { body?: unknown } } }).cause?.response?.body;
		throw new NodeApiError(
			ctx.getNode(),
			error as JsonObject,
			status >= 400 ? { message: describeApiError(status, body) } : {},
		);
	}
}
