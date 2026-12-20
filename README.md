folo.info

A small static blog generated from Markdown files with a plain Node.js script.

## Requirements

- Node.js 22 (see `.nvmrc`)

## Development

```sh
npm install
npm run dev
```

The site is built into `dist/` and served at http://localhost:3000. Content and CSS changes rebuild automatically; restart the dev server after editing files in `src/` other than `styles.css`.

## Build

```sh
npm run build
```

Outputs static HTML into `dist/`. Preview the production build with:

```sh
npm run preview
```

## Content

- Blog posts: `content/post/*.md` with `title` and `date` frontmatter
- Pages: `content/page/*.md` (`home.md` is the homepage, other files become `/<slug>/`)
- Static assets: `public/` (copied as-is into `dist/`)

Markdown is rendered with `marked`.

## Deployment

Pushes to `main` build and deploy `dist/` to GitHub Pages via GitHub Actions. No secrets are required.
