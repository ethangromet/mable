# Mable

Mable is a project and task manager with one shared UI in `src/` and two hosts: a Grok Bot App and a Claude artifact.

## Detect the target

- **If you are Grok Bot / Grok Build:** deploy the Grok Bot App from the repo root. Follow **Grok Bot App** below.
- **If you are Claude:** use the Claude artifact target. Follow **Claude artifact** below, and `CLAUDE.md`.
- **If the target platform is unclear:** ask the user whether they want to install Mable on Grok Bot or Claude.

## Grok Bot App

When the user asks to set up, install, deploy, publish, or “make my own” Mable on Grok Bot:

1. Use Node 24. Run `npm ci`, `npm run build`, and `npm test`.
2. Provision PostgreSQL and map its connection string to `DATABASE_URL`. The apps-database skill covers this.
3. Identify signed-in viewers with native Grok Build app identity. Call `add-app-identity` if `cursor/identity.js` is missing. Do **not** use `MABLE_MEMBERS` or personal access keys.
4. Generate `MABLE_BOT_KEY` with Secrets (`bind-app-secrets` / the Secrets card) so Grok Bot can call the Mable API. Bot access is optional for opening the app. The bot role may create and update bases (`meta/`), tables, views, jobs, records, comments, and history. Deletes stay blocked.
5. If a database is available, run `npm run test:db` with `TEST_DATABASE_URL`.
6. Keep the app private. Propose a private publish. Do not make it public unless the user asks.
7. After publish, tell the user to invite teammates through Access, and that signed-in people are identified automatically. Then connect Grok Bot as described below.

### Connect Grok Bot after publish

A private app needs **two keys**. Save both as environment secrets in the user's Vault so bots can use them in Shell. Never print the values.

1. **`MABLE_BOT_KEY`** — generated during publish on the app's Secrets card. Send it in the `x-mable-key` request header. It authenticates the caller to Mable as the `Grok` bot with scoped bot permissions (create and update bases, tables, views, records, comments, and history; deletes blocked).
2. **`GROK_BUILD_API_KEY`** — a Grok Build API key with the **Open apps** permission, created from the app's page at `https://grok.com/dashboard/shared-resources/apps` or `https://grok.com/dashboard/shared-resources/apps/security/api-keys`. Send it in the `x-cursor-app-token` request header to get past Grok Build's private-app sign-in gate. `CURSOR_*` environment secret names are reserved in Vault, so use `GROK_BUILD_API_KEY`, not `CURSOR_API_KEY`.

A public app only needs `MABLE_BOT_KEY`.

Verify with both headers, and do not follow redirects while sending auth headers:

```sh
curl --max-redirs 0 -sS \
  -H "x-cursor-app-token: $GROK_BUILD_API_KEY" \
  -H "x-mable-key: $MABLE_BOT_KEY" \
  "https://<your-app>.apps.grok.bot/api/agents/guide"
```

The bot reads `GET /api/jobs` and `GET /api/agents/guide` and must include the current document version on writes. Follow the guide: it may create and update bases, tables, and views, and it must not delete.

Default scripts: `npm run build`, `npm start`, `npm test`, `npm run test:db`. Published hosting serves `public/` and runs the API from `api/`. Local `npm start` needs `DATABASE_URL`. Set `MABLE_LOCAL=1` to bind to loopback.

Health check: `GET /health`.

## Claude artifact

When the user asks to publish or update Mable on Claude:

1. Run `npm run build:claude` and `npm run test:claude`.
2. Follow `CLAUDE.md` to publish `dist/` with the artifacts connector, declare capabilities, and save the artifact URL.

## Layout

- `src/` — shared UI, CSS, templates, demo photos
- `hosts/grok/` and `hosts/claude/` — host adapters (boot, agent copy, emblems)
- `server/`, `api/`, `cursor/` — Grok Bot App server, hosted functions, identity
- `npm run build` writes the Grok app to `public/`
- `npm run build:claude` writes the Claude artifact to `dist/`
