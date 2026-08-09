import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import YAML from "yaml";
import { contentValidationExitCode, validateContent } from "../../scripts/content-validate.mjs";

const project = {
  slug: "fictional-project",
  title: "Fictional Project",
  order: 1,
  featured: true,
  date: "2026-02-18",
  links: [{ label: "Example", url: "https://example.com/project" }],
  media: [{ type: "image", src: "/media/test.svg", alt: "Synthetic test diagram" }],
  summary: "A clearly fictional fixture.",
  authors: [{ name: "Dr. Rowan Vale", self: true, url: "https://example.com/people/rowan" }],
};

async function fixture(entries) {
  const root = await mkdtemp(path.join(os.tmpdir(), "content-foundation-test-"));
  const contentDir = path.join(root, "content");
  const publicDir = path.join(root, "public");
  await mkdir(path.join(publicDir, "media"), { recursive: true });
  await writeFile(path.join(publicDir, "media", "test.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n");
  for (const [collection, name, data] of entries) {
    await mkdir(path.join(contentDir, collection), { recursive: true });
    await writeFile(path.join(contentDir, collection, name), YAML.stringify(data));
  }
  return { contentDir, publicDir, validateConfigFiles: false };
}

async function rejects(label, mutate, pattern) {
  const data = structuredClone(project);
  mutate(data);
  const result = await validateContent(await fixture([["projects", `${label}.yaml`, data]]));
  assert.equal(result.ok, false);
  assert.equal(contentValidationExitCode(result), 1);
  assert.match(result.errors.join("\n"), pattern);
}

test("valid synthetic fixture passes", async () => {
  const result = await validateContent(await fixture([["projects", "valid.yaml", project]]));
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(contentValidationExitCode(result), 0);
  assert.equal(result.records.length, 1);
});

test("all optional collections may be absent", async () => {
  const result = await validateContent(await fixture([]));
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.deepEqual(result.records, []);
});

test("duplicate slugs are rejected across collection entries", async () => {
  const award = {
    slug: project.slug, title: "Synthetic Award", order: 2, featured: false,
    date: "2025-01-01", links: [], media: [], issuer: "Example Guild",
  };
  const result = await validateContent(await fixture([
    ["projects", "first.yaml", project], ["awards", "second.yaml", award],
  ]));
  assert.equal(result.ok, false);
  assert.equal(contentValidationExitCode(result), 1);
  assert.match(result.errors.join("\n"), /duplicate slug/);
});

test("malformed and impossible dates are rejected", async () => {
  await rejects("malformed-date", (data) => { data.date = "18-02-2026"; }, /real YYYY-MM-DD date/);
  await rejects("impossible-date", (data) => { data.date = "2026-02-30"; }, /real YYYY-MM-DD date/);
});

test("invalid and non-http URLs are rejected", async () => {
  await rejects("invalid-url", (data) => { data.links[0].url = "not a url"; }, /Invalid url/);
  await rejects("unsafe-protocol", (data) => { data.links[0].url = "javascript:alert(1)"; }, /http or https/);
});

test("escaping, encoded, filesystem-absolute, and backslash paths are rejected", async () => {
  await rejects("escaping-path", (data) => { data.media[0].src = "/media/../secret.svg"; }, /safe site-root-relative path/);
  await rejects("encoded-path", (data) => { data.media[0].src = "/media/%2e%2e/secret.svg"; }, /safe site-root-relative path/);
  await rejects("absolute-path", (data) => { data.media[0].src = "/etc/passwd"; }, /below \/assets or \/media/);
  await rejects("backslash-path", (data) => { data.media[0].src = "/media\\secret.svg"; }, /safe site-root-relative path/);
});

test("missing local media is rejected", async () => {
  await rejects("missing-media", (data) => { data.media[0].src = "/media/missing.svg"; }, /referenced local media is missing/);
});

test("empty alt and missing required values are rejected", async () => {
  await rejects("empty-alt", (data) => { data.media[0].alt = "   "; }, /String must contain at least 1 character/);
  await rejects("missing-required", (data) => { delete data.title; }, /Required/);
});

test("unknown fields are rejected at entry and nested schema levels", async () => {
  await rejects("entry-unknown", (data) => { data.unknown = true; }, /Unrecognized key/);
  await rejects("author-unknown", (data) => { data.authors[0].role = "invented"; }, /Unrecognized key/);
  await rejects("media-unknown", (data) => { data.media[0].credit = "invented"; }, /Unrecognized key/);
  await rejects("link-unknown", (data) => { data.links[0].kind = "invented"; }, /Unrecognized key/);
});
