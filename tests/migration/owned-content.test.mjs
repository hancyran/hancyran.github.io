import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import YAML from "yaml";

const root = path.resolve(import.meta.dirname, "../..");
const inventory = YAML.parse(await readFile(path.join(root, "docs", "migration", "source-inventory.yaml"), "utf8"));

function parseMarkdown(source) {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(source);
  assert.ok(match, "Markdown source must have YAML frontmatter");
  return { data: YAML.parse(match[1]), body: match[2].trim() };
}

async function readRecord(relative) {
  const source = await readFile(path.join(root, relative), "utf8");
  return /\.(?:md|markdown)$/.test(relative) ? parseMarkdown(source) : { data: YAML.parse(source), body: "" };
}

function authorNames(source) {
  return source.replaceAll("<b>", "").replaceAll("</b>", "").split(",").map((name) => name.trim());
}

function sourceLinks(data) {
  const labels = { website: "Website", video: "Video", pdf: "PDF", supp: "Supplement", arxiv: "ArXiv", openreview: "OpenReview", code: "Code" };
  return Object.fromEntries(Object.entries(labels).filter(([key]) => data[key]).map(([key, label]) => [label, data[key]]));
}

test("inventory maps every declared owned source to an existing destination or prepared input", async () => {
  assert.equal(inventory.version, 1);
  for (const item of inventory.sources) {
    await access(path.join(root, item.source));
    for (const destination of item.destinations ?? [item.destination]) await access(path.join(root, destination));
  }
  for (const item of [...inventory.documents, ...inventory.media]) await access(path.join(root, item.source));
  assert.deepEqual(inventory.expectedCounts, {
    profile: 1, publications: 5, education: 2, experience: 4, awards: 4,
    services: 2, talks: 1, qualifications: 2, projects: 0, teaching: 0,
  });
});

test("all five publication titles, authors, bodies, abstracts, venues, and links are preserved exactly", async () => {
  const publications = inventory.sources.filter((entry) => entry.source.startsWith("_posts/publication/"));
  assert.equal(publications.length, 5);
  for (const mapping of publications) {
    const source = await readRecord(mapping.source);
    const destination = await readRecord(mapping.destination);
    assert.equal(destination.data.title, source.data.title);
    assert.equal(destination.data.venue, source.data.publish);
    assert.equal(destination.data.abstract, source.data.comment);
    assert.deepEqual(destination.data.authors.map((author) => author.name), authorNames(source.data.author));
    assert.equal(destination.data.authors.filter((author) => author.self).length, 1);
    assert.equal(destination.data.authors.find((author) => author.self).name, "Haoxi Ran");
    assert.deepEqual(Object.fromEntries(destination.data.links.map((link) => [link.label, link.url])), sourceLinks(source.data));
    assert.equal(destination.body, source.body);
    assert.ok(destination.body.length > 0);
  }
});

for (const [collection, sourcePrefix, retainedFields] of [
  ["education", "_posts/education/", ["aff", "location", "degree", "major", "time"]],
  ["experience", "_posts/experience/", ["aff", "aff_url", "position", "time", "advisor", "advisor2", "advisor_url", "topic"]],
  ["awards", "_posts/awards/", ["aff", "pool", "name", "time"]],
  ["qualifications", "_posts/test/", ["name", "total", "comment"]],
]) {
  test(`${collection} source values are retained without external completion`, async () => {
    const mappings = inventory.sources.filter((entry) => entry.source.startsWith(sourcePrefix));
    assert.equal(mappings.length, inventory.expectedCounts[collection]);
    for (const mapping of mappings) {
      const source = (await readRecord(mapping.source)).data;
      const destination = (await readRecord(mapping.destination)).data;
      const retained = JSON.stringify(destination);
      for (const field of retainedFields) {
        if (source[field] !== undefined) assert.ok(retained.includes(String(source[field])), `${mapping.source} lost ${field}`);
      }
    }
  });
}

test("profile, services, invited talk, examinations, CV link, and custom domain are retained", async () => {
  const profile = await readRecord("src/content/profile/haoxi-ran.md");
  const site = YAML.parse(await readFile(path.join(root, "src", "config", "site.yaml"), "utf8"));
  assert.equal(profile.data.name, "Haoxi Ran");
  assert.equal(profile.data.tagline, "M.S. Robotics @ Carnegie Mellon University");
  assert.equal(site.email, "ranhaoxi@gmail.com");
  assert.equal(site.canonicalUrl, "https://haoxiran.com");
  assert.ok(profile.data.links.some((link) => link.url === "https://haoxiran.com/media/documents/curriculum-vitae.pdf"));
  const contentText = await Promise.all([
    "src/content/services/conference-reviewer.yaml", "src/content/services/journal-reviewer.yaml",
    "src/content/talks/university-of-liverpool.yaml", "src/content/qualifications/gre.yaml",
    "src/content/qualifications/toefl.yaml",
  ].map((relative) => readFile(path.join(root, relative), "utf8")));
  const combined = contentText.join("\n");
  for (const expected of ["CVPR, ICCV, ECCV, NeurIPS, 3DV", "TPAMI, TIP, RA-L, PR, IJCV", "University of Liverpool", "334 / 340", "111 / 120"]) assert.ok(combined.includes(expected));
  assert.equal((await readFile(path.join(root, "CNAME"), "utf8")).trim(), (await readFile(path.join(root, "public", "CNAME"), "utf8")).trim());
  assert.equal((await readFile(path.join(root, "public", "CNAME"), "utf8")).trim(), "haoxiran.com");
});

test("legacy route map is a unique one-to-one mapping for every Jekyll publication source", async () => {
  const routes = YAML.parse(await readFile(path.join(root, "src", "config", "legacy-publication-routes.yaml"), "utf8"));
  const publications = inventory.sources.filter((entry) => entry.source.startsWith("_posts/publication/"));
  assert.equal(routes.length, 5);
  assert.equal(new Set(routes.map((route) => route.source)).size, 5);
  assert.equal(new Set(routes.map((route) => route.destination)).size, 5);
  assert.deepEqual(routes, publications.map(({ legacy, canonical }) => ({ source: legacy, destination: canonical })));
  await access(path.join(root, "src", "pages", "jekyll", "update", "[...legacy].astro"));
});

test("owned visible content contains no synthetic M02 fixture values and references only prepared media", async () => {
  const contentRoot = path.join(root, "src", "content");
  const sources = [];
  async function scan(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) await scan(file);
      else sources.push(await readFile(file, "utf8"));
    }
  }
  await scan(contentRoot);
  const visible = sources.join("\n");
  assert.doesNotMatch(visible, /Dr\. Rowan Vale|quiet-matrices|lattice-garden|example\.com|Fictional researcher|Synthetic academic profile/i);
  const prepared = JSON.parse(await readFile(path.join(root, "public", "media", "manifest.json"), "utf8"));
  const available = new Set(prepared.entries.flatMap((entry) => entry.outputs));
  for (const match of visible.matchAll(/src:\s*(\/media\/[^\s]+)/g)) assert.ok(available.has(match[1]), `unprepared media reference ${match[1]}`);
});
