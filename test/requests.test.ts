import { describe, expect, it } from 'vitest';

import * as r from '../nodes/Inflowave/requests';

describe('auth', () => {
	it('uses a Bearer header and the production gateway', () => {
		expect(r.authHeaders('ifw_abc')).toEqual({ Authorization: 'Bearer ifw_abc' });
		expect(r.BASE_URL).toBe('https://api.inflowave.io');
	});
});

describe('workspace header rules', () => {
	it('Create Lead sends X-Sub-Account-Id', () => {
		const spec = r.createLead('ws-1', { name: 'Jane' });
		expect(spec.headers).toEqual({ 'X-Sub-Account-Id': 'ws-1' });
		expect(spec.method).toBe('POST');
		expect(spec.url).toBe('/api/v2/leads');
	});

	it('Send SMS and Send Email send the chosen workspace', () => {
		expect(r.sendSms('ws-2', '+1555', 'hi').headers).toEqual({ 'X-Sub-Account-Id': 'ws-2' });
		expect(r.sendEmail('ws-3', 'a@b.co', 's', '<p>x</p>').headers).toEqual({ 'X-Sub-Account-Id': 'ws-3' });
	});

	it('actions on an existing lead use that lead workspace, none when unknown', () => {
		expect(r.updateLead('L1', { name: 'x' }, 'ws-9').headers).toEqual({ 'X-Sub-Account-Id': 'ws-9' });
		expect(r.addTag('L1', 't', undefined, 'ws-9').headers).toEqual({ 'X-Sub-Account-Id': 'ws-9' });
		expect(r.setLeadNotes('L1', 'n', 'ws-9').headers).toEqual({ 'X-Sub-Account-Id': 'ws-9' });
		expect(r.updateLead('L1', { name: 'x' }).headers).toEqual({});
		expect(r.addTag('L1', 't', undefined, null).headers).toEqual({});
	});

	it('deal actions use the pipeline workspace', () => {
		expect(r.createOpportunity('P', 'S', 'L', 1, 't', 'ws-4').headers).toEqual({ 'X-Sub-Account-Id': 'ws-4' });
		expect(r.moveOpportunity('P', 'O', 'S', 'ws-4').headers).toEqual({ 'X-Sub-Account-Id': 'ws-4' });
	});

	it('reads, searches, dropdown lookups and webhook management never send it', () => {
		const specs = [
			r.getLead('L'),
			r.findLeads('jane'),
			r.listSubAccounts(),
			r.listPipelines(),
			r.listStages('P'),
			r.listPhoneNumbers(),
			r.listLeads(),
			r.listOpportunities('P'),
			r.listFormSubmissions(),
			r.subscribeWebhook('lead.created', 'https://x'),
			r.unsubscribeWebhook(7),
		];
		for (const s of specs) expect(s.headers ?? {}).toEqual({});
	});

	it('resolves the workspace from the lead and from the pipeline list', async () => {
		const seen: r.RequestSpec[] = [];
		const lead: r.Requester = async (s) => (seen.push(s), { lead: { id: 'L1', sub_account_id: 'ws-5' } });
		expect(await r.leadWorkspace(lead, 'L1')).toBe('ws-5');
		expect(seen[0]).toEqual({ method: 'GET', url: '/api/v2/leads/L1' });

		const pipes: r.Requester = async () => ({
			pipelines: [
				{ id: 'A', sub_account_id: 'ws-a' },
				{ id: 'B', sub_account_id: 'ws-b' },
			],
		});
		expect(await r.pipelineWorkspace(pipes, 'B')).toBe('ws-b');
		expect(await r.pipelineWorkspace(pipes, 'zzz')).toBeUndefined();
	});
});

describe('body shapes', () => {
	it('Create Lead nulls blank contact fields and drops blank optionals', () => {
		const { body } = r.createLead('ws', { name: 'Jane', opportunity_value: '250', email: 'j@x.co' });
		expect(body).toEqual({
			name: 'Jane',
			email: 'j@x.co',
			phone: null,
			instagram_username: null,
			pipeline_stage: undefined,
			opportunity_value: 250,
			notes: undefined,
			industry: undefined,
		});
	});

	it('Update Lead sends only what was filled in', () => {
		const spec = r.updateLead('a b', { name: 'N', email: '', opportunity_value: 0 });
		expect(spec.method).toBe('PATCH');
		expect(spec.url).toBe('/api/v2/leads/a%20b');
		expect(spec.body).toEqual({ name: 'N', opportunity_value: 0 });
	});

	it('Add Tag sends { name } and optional color', () => {
		expect(r.addTag('L', 'hot').body).toEqual({ name: 'hot' });
		expect(r.addTag('L', 'hot', '#10B981').body).toEqual({ name: 'hot', color: '#10B981' });
		expect(r.addTag('L', 'hot').url).toBe('/api/v2/leads/L/tags');
	});

	it('Set Notes PUTs { notes }', () => {
		const s = r.setLeadNotes('L', 'hello');
		expect([s.method, s.url, s.body]).toEqual(['PUT', '/api/v2/leads/L/notes', { notes: 'hello' }]);
	});

	it('Find Lead searches newest first', () => {
		expect(r.findLeads('  jane ', 5)).toEqual({
			method: 'GET',
			url: '/api/v2/leads',
			qs: { search: 'jane', limit: 5, order_by: 'created_at', order_dir: 'desc' },
		});
	});

	it('Send SMS maps the number to twilio_phone_number_id as an integer', () => {
		expect(r.sendSms('ws', '+1555', 'hi').body).toEqual({ to_number: '+1555', message: 'hi' });
		expect(r.sendSms('ws', '+1555', 'hi', '42').body).toEqual({
			to_number: '+1555',
			message: 'hi',
			twilio_phone_number_id: 42,
		});
		expect(r.sendSms('ws', '+1', 'x', 7).body).toMatchObject({ twilio_phone_number_id: 7 });
	});

	it('Send Email splits recipients and sends the optional fields only when set', () => {
		const s = r.sendEmail('ws', 'a@x.co, b@x.co ,', 'Hi', '<p>x</p>', { lead_id: 'L', from_name: 'Me' });
		expect(s.url).toBe('/api/email/send');
		expect(s.body).toEqual({
			to_emails: ['a@x.co', 'b@x.co'],
			subject: 'Hi',
			html_content: '<p>x</p>',
			from_name: 'Me',
			lead_id: 'L',
		});
	});

	it('Create Opportunity and Move Opportunity use the pipeline paths', () => {
		const c = r.createOpportunity('P 1', 'S', 'L', '99.5', 'Deal');
		expect(c.url).toBe('/api/pipelines/P%201/opportunities');
		expect(c.body).toEqual({ stage_id: 'S', lead_id: 'L', value: 99.5, title: 'Deal' });
		expect(r.createOpportunity('P', 'S', 'L').body).toEqual({ stage_id: 'S', lead_id: 'L' });
		const m = r.moveOpportunity('P', 'O', 'S2');
		expect([m.method, m.url, m.body]).toEqual(['POST', '/api/pipelines/P/opportunities/O/move', { stage_id: 'S2' }]);
	});
});

describe('webhook subscribe / unsubscribe (same endpoints as the Zapier hook factory)', () => {
	it('subscribes with a trailing slash and a single event', () => {
		const s = r.subscribeWebhook('lead.created', 'https://n8n.example/webhook/abc');
		expect(s.method).toBe('POST');
		expect(s.url).toBe('/api/agency/webhooks/');
		expect(s.body).toMatchObject({ webhook_url: 'https://n8n.example/webhook/abc', events: ['lead.created'] });
	});

	it('unsubscribes by id', () => {
		expect(r.unsubscribeWebhook(12)).toEqual({ method: 'DELETE', url: '/api/agency/webhooks/12' });
	});

	it('lists the six hook events', () => {
		expect(r.WEBHOOK_EVENTS.map((e) => e.value).sort()).toEqual([
			'instagram.dm_received',
			'lead.created',
			'lead.updated',
			'note.added',
			'opportunity.stage_changed',
			'tag.added',
		]);
	});

	it('normalises a delivered event and merges the lead without overwriting', () => {
		const { item, leadId } = r.normaliseEvent({ lead_id: 'L', changes: { email: 'enc', name_search: 'x' } }, 'lead.updated');
		expect(leadId).toBe('L');
		expect(item.changes).toBeUndefined();
		expect(item.changed_fields).toEqual(['email']);
		expect(item.event).toBe('lead.updated');
		const merged = r.mergeLead({ ...item, name: 'Kept' }, { name: 'Other', email: 'j@x.co' });
		expect(merged.name).toBe('Kept');
		expect(merged.email).toBe('j@x.co');
		expect((merged.lead as r.Json).name).toBe('Other');
		expect(r.normaliseEvent({ data: { lead_id: 'D' } }, 'tag.added').leadId).toBe('D');
	});
});

describe('response handling', () => {
	it('extracts lists from any envelope', () => {
		expect(r.extractList([{ a: 1 }])).toEqual([{ a: 1 }]);
		expect(r.extractList({ leads: [{ a: 1 }] }, 'leads')).toEqual([{ a: 1 }]);
		expect(r.extractList({ data: { items: [{ a: 2 }] } })).toEqual([{ a: 2 }]);
		expect(r.extractList({ results: [{ a: 3 }] })).toEqual([{ a: 3 }]);
		expect(r.extractList(null)).toEqual([]);
	});

	it('builds dropdown options', () => {
		expect(r.subAccountOptions({ sub_accounts: [{ id: 'a', name: 'Main', is_default: true }, { id: 'b' }] })).toEqual([
			{ name: 'Main (default)', value: 'a' },
			{ name: 'b', value: 'b' },
		]);
		expect(
			r.pipelineOptions({ pipelines: [{ id: 'p', name: 'Sales', is_default: true }, { id: 'q', name: 'Old', is_archived: true }] }),
		).toEqual([{ name: 'Sales (default)', value: 'p' }]);
		expect(
			r.stageOptions({ stages: [{ id: 's2', name: 'B', stage_order: 2 }, { id: 's1', name: 'A', display_name: 'First', stage_order: 1 }] }),
		).toEqual([
			{ name: 'First', value: 's1' },
			{ name: 'B', value: 's2' },
		]);
		expect(r.phoneNumberOptions({ phone_numbers: [{ id: 1, phone_number: '+1555', friendly_name: 'Main' }] })).toEqual([
			{ name: '+1555 (Main)', value: 1 },
		]);
		expect(r.leadOptions({ leads: [{ id: 'L', name: 'Jane', email: 'j@x.co' }] })).toEqual([{ name: 'Jane · j@x.co', value: 'L' }]);
		expect(r.opportunityOptions({ opportunities: [{ id: 'O', title: 'Deal' }] })).toEqual([{ name: 'Deal', value: 'O' }]);
	});

	it('turns gateway errors into one readable line', () => {
		expect(r.describeApiError(401, {})).toMatch(/invalid, revoked/);
		expect(r.describeApiError(402, {})).toMatch(/credits/);
		expect(r.describeApiError(403, {})).toMatch(/scope/);
		expect(r.describeApiError(422, { detail: [{ loc: ['body', 'name'], msg: 'field required' }] })).toBe(
			'Inflowave API error (422): name: field required',
		);
		expect(r.describeApiError(500, { detail: { a: 1 } })).toBe('Inflowave API error (500): {"a":1}');
		expect(r.describeApiError(404, undefined)).toBe('Inflowave API error (404)');
	});
});
