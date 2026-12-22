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

3. Open the link Claude gives you. On the first visit, the empty database is filled with the **Template** base (Projects, Tasks and Team tables with sample records and one of each view), so you can see how everything works. Rename it, change it, or delete it and create your own base from Home.

To update your copy later, pull the latest code, run the build again, and ask Claude to republish dist/ to your artifact. Republishing changes the app, never your data.

## Build

```sh
sh scripts/build.sh   # concatenates src/js/*.js into dist/app.js, copies CSS, HTML and template.json
```

```sh
node tests/run.mjs     # checks dates, links, duplicating, converting and saving against a pretend database
```

Preview locally with `python3 -m http.server 8765 --directory dist`. Outside Claude the page runs on the Template base and does not save changes.

## The Template base

`src/template.json` holds the base a new copy starts with: `meta`, `tables`, `views` and `records`, each a list of database documents with their ids. The app writes it into the database the first time a copy with an empty database is opened by someone who can edit it. To change what new copies start with, edit that file (or export a base you've built into it) and rebuild. Its photos (team headshots, project covers, two task attachments) are files in `src/demo/` that ship with the app, so every copy can show them; a photo someone uploads instead is stored in their own artifact.

## Layout

- `src/index.html` – page shell (`__V__` is replaced with a cache-busting build stamp)
- `src/app.css` – all styles
- `src/js/` – app modules, concatenated in filename order into one IIFE
- `src/template.json` – the starting base for new copies
- `src/demo/` – sample photos used by the Template base
- `scripts/` – build script
- `tests/` – automated checks

## Credits

Sample photos in `src/demo/` are from [Unsplash](https://unsplash.com) and used under the [Unsplash License](https://unsplash.com/license).
