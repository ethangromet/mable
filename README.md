# Mable

![Mable: Project & Task Manager](brand/mable-cover.jpg)

Mable is an open-source project and task manager for **ChatGPT Sites, Claude Artifacts, and Grok Bot Apps**. Plan projects, run a content calendar, or track deals. Switch between grid, kanban, calendar, timeline, and gallery views of the same records.

## Choose a platform

Each copy has its own database. Changes stay in that copy. To work together, share one deployment with your team.

| Platform | How teammates join | Who can change shared data |
| --- | --- | --- |
| [ChatGPT Sites](#chatgpt-sites) | Invite people through **Share** | The owner and people granted **Contributor** in Mable |
| [Claude Artifacts](#claude-artifacts) | Share the artifact in Claude | Contributors or editors, depending on your plan |
| [Grok Bot Apps](#grok-bot-apps) | Invite people through **Access** | Signed-in teammates have contributor access by default |

Start with **Product**, **Marketing**, or **Sales**. Open a template’s menu on Home and choose **Use template** to make a working copy, or create an empty base.

## ChatGPT Sites

Paste this into ChatGPT or Codex with Sites enabled.

> Set up Mable from https://github.com/ethangromet/mable as a private ChatGPT Site. Follow the ChatGPT Sites section of AGENTS.md, configure the owner from the Site’s access settings, and give me the link.

Open the Site with your ChatGPT account. Check that **People and permissions** shows you as the owner. Mable uses ChatGPT sign-in, D1 for shared records, and R2 for attachments.

### Share your Site

1. In ChatGPT Sites, use **Share** to invite teammates as visitors. Each person appears in Mable after their first visit.
2. In Mable, open **People and permissions** in the top bar. New visitors start as viewers. Select **Contributor** beside a name to let that person change shared data.
3. To remove access, use **Share** in ChatGPT Sites. Check any group or workspace access too.

Everyone admitted to the Site can read **all bases and attachments**. Each person’s inbox state is private. Use separate Sites for different audiences. Only grant Site editor access to people who should be able to change the app’s code.

### Work with ChatGPT

Assign a task to ChatGPT or mention **@ChatGPT** in a comment. This queues the task. With the Mable Site plugin connected, ask ChatGPT to list the queue, read a task, and post its answer as a comment. Only the owner and contributors can post answers. Answering a task clears it from the queue and leaves its record status unchanged.

## Claude Artifacts

Paste this into Claude with the artifacts connector enabled.

> Download https://github.com/ethangromet/mable, follow CLAUDE.md, and publish my own private copy of Mable.

Share the artifact in Claude. Give teammates who should change data **Contributor** access where available. On plans that require **Editor**, they can also change the app. See [Claude installation and updates](CLAUDE.md) for the build and publishing steps.

## Grok Bot Apps

Paste this into Grok Bot.

> Set up Mable from https://github.com/ethangromet/mable as a private Grok Bot App. Follow the Grok Bot App section of AGENTS.md and show me the preview.

Grok Build provisions PostgreSQL and identifies signed-in teammates. Use **Access** to invite people. Reserve app Editor access for developers who should be able to change the code.

### Connect Grok Bot after publishing

After a private Grok Bot App is live, Grok Bot needs **two keys** to work in it. Save both as environment secrets in Vault so bots can use them in Shell. Do not paste the values into chat.

1. **`MABLE_BOT_KEY`** — generated during publish on the app's Secrets card. Send it in the `x-mable-key` request header. It authenticates the caller to Mable as the `Grok` bot with permission to read, create, update, and delete shared Mable data.
2. **`GROK_BUILD_API_KEY`** — a Grok Build API key with the **Open apps** permission. Create it from the app's page at [https://grok.com/dashboard/shared-resources/apps](https://grok.com/dashboard/shared-resources/apps) or [https://grok.com/dashboard/shared-resources/apps/security/api-keys](https://grok.com/dashboard/shared-resources/apps/security/api-keys). Send it in the `x-cursor-app-token` request header to get past Grok Build's private-app sign-in gate. `CURSOR_*` environment secret names are reserved in Vault, so save this key as `GROK_BUILD_API_KEY`, not `CURSOR_API_KEY`.

A public app only needs `MABLE_BOT_KEY`.

Check the connection with both headers. Keep redirects disabled when sending credentials.

```sh
curl --max-redirs 0 -sS \
  -H "x-cursor-app-token: $GROK_BUILD_API_KEY" \
  -H "x-mable-key: $MABLE_BOT_KEY" \
  "https://<your-app>.apps.grok.bot/api/agents/guide"
```

Use **Inbox → Work with Grok** for on-demand and hourly prompts. The bot reads `GET /api/jobs` and `GET /api/agents/guide` and must include the current document version on writes. The bot can read, create, update, and delete bases, tables, views, jobs, records, comments, and history.

## Development

Use Node.js 24 and run `npm ci` once. Build the target you want to publish last because the builds share `dist/`.

| Target | Build | Output | Tests |
| --- | --- | --- | --- |
| ChatGPT Sites | `npm run build:sites` | `dist/server/index.js` and hosting manifest | `npm run test:sites` |
| Claude Artifacts | `npm run build:claude` | Static files in `dist/` | `npm run test:claude` |
| Grok Bot Apps | `npm run build` | `public/` and hosted functions in `api/` | `npm run test:grok` |

- **ChatGPT Sites** — Run `BROWSER_TEST=1 npm run test:sites` with Chrome installed to test sharing in two browser sessions. Tests use local D1 and R2 emulation. The Worker trusts identity headers supplied by Sites. Keep local tests on loopback. See [AGENTS.md](AGENTS.md#chatgpt-sites) for deployment settings.
- **Claude Artifacts** — After building, preview with `python3 -m http.server 8765 --directory dist`. Changes in that preview are temporary.
- **Grok Bot Apps** — After building, point `DATABASE_URL` at a dedicated PostgreSQL database and run `MABLE_LOCAL=1 npm start`. Open [Mable locally](http://127.0.0.1:3000). Development mode simulates a signed-in user. For integration tests, run `TEST_DATABASE_URL=postgresql://localhost/mable_test npm run test:db` against a disposable database.

`npm test` runs the Grok and Claude unit suites. [GitHub Actions](.github/workflows/test.yml) checks all three platforms on pull requests and pushes to `main`.

### Source layout

- `src/` contains the shared interface, styles, templates, and demo photos.
- `hosts/chatgpt/`, `hosts/claude/`, and `hosts/grok/` adapt the app to each platform.
- `hosts/web/` contains the browser sync code shared by ChatGPT Sites and Grok Bot Apps.
- `drizzle/` holds the ChatGPT Sites database migrations.
- `server/`, `api/`, and `cursor/` contain the Grok backend, hosted functions, and identity integration. Sites also uses `server/template.mjs` to initialize sample data.
- `scripts/build.mjs` builds each client. `scripts/sites.mjs` packages the ChatGPT Sites Worker.

## License and credits

Mable is free to use, change, and share under the [MIT License](LICENSE).

Sample photos in `src/demo/` are from [Unsplash](https://unsplash.com) and used under the [Unsplash License](https://unsplash.com/license).
