import { describe, expect, it } from 'vitest';

import { Inflowave } from '../nodes/Inflowave/Inflowave.node';

type Call = { method: string; url: string; headers?: Record<string, string>; body?: unknown };

/** A minimal fake of n8n's execute context: records every HTTP call. */
function fakeContext(params: Record<string, unknown>, replies: Record<string, unknown>) {
	const calls: Call[] = [];
	const ctx = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _i: number, fallback?: unknown) => (name in params ? params[name] : fallback),
		getNode: () => ({ name: 'Inflowave' }),
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (_cred: string, o: Call) => {
				calls.push(o);
				return replies[`${o.method} ${o.url.replace('https://api.inflowave.io', '')}`] ?? {};
			},
		},
	};
	return { ctx, calls };
}

describe('execute', () => {
	it('Update Lead reads the lead, then PATCHes in the lead workspace', async () => {
		const { ctx, calls } = fakeContext(
			{ resource: 'lead', operation: 'update', leadId: 'L1', updateFields: { name: 'New' } },
			{
				'GET /api/v2/leads/L1': { lead: { id: 'L1', sub_account_id: 'ws-7' } },
				'PATCH /api/v2/leads/L1': { lead: { id: 'L1', name: 'New' } },
			},
		);
		const out = await new Inflowave().execute.call(ctx as never);
		expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
			'GET https://api.inflowave.io/api/v2/leads/L1',
			'PATCH https://api.inflowave.io/api/v2/leads/L1',
		]);
		expect(calls[0].headers).toEqual({ Accept: 'application/json' });
		expect(calls[1].headers).toMatchObject({ 'X-Sub-Account-Id': 'ws-7' });
		expect(calls[1].body).toEqual({ name: 'New' });
		expect(out[0][0].json).toEqual({ id: 'L1', name: 'New' });
	});

	it('Create Lead sends the chosen workspace and no lookup', async () => {
		const { ctx, calls } = fakeContext(
			{ resource: 'lead', operation: 'create', workspaceId: 'ws-1', name: 'Jane', additionalFields: { email: 'j@x.co' } },
			{ 'POST /api/v2/leads': { lead: { id: 'N' } } },
		);
		await new Inflowave().execute.call(ctx as never);
		expect(calls).toHaveLength(1);
		expect(calls[0].headers).toMatchObject({ 'X-Sub-Account-Id': 'ws-1' });
	});

	it('Find Lead sends no workspace header', async () => {
		const { ctx, calls } = fakeContext(
			{ resource: 'lead', operation: 'find', query: 'jane', limit: 5 },
			{ 'GET /api/v2/leads': { leads: [{ id: 'a' }, { id: 'b' }] } },
		);
		const out = await new Inflowave().execute.call(ctx as never);
		expect(calls[0].headers).toEqual({ Accept: 'application/json' });
		expect(out[0]).toHaveLength(2);
	});
});
