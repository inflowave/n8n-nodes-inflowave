# n8n-nodes-inflowave

n8n community node for [Inflowave](https://inflowave.io), the CRM agencies run their clients on. Create and update leads, send SMS and email, manage deals, and start workflows the moment something happens in Inflowave.

[n8n](https://n8n.io) is a workflow automation platform. See the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Installation

In n8n open **Settings, Community Nodes, Install** and enter `n8n-nodes-inflowave`.

## Credentials

1. In Inflowave open **Settings, API Keys** and create a scoped key. It starts with `ifw_`.
2. Grant the scopes for what you plan to do (read and write leads, send SMS, send email, pipelines).
3. In n8n create an **Inflowave API** credential and paste the key. n8n tests it with `GET /api/account`.

Requests go to `https://api.inflowave.io` with `Authorization: Bearer <key>`. The key is bound to your agency, so no account id is asked for.

## Inflowave node

| Resource | Operation | What it does |
|---|---|---|
| Lead | Create | Create a lead in a workspace |
| Lead | Update | Update name, contact details, stage, value, notes |
| Lead | Get | Read one lead |
| Lead | Find | Search by name, email or Instagram username |
| Lead | Add Tag | Tag a lead |
| Lead | Set Notes | Replace the notes on a lead |
| Message | Send SMS | Text from your Inflowave number (uses credits) |
| Message | Send Email | Email from your verified sending domain |
| Opportunity | Create | Create a deal for a lead in a pipeline stage |
| Opportunity | Move to Stage | Move a deal to another stage |
| Form Submission | Get Many | Recent submissions across all your forms |

Workspaces, leads, pipelines, stages, opportunities and phone numbers are chosen from drop-downs that load from your account. You can also pass an ID with an expression.

### Workspaces

Create Lead, Send SMS and Send Email act in the workspace you pick. Actions on an existing lead or deal (Update, Add Tag, Set Notes, Create Opportunity, Move to Stage) act in that lead's or pipeline's own workspace, which the node looks up for you. Reads and searches are not workspace scoped.

## Inflowave Trigger node

Starts a workflow instantly through an Inflowave webhook. Activating the workflow registers the webhook, deactivating it removes it.

Events: Lead Created, Lead Updated, Tag Added to Lead, Note Added, Opportunity Stage Changed, Instagram DM Received.

Events carry IDs rather than contact details, so by default the trigger reads the lead named in the event and adds its readable fields (switch off with **Include Lead Details**). For Lead Updated, `changes` is replaced by a `changed_fields` list.

## Development

```bash
npm install
npm run lint
npm test
npm run build
npm run dev   # local n8n with the node loaded
```

Request building (auth header, workspace header rules, body shapes) lives in `nodes/Inflowave/requests.ts` and is covered by `test/`.

## Releasing

Tag a version (`npm run release`). The `Publish` workflow publishes to npm with a provenance statement. See `.github/workflows/publish.yml` for the one-time npm setup.

## License

[MIT](LICENSE)
