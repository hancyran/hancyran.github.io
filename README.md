# Haoxi Ran — Academic Homepage

Source for [haoxiran.com](https://haoxiran.com), built as a static Astro site.
The site preserves the existing profile, publications, education, experience,
awards, professional service, qualifications, CV, media, and legacy publication
URLs from the previous Jekyll homepage.

## Local development

```sh
npm ci
npm run dev
```

## Validation

```sh
npm run validate
npm run build
npm run test:e2e
npm run links:check
```

Content lives in `src/content`, site settings live in `src/config/site.yaml`,
and owned media is prepared from `src/config/media.yaml` by
`npm run media:prepare`.

GitHub Pages deployment configuration is retained in `.github/workflows/pages.yml`.
