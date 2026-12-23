# Mable

![Mable: Project & Task Manager](brand/mable-cover.jpg)

A project and task manager for planning work, tracking tasks, running a content calendar, or managing sales deals. See the same work as a grid, kanban, calendar, timeline, or gallery.

One shared app, two ways to use it.

## Use on Grok Bot

Paste this repository URL into Grok Bot and say:

> Set up Mable for me

Grok Bot builds a private Grok Bot App, provisions PostgreSQL, identifies signed-in teammates automatically, and gives you a link. Invite people through Access. Each deployment has its own database.

## Connect Grok Bot after publish

After a private Grok Bot App is live, Grok Bot needs **two keys** to work in it. Save both as environment secrets in Vault so bots can use them in Shell. Do not paste the values into chat.

1. **`MABLE_BOT_KEY`** — generated during publish on the app's Secrets card. Send it in the `x-mable-key` request header. It authenticates the caller to Mable as the `Grok` bot, with scoped bot permissions: create and update bases, tables, views, records, comments, and history. Deletes are blocked.
2. **`GROK_BUILD_API_KEY`** — a Grok Build API key with the **Open apps** permission. Create it from the app's page at [https://grok.com/dashboard/shared-resources/apps](https://grok.com/dashboard/shared-resources/apps) or [https://grok.com/dashboard/shared-resources/apps/security/api-keys](https://grok.com/dashboard/shared-resources/apps/security/api-keys). Send it in the `x-cursor-app-token` request header to get past Grok Build's private-app sign-in gate. `CURSOR_*` environment secret names are reserved in Vault, so save this key as `GROK_BUILD_API_KEY`, not `CURSOR_API_KEY`.

A public app only needs `MABLE_BOT_KEY`.

Check the connection with both headers. Do not follow redirects while sending auth headers:

```sh
curl --max-redirs 0 -sS \
  -H "x-cursor-app-token: $GROK_BUILD_API_KEY" \
  -H "x-mable-key: $MABLE_BOT_KEY" \
  "https://<your-app>.apps.grok.bot/api/agents/guide"
```

Use **Inbox → Work with Grok** for on-demand and hourly prompts. The bot reads `GET /api/jobs` and `GET /api/agents/guide` and must include the current document version on writes. The bot can read shared data and create or update bases, tables, views, jobs, records, comments, and history.

## Use on Claude

Open a published Mable artifact, or ask Claude to build one from this repository:

> Download https://github.com/ethangromet/mable, follow CLAUDE.md, and publish my own copy of Mable.

Claude publishes a private copy with its own built-in database. Share that artifact to bring in your team. You can also run `npm run build:claude` and upload the files in `dist/`.

The first visit fills a new copy with **Product**, **Marketing**, and **Sales** templates. Use **Use template** on Home to start your own base, or create an empty one.

## Local development

Grok Bot App (Node 24 and PostgreSQL):

```sh
npm ci
npm run build
export DATABASE_URL="postgresql://localhost/mable_grok"
export MABLE_LOCAL=1
npm start
```

Open [localhost:3000](http://127.0.0.1:3000). While the app is unpublished, local identity simulates a viewer so the workspace opens without a key.

Claude artifact:

```sh
npm run build:claude
python3 -m http.server 8765 --directory dist
```

Outside Claude the page runs on the template bases and does not save changes.

## Tests

```sh
npm test                 # Grok and Claude unit tests
npm run test:claude      # Claude artifact unit tests
TEST_DATABASE_URL=postgresql://localhost/mable_test npm run test:db
```

## Layout

- `src/` – shared UI, styles, templates, and demo photos
- `hosts/grok/`, `hosts/claude/` – host adapters
- `server/`, `api/` – Grok Bot App server and hosted functions
- `scripts/build.mjs` – `npm run build` (Grok) and `npm run build:claude`

## License and credits

Mable is free to use, change, and share under the [MIT License](LICENSE).

Sample photos in `src/demo/` are from [Unsplash](https://unsplash.com) and used under the [Unsplash License](https://unsplash.com/license).
