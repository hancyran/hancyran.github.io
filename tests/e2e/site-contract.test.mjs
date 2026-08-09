import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (path) => readFile(join(root, path), "utf8");

const componentPaths = [
  "src/components/Header.astro",
  "src/components/Footer.astro",
  "src/components/LinkButton.astro",
  "src/components/Media.astro",
  "src/components/PublicationList.astro",
  "src/components/TimelineSection.astro",
];

test("personal-site components and routes exist", async () => {
  const paths = [
    ...componentPaths,
    "src/layouts/BaseLayout.astro",
    "src/pages/index.astro",
    "src/pages/publications/[slug].astro",
    "src/pages/jekyll/update/[...legacy].astro",
    "src/styles/global.css",
  ];
  await Promise.all(paths.map((path) => access(join(root, path))));
});

test("homepage implements the compact academic profile layout", async () => {
  const homepage = await read("src/pages/index.astro");
  const header = await read("src/components/Header.astro");
  const publications = await read("src/components/PublicationList.astro");
  assert.match(homepage, /class="profile-grid"/);
  assert.match(homepage, /class="profile-photo"/);
  assert.match(homepage, /border-radius:\s*50%/);
  assert.match(header, /position:\s*sticky/);
  assert.match(publications, /grid-template-columns:\s*2\.75rem minmax\(0, 1fr\) auto/);
});

test("layout exposes canonical, social metadata, JSON-LD and landmarks", async () => {
  const layout = await read("src/layouts/BaseLayout.astro");
  for (const required of [
    'rel="canonical"',
    'property="og:title"',
    'property="og:description"',
    'property="og:url"',
    'type="application/ld+json"',
    'class="skip-link"',
    '<main id="main-content"',
  ]) assert.match(layout, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(await read("src/components/Header.astro"), /<header[\s\S]*<nav[\s\S]*aria-label=/);
  assert.match(await read("src/components/Footer.astro"), /<footer/);
});

test("publication details and legacy routes remain statically generated", async () => {
  const publication = await read("src/pages/publications/[slug].astro");
  const legacy = await read("src/pages/jekyll/update/[...legacy].astro");
  assert.match(publication, /getStaticPaths/);
  assert.match(publication, /ScholarlyArticle/);
  assert.match(publication, /canonicalPath=/);
  assert.match(legacy, /getStaticPaths/);
  assert.match(legacy, /canonicalPath=/);
});

test("responsive and accessibility safeguards remain present", async () => {
  const global = await read("src/styles/global.css");
  const sources = await Promise.all([
    global,
    ...componentPaths.map(read),
    read("src/pages/index.astro"),
  ]);
  const source = sources.join("\n");
  assert.match(source, /max-width:\s*56\.249rem/);
  assert.match(source, /max-width:\s*35rem/);
  assert.match(source, /minmax\(0,/);
  assert.match(global, /overflow-x:\s*clip/);
  assert.match(global, /:focus-visible/);
  assert.match(global, /prefers-reduced-motion:\s*reduce/);
  assert.match(await read("src/components/Media.astro"), /<video[\s\S]*controls/);
});

test("rendered pages contain required metadata and local-root media", async (t) => {
  const distIndex = join(root, "dist/index.html");
  try { await access(distIndex); } catch { return t.skip("run after build for rendered-page assertions"); }
  for (const page of [
    "dist/index.html",
    "dist/publications/learning-inner-group-relations-on-point-clouds/index.html",
  ]) {
    const html = await read(page);
    assert.match(html, /<main\b/);
    assert.match(html, /<link rel="canonical"/);
    assert.match(html, /<meta property="og:title"/);
    assert.match(html, /<script type="application\/ld\+json"/);
    assert.doesNotMatch(html, /src="(?:\.\.\/|[^/h])/);
  }
});
