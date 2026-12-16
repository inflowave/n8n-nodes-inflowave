/**
 * Pure request builders for the Inflowave API.
 *
 * Nothing in here touches n8n at runtime, so the auth, workspace-header and
 * body-shape rules can be unit tested without an n8n instance. The node files
 * turn a RequestSpec into a real HTTP call.
 *
 * The rules mirror the Inflowave Zapier integration (inflowave_zapier).
 */

export const BASE_URL = 'https://api.inflowave.io';

export type Json = Record<string, unknown>;

export interface RequestSpec {
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	/** Path relative to BASE_URL. */
	url: string;
	headers?: Record<string, string>;
	qs?: Record<string, string | number>;
	body?: Json;
}

/** Sends a spec and returns the parsed JSON. Injected so tests can fake it. */
export type Requester = (spec: RequestSpec) => Promise<unknown>;

const SUB_ACCOUNT_HEADER = 'X-Sub-Account-Id';

/**
 * API-key writes to workspace-scoped paths must say which workspace they act
 * in, or the gateway refuses them with 422 sub_account_required. Reads and
 * dropdown lookups never send it.
 */
export function workspaceHeaders(subAccountId?: string | null): Record<string, string> {
	return subAccountId ? { [SUB_ACCOUNT_HEADER]: String(subAccountId) } : {};
}

/** The Authorization header every call carries. */
export function authHeaders(apiKey: string): Record<string, string> {
	return { Authorization: `Bearer ${apiKey}` };
}

/** Inflowave services wrap lists in different envelope keys, or return a bare array. */
export function extractList(json: unknown, ...keys: string[]): Json[] {
	if (Array.isArray(json)) return json as Json[];
	if (json && typeof json === 'object') {
		const obj = json as Json;
		for (const k of keys) {
			if (Array.isArray(obj[k])) return obj[k] as Json[];
		}
		if (Array.isArray(obj.data)) return obj.data as Json[];
		const data = obj.data as Json | undefined;
		if (data && Array.isArray(data.items)) return data.items as Json[];
		if (Array.isArray(obj.items)) return obj.items as Json[];
		if (Array.isArray(obj.results)) return obj.results as Json[];
	}
	return [];
}

/** Unwrap `{ lead }` / `{ data }` envelopes. */
export function unwrap(json: unknown, ...keys: string[]): Json {
	if (!json || typeof json !== 'object') return {};
	const obj = json as Json;
	for (const k of [...keys, 'data']) {
		const v = obj[k];
		if (v && typeof v === 'object' && !Array.isArray(v)) return v as Json;
	}
	return obj;
}

const isBlank = (v: unknown) => v === undefined || v === null || v === '';
const enc = encodeURIComponent;

// ---------------------------------------------------------------- Lead

export interface LeadFields {
	name?: string;
	email?: string;
	phone?: string;
	instagram_username?: string;
	pipeline_stage?: string;
	opportunity_value?: number | string;
	notes?: string;
	industry?: string;
}

/** Create Lead: the one lead call that carries a user-chosen workspace. */
export function createLead(workspaceId: string, f: LeadFields): RequestSpec {
	return {
		method: 'POST',
		url: '/api/v2/leads',
		headers: workspaceHeaders(workspaceId),
		body: {
			name: f.name,
			email: f.email || null,
			phone: f.phone || null,
			instagram_username: f.instagram_username || null,
			pipeline_stage: f.pipeline_stage || undefined,
			opportunity_value: isBlank(f.opportunity_value) ? undefined : Number(f.opportunity_value),
			notes: f.notes || undefined,
			industry: f.industry || undefined,
		},
	};
}

/** Update Lead: only fields the user filled in are sent. */
export function updateLead(leadId: string, f: LeadFields, workspaceId?: string | null): RequestSpec {
	const body: Json = {};
	if (f.name) body.name = f.name;
	if (f.email) body.email = f.email;
	if (f.phone) body.phone = f.phone;
	if (f.instagram_username) body.instagram_username = f.instagram_username;
	if (f.pipeline_stage) body.pipeline_stage = f.pipeline_stage;
	if (f.notes) body.notes = f.notes;
	if (f.industry) body.industry = f.industry;
	if (!isBlank(f.opportunity_value)) body.opportunity_value = Number(f.opportunity_value);
	return {
		method: 'PATCH',
		url: `/api/v2/leads/${enc(leadId)}`,
		headers: workspaceHeaders(workspaceId),
		body,
	};
}

export function getLead(leadId: string): RequestSpec {
	return { method: 'GET', url: `/api/v2/leads/${enc(leadId)}` };
}

/** Find Lead: free-text search, newest first. */
export function findLeads(query: string, limit = 10): RequestSpec {
	return {
		method: 'GET',
		url: '/api/v2/leads',
		qs: { search: query.trim(), limit, order_by: 'created_at', order_dir: 'desc' },
	};
}

export function addTag(leadId: string, tag: string, color?: string, workspaceId?: string | null): RequestSpec {
	// The public leads endpoint expects { name }.
	const body: Json = { name: tag };
	if (color) body.color = color;
	return {
		method: 'POST',
		url: `/api/v2/leads/${enc(leadId)}/tags`,
		headers: workspaceHeaders(workspaceId),
		body,
	};
}

export function setLeadNotes(leadId: string, note: string, workspaceId?: string | null): RequestSpec {
	const body: Json = {};
	if (!isBlank(note)) body.notes = note;
	return {
		method: 'PUT',
		url: `/api/v2/leads/${enc(leadId)}/notes`,
		headers: workspaceHeaders(workspaceId),
		body,
	};
}

// ---------------------------------------------------------------- Messages

export function sendSms(workspaceId: string, to: string, message: string, fromNumberId?: string | number): RequestSpec {
	const body: Json = { to_number: to, message };
	// The backend field is twilio_phone_number_id (int); any other name is
	// silently dropped and the SMS goes out from the default number.
	if (!isBlank(fromNumberId)) {
		const n = parseInt(String(fromNumberId), 10);
		body.twilio_phone_number_id = Number.isNaN(n) ? fromNumberId : n;
	}
	return { method: 'POST', url: '/api/sms/send', headers: workspaceHeaders(workspaceId), body };
}

export interface EmailFields {
	text_content?: string;
	from_email?: string;
	from_name?: string;
	lead_id?: string;
}

export function sendEmail(
	workspaceId: string,
	to: string | string[],
	subject: string,
	html: string,
	f: EmailFields = {},
): RequestSpec {
	const list = Array.isArray(to) ? to : to.split(',');
	const body: Json = {
		to_emails: list.map((s) => s.trim()).filter(Boolean),
		subject,
		html_content: html,
	};
	if (f.text_content) body.text_content = f.text_content;
	if (f.from_email) body.from_email = f.from_email;
	if (f.from_name) body.from_name = f.from_name;
	if (f.lead_id) body.lead_id = f.lead_id;
	return { method: 'POST', url: '/api/email/send', headers: workspaceHeaders(workspaceId), body };
}

// ---------------------------------------------------------------- Opportunities

export function createOpportunity(
	pipelineId: string,
	stageId: string,
	leadId: string,
	value?: number | string,
	title?: string,
	workspaceId?: string | null,
): RequestSpec {
	const body: Json = { stage_id: stageId, lead_id: leadId };
	if (!isBlank(value)) body.value = Number(value);
	if (title) body.title = title;
	return {
		method: 'POST',
		url: `/api/pipelines/${enc(pipelineId)}/opportunities`,
		headers: workspaceHeaders(workspaceId),
		body,
	};
}

export function moveOpportunity(
	pipelineId: string,
	opportunityId: string,
	stageId: string,
	workspaceId?: string | null,
): RequestSpec {
	return {
		method: 'POST',
		url: `/api/pipelines/${enc(pipelineId)}/opportunities/${enc(opportunityId)}/move`,
		headers: workspaceHeaders(workspaceId),
		body: { stage_id: stageId },
	};
}

// ---------------------------------------------------------------- Lookups

/** Actions on an existing lead act in that lead's own workspace. */
export async function leadWorkspace(request: Requester, leadId: string): Promise<string | undefined> {
	const lead = unwrap(await request(getLead(leadId)), 'lead');
	return (lead.sub_account_id as string | undefined) ?? undefined;
}

/** Deals live in their pipeline's workspace. */
export async function pipelineWorkspace(request: Requester, pipelineId: string): Promise<string | undefined> {
	const rows = extractList(await request({ method: 'GET', url: '/api/pipelines' }), 'pipelines');
	const match = rows.find((p) => String(p.id) === String(pipelineId));
	return (match?.sub_account_id as string | undefined) ?? undefined;
}

export const listSubAccounts = (): RequestSpec => ({ method: 'GET', url: '/api/sub-accounts' });
export const listPipelines = (): RequestSpec => ({ method: 'GET', url: '/api/pipelines' });
export const listStages = (pipelineId: string): RequestSpec => ({
	method: 'GET',
	url: `/api/pipelines/${enc(pipelineId)}/stages`,
});
export const listPhoneNumbers = (): RequestSpec => ({ method: 'GET', url: '/api/sms/phone-numbers' });
export const listLeads = (limit = 50): RequestSpec => ({
	method: 'GET',
	url: '/api/v2/leads',
	qs: { order_by: 'created_at', order_dir: 'desc', limit, offset: 0 },
});
export const listOpportunities = (pipelineId: string): RequestSpec => ({
	method: 'GET',
	url: `/api/pipelines/${enc(pipelineId)}/opportunities`,
	qs: { limit: 50, offset: 0 },
});
export const listFormSubmissions = (limit = 50): RequestSpec => ({
	method: 'GET',
	url: '/api/forms/all/submissions',
	qs: { limit },
});

interface Option {
	name: string;
	value: string | number;
}

export function subAccountOptions(json: unknown): Option[] {
	return extractList(json, 'sub_accounts').map((s) => ({
		name: s.is_default ? `${s.name || 'Default'} (default)` : String(s.name || s.id),
		value: (s.id ?? s.sub_account_id) as string,
	}));
}

export function pipelineOptions(json: unknown): Option[] {
	return extractList(json, 'pipelines')
		.filter((p) => !p.is_archived)
		.map((p) => ({ name: p.is_default ? `${p.name} (default)` : String(p.name), value: p.id as string }));
}

export function stageOptions(json: unknown): Option[] {
	return extractList(json, 'stages')
		.sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0))
		.map((s) => ({ name: String(s.display_name || s.name), value: s.id as string }));
}

export function phoneNumberOptions(json: unknown): Option[] {
	return extractList(json, 'phone_numbers', 'numbers').map((n) => ({
		name: n.friendly_name ? `${n.phone_number} (${n.friendly_name})` : String(n.phone_number || n.id),
		value: n.id as number,
	}));
}

export function leadOptions(json: unknown): Option[] {
	return extractList(json, 'leads').map((l) => {
		const id = (l.id ?? l.lead_id) as string;
		return {
			name: [l.name, l.email || l.instagram_username].filter(Boolean).join(' · ') || id,
			value: id,
		};
	});
}

export function opportunityOptions(json: unknown): Option[] {
	return extractList(json, 'opportunities').map((o) => ({
		name: String(o.title || o.name || o.contact_name || o.id),
		value: o.id as string,
	}));
}

// ---------------------------------------------------------------- Webhooks

export const WEBHOOK_EVENTS = [
	{ name: 'Instagram DM Received', value: 'instagram.dm_received' },
	{ name: 'Lead Created', value: 'lead.created' },
	{ name: 'Lead Updated', value: 'lead.updated' },
	{ name: 'Note Added', value: 'note.added' },
	{ name: 'Opportunity Stage Changed', value: 'opportunity.stage_changed' },
	{ name: 'Tag Added to Lead', value: 'tag.added' },
] as const;

/** Same endpoint, trailing slash included, the Zapier hook factory uses. */
export function subscribeWebhook(event: string, targetUrl: string): RequestSpec {
	return {
		method: 'POST',
		// The trailing slash is required: without it the route 307-redirects to an
		// internal host the client cannot resolve.
		url: '/api/agency/webhooks/',
		body: {
			name: `n8n · ${event}`,
			webhook_url: targetUrl,
			events: [event],
			description: 'Auto-managed by the Inflowave n8n node. Do not edit.',
		},
	};
}

export function unsubscribeWebhook(webhookId: string | number): RequestSpec {
	return { method: 'DELETE', url: `/api/agency/webhooks/${enc(String(webhookId))}` };
}

/**
 * Shape a delivered event like the Zapier hook does: swap the stored (encrypted)
 * `changes` for a plain `changed_fields` list and make sure `event` is set.
 * Lead enrichment is done by the caller (it needs an HTTP call).
 */
export function normaliseEvent(raw: unknown, event: string): { item: Json; leadId?: string } {
	const obj: Json = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Json) } : { value: raw };
	const data = obj.data as Json | undefined;
	const leadId = (obj.lead_id as string | undefined) || (data?.lead_id as string | undefined);
	const changes = obj.changes;
	if (changes && typeof changes === 'object' && !Array.isArray(changes)) {
		obj.changed_fields = Object.keys(changes as Json).filter((k) => k !== 'name_search');
	}
	delete obj.changes;
	if (!obj.event) obj.event = event;
	return { item: obj, leadId };
}

/** Merge a read lead into an event, never overwriting what the event carried. */
export function mergeLead(item: Json, lead: Json): Json {
	const out: Json = { ...item, lead };
	for (const k of ['name', 'email', 'phone', 'instagram_username', 'pipeline_stage', 'sub_account_id']) {
		if (lead[k] != null && out[k] == null) out[k] = lead[k];
	}
	return out;
}

/** Flatten a gateway error body into one readable line (FastAPI returns arrays). */
export function describeApiError(status: number, body: unknown): string {
	if (status === 401) return 'Your Inflowave API key is invalid, revoked, or missing the required scope.';
	if (status === 402) return 'This action requires available credits or wallet balance on your Inflowave account.';
	if (status === 403)
		return 'Your API key does not have the scope required for this action. Add the scope at app.inflowave.io → Settings → API Keys.';
	let d: unknown = '';
	if (body && typeof body === 'object') {
		const b = body as Json;
		d = b.detail || b.message || b.error || '';
	}
	if (Array.isArray(d)) {
		d = d
			.map((e: Json) => {
				const loc = Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : e.loc;
				return `${loc}: ${e.msg || e.type || ''}`;
			})
			.join('; ');
	} else if (d && typeof d === 'object') {
		d = JSON.stringify(d);
	}
	return `Inflowave API error (${status})${d ? ': ' + d : ''}`;
}
