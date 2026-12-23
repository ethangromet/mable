# Mable

![Mable: Project & Task Manager](brand/mable-cover.jpg)

A project and task manager for planning work, tracking tasks, running a content calendar, or managing sales deals. See the same work as a grid, kanban, calendar, timeline, or gallery.

One shared app, two ways to use it.

## Use on Grok Bot

Paste this repository URL into Grok Bot and say:

> Set up Mable for me

Grok Bot builds a private Grok Bot App, provisions PostgreSQL, identifies signed-in teammates automatically, and gives you a link. Invite people through Access. Each deployment has its own database.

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
