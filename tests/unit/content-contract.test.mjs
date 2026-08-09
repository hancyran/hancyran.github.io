import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import YAML from "yaml";
import { authorSchema, mediaSchema } from "../../src/config/content-schema.ts";
import { populatedSections } from "../../src/config/optional-sections.ts";

const root = path.resolve(import.meta.dirname, "../..");

test("author and media contracts accept exactly the documented shapes", () => {
  assert.equal(authorSchema.safeParse({ name: "Dr. Rowan Vale", self: true, url: "https://example.com" }).success, true);
  assert.equal(authorSchema.safeParse({ name: "Dr. Rowan Vale", self: true, extra: "no" }).success, false);
  assert.equal(mediaSchema.safeParse({ type: "image", src: "/media/test.png", alt: "Synthetic art" }).success, true);
  assert.equal(mediaSchema.safeParse({ type: "image", src: "/media/test.png", alt: "Synthetic art", poster: "/media/poster.png" }).success, false);
});

test("empty optional collections cannot produce empty rendered sections", () => {
  assert.deepEqual(populatedSections({ projects: [], awards: [] }), []);
  assert.deepEqual(populatedSections({ projects: [{ slug: "fictional" }], awards: [] }), [
    ["projects", [{ slug: "fictional" }]],
  ]);
});

test("the migrated visible content no longer uses the synthetic example-pack domain", async () => {
  const roots = [path.join(root, "src", "content"), path.join(root, "src", "config")];
  const urls = [];
  async function scan(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    await Promise.all(entries.map(async (entry) => {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) return scan(file);
      const source = await readFile(file, "utf8");
      urls.push(...source.matchAll(/https?:\/\/[^\s'\"]+/g));
    }));
  }
  await Promise.all(roots.map(scan));
  assert.ok(urls.length > 0);
  for (const match of urls) assert.notEqual(new URL(match[0]).hostname, "example.com");
});

test("site and theme YAML remain data-only configuration", async () => {
  for (const filename of ["site.yaml", "theme.yaml"]) {
    const parsed = YAML.parse(await readFile(path.join(root, "src", "config", filename), "utf8"));
    assert.equal(typeof parsed, "object");
    assert.equal(parsed === null, false);
  }
});
