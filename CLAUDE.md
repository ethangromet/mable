# Mable

Read `AGENTS.md` first. This file is the Claude artifact path.

Mable runs on Claude Artifacts, Grok Bot Apps, and ChatGPT Sites. The shared source is in `src/` and the Claude host files are in `hosts/claude/`. `npm run build:claude` writes the publishable page to `dist/`. Never edit `dist/` by hand.

## Publishing a copy of Mable

When the user asks to publish, install, deploy or "make my own" Mable (or this app) on Claude, do all of these steps without asking them to turn anything on:

1. Run `npm run build:claude`, then `npm run test:claude`. If a test fails, fix it before publishing.
2. Publish every file in `dist/` with the artifacts connector's `publish_files`, title "Mable", icon "spreadsheet", each served at its path inside `dist/`: `index.html`, `app.js`, `app.css`, `template.json`, `thumb.jpg` (the cover image), and each photo in `dist/demo/` as `demo/<name>.jpg`.
3. Right away, call `declare_capabilities` on the new artifact (base_version = the version the publish returned) with exactly:
   `{"db": {}, "assets": {}, "downloads": {}, "desktop": {}, "user": {"scopes": ["profile"]}}`
   Without this the page opens but can't save anything. Never skip it. (`desktop` only gives the installed app Mable's icon.)
4. Save the new copy's link in its database with `db_write`: set `agents/home` to `{"url": "<the artifact's claude.ai link>"}`. Claude sessions read it to know this copy's link.
5. Give the user the link. Tell them the first visit fills their new database with three template bases, Product, Marketing and Sales, which they can copy with "Use template", change or delete. Also tell them how to bring in their team: share the artifact from its page on claude.ai, and give people who should edit Contributor access (Team and Enterprise plans) or Editor access (Pro, Max and Ultra, which have no Contributor level).

## Updating an existing copy

Rebuild and run `npm run test:claude` (every test must pass), then `publish_files` the same files with the artifact's slug and its current version as base_version. Republishing changes the app, never the data. If `read_declaration` shows any of the capabilities above missing, declare them first.

## Tests

`npm run test:claude` runs the shared UI plus the Claude host against a pretend database and page; it needs only Node. GitHub runs checks for all three platforms on every push to main and on pull requests (`.github/workflows/test.yml`). When you fix a bug, add a test that fails without the fix.

## Claude in Mable

Claude is a member of every base (id `claude`). Assigning Claude or @mentioning Claude queues a job in `jobs/<recordId>`; Mable runs nothing itself: people ask Claude in the Claude app (or set up their own scheduled task), and that session does the work through the database. The page never promises when. The page writes the rules they follow to `agents/guide` (`hosts/claude/js/p-agents.js`); bump `AGENT_GUIDE_V` whenever the guide changes. New users learn this from the built-in "Work with Claude" message pinned in everyone's Inbox; its copy-and-paste prompts name no link, since Claude finds the copy by its title "Mable", so keep that message's prompts in step with the guide.

## The Help page

The book icon opens Help, written in Markdown in `HELP` (`src/js/t-help.js`) plus `HOST_HELP` (`hosts/claude/js/0-host.js`). The page and its "Copy as Markdown" button both use that text. When a change alters something Help describes, such as a button's name or place, update Help too.

## The template bases

`src/template.json` holds the bases a new copy starts with, Product, Marketing and Sales (collections `meta`, `tables`, `views`, `records`, each a list of documents with ids, one per line). `template: true` on a `meta` document lists that base under Templates on Home. The app writes them into an empty database on first open (`seedTemplate` in `src/js/c-store.js`). Its `today` is the day the sample dates are written around; `freshenTemplate` moves every date by whole weeks to match the day a copy is first opened, so if you rewrite the dates, update `today` too. Never leave a real person or Claude assigned in the sample. Keep link fields two-way: a record listed in a link field must list the other record back in the inverse field.

The sample photos in `src/demo/` are free Unsplash photos, and the `content-*.jpg` thumbnails are our own drawings; template attachments point at them as `demo/<name>.jpg`, which `safeImg` in `src/js/a-core.js` allows.
