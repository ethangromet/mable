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
4. Generate `MABLE_BOT_KEY` with Secrets (`bind-app-secrets` / the Secrets card) so Grok Bot can call the Mable API. Bot access is optional for opening the app.
5. If a database is available, run `npm run test:db` with `TEST_DATABASE_URL`.
6. Keep the app private. Propose a private publish. Do not make it public unless the user asks.
7. After publish, tell the user to invite teammates through Access, and that signed-in people are identified automatically.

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
