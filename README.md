# Mable

![Mable: Project & Task Manager](brand/mable-cover.jpg)

A project and task manager that runs as a Claude artifact. Plan projects, track tasks, run a content calendar or manage sales deals, and see the same work as a grid, kanban, calendar, timeline or gallery.

Because it's an artifact, there's no server to set up and no separate accounts to make:

- **Shared data.** Your copy has its own built-in database, so everyone you share it with works on the same data.
- **Your team is already there.** Colleagues in your Claude organization show up by name when you assign work or @mention someone.
- **Claude can help.** Assign Claude a task, then ask for it to be done from the Claude app or on a schedule.

## Make your own Mable

You need [Claude Code](https://claude.com/claude-code) with the Claude artifacts connector turned on. Paste this into it:

> Download https://github.com/ethangromet/mable, follow the steps in its CLAUDE.md, and publish my own copy of Mable.

Claude builds it, publishes it to your account, turns on the database and gives you a link. Your copy is private until you share it, and its data is separate from every other copy.

The first time you open the link, your copy fills with three templates: **Product**, **Marketing** and **Sales**. On Home, choose **Use template** from a template's menu to start your own base from it, or create an empty one. You can change or delete the templates.

## Bring in your team

1. Open your copy on claude.ai and choose **Share**. On a Team or Enterprise plan you can share it with your whole organization; on Pro, Max or Ultra, invite people by email.
2. Give the people who should make changes the right access. On Team and Enterprise that's **Contributor**, which lets them change the data but not the app. On Pro, Max and Ultra it's **Editor**, which lets them change both. Viewers and Commenters can look but not edit.
3. Assign work and @mention people by name.

People who open a public link can look but not change anything. Anything in a public copy can be read by anyone signed in to Claude who has the link, so keep private work in a copy you haven't made public.

To give someone a separate Mable of their own, send them this page instead of your link.

## Update your copy

In Claude Code, paste:

> Get the latest version of https://github.com/ethangromet/mable, follow its CLAUDE.md, and update my existing Mable artifact.

Updating changes the app, never your data.

# For developers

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

## License and credits

Mable is free to use, change and share under the [MIT License](LICENSE).

Sample photos in `src/demo/` are from [Unsplash](https://unsplash.com) and used under the [Unsplash License](https://unsplash.com/license).
