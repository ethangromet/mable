# Tablecraft

An Airtable-style relational base that runs as a Claude artifact: grid, kanban, calendar, timeline, gallery and form views over linked tables, with data stored in the artifact's built-in database.

## Build

```sh
node scripts/gen-seed.mjs   # writes dist/seed.json (sample "Product Roadmap" base)
sh scripts/build.sh         # concatenates src/js/*.js into dist/app.js, copies CSS and HTML
```

Preview locally with `python3 -m http.server 8765 --directory dist`. Outside Claude the page runs on sample data and does not save changes.

## Layout

- `src/index.html` – page shell (`__V__` is replaced with a cache-busting build stamp)
- `src/app.css` – all styles
- `src/js/` – app modules, concatenated in filename order into one IIFE
- `scripts/` – build and seed generation
