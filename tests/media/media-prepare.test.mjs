import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import YAML from "yaml";
import { prepareMedia } from "../../scripts/media-prepare.mjs";

async function makeProject(manifest) {
  const projectRoot = await mkdtemp(path.join(os.tmpdir(), "owned-media-test-"));
  await mkdir(path.join(projectRoot, "inputs"), { recursive: true });
  await mkdir(path.join(projectRoot, "src", "config"), { recursive: true });
  await writeFile(path.join(projectRoot, "inputs", "sample.png"), await sharp({
    create: { width: 4, height: 3, channels: 4, background: { r: 32, g: 96, b: 160, alpha: 1 } },
  }).png().toBuffer());
  await writeFile(path.join(projectRoot, "inputs", "document.pdf"), Buffer.from("%PDF-1.4\nowned fixture\n%%EOF\n"));
  await writeFile(path.join(projectRoot, "inputs", "unsupported.gif"), Buffer.from("GIF89a"));
  await writeFile(path.join(projectRoot, "src", "config", "media.yaml"), YAML.stringify(manifest));
  return projectRoot;
}

const validManifest = {
  version: 1,
  images: [{ id: "sample", source: "inputs/sample.png", alt: "Blue sample rectangle", maxWidth: 20 }],
  videos: [],
  documents: [{ id: "sample-document", source: "inputs/document.pdf", output: "sample-document.pdf" }],
};

test("image variants, dimensions, copied documents, idempotence, and check mode are deterministic", async () => {
  const projectRoot = await makeProject(validManifest);
  const sourceBefore = await readFile(path.join(projectRoot, "inputs", "sample.png"));
  const first = await prepareMedia({ projectRoot });
  assert.equal(first.written.length, 5);
  const outputRoot = path.join(projectRoot, "public", "media");
  const outputs = ["images/sample.avif", "images/sample.webp", "images/sample.png"];
  for (const relative of outputs) {
    const metadata = await sharp(path.join(outputRoot, relative)).metadata();
    assert.equal(metadata.width, 4);
    assert.equal(metadata.height, 3);
    const expectedFormat = relative.endsWith(".avif") ? "heif" : path.extname(relative).slice(1);
    assert.equal(metadata.format, expectedFormat);
  }
  assert.deepEqual(await readFile(path.join(outputRoot, "documents", "sample-document.pdf")), await readFile(path.join(projectRoot, "inputs", "document.pdf")));
  const mtimes = Object.fromEntries(await Promise.all([...outputs, "documents/sample-document.pdf", "manifest.json"].map(async (relative) => [relative, (await stat(path.join(outputRoot, relative))).mtimeMs])));
  const second = await prepareMedia({ projectRoot });
  assert.equal(second.written.length, 0);
  assert.equal(second.unchanged.length, 5);
  for (const [relative, mtime] of Object.entries(mtimes)) assert.equal((await stat(path.join(outputRoot, relative))).mtimeMs, mtime);
  const checked = await prepareMedia({ projectRoot, check: true });
  assert.equal(checked.written.length, 0);
  assert.equal(checked.unchanged.length, 5);
  assert.deepEqual(await readFile(path.join(projectRoot, "inputs", "sample.png")), sourceBefore, "source image must never be overwritten");
  assert.equal((await readFile(path.join(outputRoot, "manifest.json"), "utf8")).includes('"type": "video"'), false, "poster generation is not applicable when the owned inventory has no videos");
});

test("check mode reports stale derivatives without rewriting them", async () => {
  const projectRoot = await makeProject(validManifest);
  await prepareMedia({ projectRoot });
  const stale = path.join(projectRoot, "public", "media", "images", "sample.webp");
  await writeFile(stale, "stale");
  await assert.rejects(prepareMedia({ projectRoot, check: true }), /missing or stale outputs: images\/sample\.webp/);
  assert.equal(await readFile(stale, "utf8"), "stale");
  const repaired = await prepareMedia({ projectRoot });
  assert.deepEqual(repaired.written, ["images/sample.webp"]);
});

for (const [label, source] of [
  ["traversal", "../secret.png"],
  ["encoded traversal", "inputs/%2e%2e/secret.png"],
  ["backslash", "inputs\\sample.png"],
  ["absolute", "/etc/passwd"],
  ["empty segment", "inputs//sample.png"],
]) {
  test(`unsafe ${label} source paths are rejected`, async () => {
    const manifest = structuredClone(validManifest);
    manifest.images[0].source = source;
    await assert.rejects(prepareMedia({ projectRoot: await makeProject(manifest) }), /path|encoded|absolute|unsafe|normalized/);
  });
}

test("missing sources, unsupported formats, empty alt, and unsafe outputs are rejected", async (context) => {
  await context.test("missing", async () => {
    const manifest = structuredClone(validManifest);
    manifest.images[0].source = "inputs/missing.png";
    await assert.rejects(prepareMedia({ projectRoot: await makeProject(manifest) }), /does not exist/);
  });
  await context.test("unsupported", async () => {
    const manifest = structuredClone(validManifest);
    manifest.images[0].source = "inputs/unsupported.gif";
    await assert.rejects(prepareMedia({ projectRoot: await makeProject(manifest) }), /unsupported format/);
  });
  await context.test("empty alt", async () => {
    const manifest = structuredClone(validManifest);
    manifest.images[0].alt = "   ";
    await assert.rejects(prepareMedia({ projectRoot: await makeProject(manifest) }), /must not be empty/);
  });
  await context.test("unsafe document output", async () => {
    const manifest = structuredClone(validManifest);
    manifest.documents[0].output = "../outside.pdf";
    await assert.rejects(prepareMedia({ projectRoot: await makeProject(manifest) }), /unsafe path segment/);
  });
});

test("symlinked inputs that resolve outside the project are rejected", async () => {
  const projectRoot = await makeProject(validManifest);
  const outside = path.join(os.tmpdir(), `outside-owned-media-${process.pid}.png`);
  await writeFile(outside, await sharp({ create: { width: 1, height: 1, channels: 3, background: "red" } }).png().toBuffer());
  await symlink(outside, path.join(projectRoot, "inputs", "linked.png"));
  const manifest = structuredClone(validManifest);
  manifest.images[0].source = "inputs/linked.png";
  await writeFile(path.join(projectRoot, "src", "config", "media.yaml"), YAML.stringify(manifest));
  await assert.rejects(prepareMedia({ projectRoot }), /regular non-symlink/);
});
