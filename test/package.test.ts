import { describe, expect, it } from 'vitest';

import pkg from '../package.json';
import { InflowaveApi } from '../credentials/InflowaveApi.credentials';
import { Inflowave } from '../nodes/Inflowave/Inflowave.node';
import { InflowaveTrigger } from '../nodes/InflowaveTrigger/InflowaveTrigger.node';

describe('credential', () => {
	const cred = new InflowaveApi();

	it('sends the API key as a Bearer header and tests GET /api/account', () => {
		expect(cred.authenticate.properties.headers).toEqual({ Authorization: '=Bearer {{$credentials.apiKey}}' });
		expect(cred.test.request).toMatchObject({ baseURL: 'https://api.inflowave.io', url: '/api/account', method: 'GET' });
	});

	it('hides the key', () => {
		expect(cred.properties[0].typeOptions).toEqual({ password: true });
	});
});

describe('nodes', () => {
	const node = new Inflowave();
	const props = node.description.properties;

	it('declares every load-options method it references', () => {
		const used = props.map((p) => p.typeOptions?.loadOptionsMethod).filter(Boolean);
		const nested = props.flatMap((p) => ((p.options ?? []) as { typeOptions?: { loadOptionsMethod?: string } }[]).map((o) => o.typeOptions?.loadOptionsMethod)).filter(Boolean);
		for (const m of [...used, ...nested]) expect(Object.keys(node.methods.loadOptions)).toContain(m);
	});

	it('covers the Zapier operations', () => {
		const ops = props.filter((p) => p.name === 'operation').flatMap((p) => (p.options as { value: string }[]).map((o) => o.value));
		for (const op of ['create', 'update', 'addTag', 'setNotes', 'find', 'sendSms', 'sendEmail', 'move']) expect(ops).toContain(op);
	});

	it('trigger subscribes on a POST webhook and has no inputs', () => {
		const t = new InflowaveTrigger();
		expect(t.description.inputs).toEqual([]);
		expect(t.description.webhooks?.[0].httpMethod).toBe('POST');
		expect(Object.keys(t.webhookMethods.default).sort()).toEqual(['checkExists', 'create', 'delete']);
	});
});

describe('package', () => {
	it('has zero runtime dependencies', () => {
		expect((pkg as { dependencies?: object }).dependencies ?? {}).toEqual({});
	});

	it('is tagged as a community node and lists its entry points', () => {
		expect(pkg.keywords).toContain('n8n-community-node-package');
		expect(pkg.n8n.credentials).toEqual(['dist/credentials/InflowaveApi.credentials.js']);
		expect(pkg.n8n.nodes).toHaveLength(2);
	});
});
