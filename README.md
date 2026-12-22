# Mable

A relational database app that runs as a Claude artifact: grid, kanban, calendar, timeline and gallery views over linked tables, with data stored in the artifact's built-in database.

## Make your own Mable

Each published copy of Mable is its own artifact with its own database, so your copy's data is yours alone. Sharing your artifact link later lets people work in *your* base; to give someone their own, have them follow these steps.

You need [Claude Code](https://claude.com/claude-code) with the Claude artifacts connector turned on.

1. Clone this repository and build it:

   ```sh
   git clone https://github.com/ethangromet/mable.git
   cd mable
   sh scripts/build.sh
   ```

2. In Claude Code, from the `mable` folder, ask:

   > Publish my own copy of Mable.

   The repo's `CLAUDE.md` tells Claude the exact steps, including turning on the database and attachments for the new artifact, so there's nothing else to ask for.

3. Open the link Claude gives you. On the first visit, the empty database is filled with three template bases, **Product** (tasks, projects and team), **Marketing** (content and campaigns) and **Sales** (deals, companies, contacts and goals), so you can see how everything works. Choose **Use template** from a template's menu on Home to get your own copy, change or delete them, or create an empty base.

To update your copy later, pull the latest code, run the build again, and ask Claude to republish dist/ to your artifact. Republishing changes the app, never your data.

## Build

```sh
sh scripts/build.sh   # concatenates src/js/*.js into dist/app.js, copies CSS, HTML and template.json
```

```sh
node tests/run.mjs     # checks dates, links, duplicating, converting and saving against a pretend database
```

Preview locally with `python3 -m http.server 8765 --directory dist`. Outside Claude the page runs on the template bases and does not save changes.

## The template bases

`src/template.json` holds the bases a new copy starts with, Product, Marketing and Sales: `meta`, `tables`, `views` and `records`, each a list of database documents with their ids. The app writes them into the database the first time a copy with an empty database is opened by someone who can edit it. To change what new copies start with, edit that file (or export a base you've built into it) and rebuild. The sample dates move by whole weeks to match the day a copy is first opened, so the work always looks current. Its photos (team headshots, project covers, content thumbnails) are files in `src/demo/` that ship with the app, so every copy can show them; a photo someone uploads instead is stored in their own artifact.

## Layout

- `src/index.html` – page shell (`__V__` is replaced with a cache-busting build stamp)
- `src/app.css` – all styles
- `src/js/` – app modules, concatenated in filename order into one IIFE
- `src/template.json` – the starting bases for new copies
- `src/demo/` – sample photos and drawings used by the template bases
- `scripts/` – build script
- `tests/` – automated checks

## Credits

Sample photos in `src/demo/` are from [Unsplash](https://unsplash.com) and used under the [Unsplash License](https://unsplash.com/license).
