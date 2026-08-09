import { spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import {
  access,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import YAML from "yaml";

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".ico"]);
const videoExtensions = new Set([".mp4", ".mov", ".m4v", ".webm"]);
const documentExtensions = new Set([".pdf"]);
const identifierPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class MediaPreparationError extends Error {}

function fail(message) {
  throw new MediaPreparationError(message);
}

function assertExactKeys(value, allowed, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${label} must be an object`);
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length) fail(`${label} contains unsupported fields: ${unknown.join(", ")}`);
}

export function validateRelativePath(value, label = "path") {
  if (typeof value !== "string" || !value.trim()) fail(`${label} must be a non-empty relative path`);
  if (value !== value.trim() || value.includes("\\") || path.isAbsolute(value) || /^[A-Za-z]:/.test(value)) {
    fail(`${label} must be a normalized repository-relative path`);
  }
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    fail(`${label} contains invalid percent encoding`);
  }
  if (decoded !== value || decoded.includes("\\") || path.isAbsolute(decoded) || /[\0-\x1f\x7f]/.test(decoded)) {
    fail(`${label} must not be encoded, absolute, or contain control/backslash characters`);
  }
  const segments = decoded.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    fail(`${label} contains an unsafe path segment`);
  }
  return decoded;
}

function assertIdentifier(value, label) {
  if (typeof value !== "string" || !identifierPattern.test(value)) fail(`${label} must be a lowercase kebab-case identifier`);
  return value;
}

function assertAlt(value, label) {
  if (typeof value !== "string" || !value.trim()) fail(`${label} must not be empty`);
  return value.trim();
}

function inside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== "" && !relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative);
}

async function resolveRegularSource(projectRoot, source, label, extensions) {
  const relative = validateRelativePath(source, label);
  const candidate = path.resolve(projectRoot, relative);
  if (!inside(projectRoot, candidate)) fail(`${label} resolves outside the project root`);
  const extension = path.extname(candidate).toLowerCase();
  if (!extensions.has(extension)) fail(`${label} uses unsupported format '${extension || "none"}'`);
  let stats;
  try {
    stats = await lstat(candidate);
  } catch (error) {
    if (error?.code === "ENOENT") fail(`${label} does not exist`);
    throw error;
  }
  if (!stats.isFile() || stats.isSymbolicLink()) fail(`${label} must be a regular non-symlink file`);
  const [rootReal, candidateReal] = await Promise.all([realpath(projectRoot), realpath(candidate)]);
  if (!inside(rootReal, candidateReal)) fail(`${label} resolves outside the project root`);
  return { absolute: candidateReal, relative, extension };
}

function normalizeManifest(raw) {
  assertExactKeys(raw, ["version", "images", "videos", "documents"], "manifest");
  if (raw.version !== 1) fail("manifest.version must equal 1");
  for (const key of ["images", "videos", "documents"]) {
    if (!Array.isArray(raw[key])) fail(`manifest.${key} must be an array`);
  }
  const ids = new Set();
  const images = raw.images.map((entry, index) => {
    const label = `manifest.images[${index}]`;
    assertExactKeys(entry, ["id", "source", "alt", "maxWidth"], label);
    const id = assertIdentifier(entry.id, `${label}.id`);
    if (ids.has(id)) fail(`duplicate media id '${id}'`);
    ids.add(id);
    const maxWidth = entry.maxWidth ?? 1600;
    if (!Number.isInteger(maxWidth) || maxWidth < 1 || maxWidth > 8192) fail(`${label}.maxWidth must be an integer from 1 to 8192`);
    return { id, source: entry.source, alt: assertAlt(entry.alt, `${label}.alt`), maxWidth };
  });
  const videos = raw.videos.map((entry, index) => {
    const label = `manifest.videos[${index}]`;
    assertExactKeys(entry, ["id", "source", "alt", "posterTime"], label);
    const id = assertIdentifier(entry.id, `${label}.id`);
    if (ids.has(id)) fail(`duplicate media id '${id}'`);
    ids.add(id);
    const posterTime = entry.posterTime ?? 0;
    if (typeof posterTime !== "number" || posterTime < 0 || !Number.isFinite(posterTime)) fail(`${label}.posterTime must be a finite non-negative number`);
    return { id, source: entry.source, alt: assertAlt(entry.alt, `${label}.alt`), posterTime };
  });
  const documents = raw.documents.map((entry, index) => {
    const label = `manifest.documents[${index}]`;
    assertExactKeys(entry, ["id", "source", "output"], label);
    const id = assertIdentifier(entry.id, `${label}.id`);
    if (ids.has(id)) fail(`duplicate media id '${id}'`);
    ids.add(id);
    const output = validateRelativePath(entry.output, `${label}.output`);
    if (path.extname(output).toLowerCase() !== ".pdf") fail(`${label}.output must be a PDF path`);
    return { id, source: entry.source, output };
  });
  return { version: 1, images, videos, documents };
}

async function readManifest(manifestPath) {
  let source;
  try {
    source = await readFile(manifestPath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") fail(`media manifest is missing: ${manifestPath}`);
    throw error;
  }
  let parsed;
  try {
    parsed = YAML.parse(source);
  } catch (error) {
    fail(`media manifest is invalid YAML: ${error.message}`);
  }
  return normalizeManifest(parsed);
}

async function run(command, args) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve() : reject(new MediaPreparationError(`${command} exited ${code}: ${stderr.trim()}`)));
  });
}

async function findFfmpeg() {
  const candidates = [process.env.FFMPEG_PATH, "ffmpeg"].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await run(candidate, ["-version"]);
      return candidate;
    } catch (error) {
      if (error?.code !== "ENOENT" && !(error instanceof MediaPreparationError)) throw error;
    }
  }
  fail("video inputs require an available ffmpeg executable");
}

async function imageOutputs(input, entry) {
  const base = sharp(input, { failOn: "error" }).rotate().resize({ width: entry.maxWidth, withoutEnlargement: true });
  const [avif, webp, fallback] = await Promise.all([
    base.clone().avif({ quality: 70, effort: 6 }).toBuffer(),
    base.clone().webp({ quality: 82, effort: 6 }).toBuffer(),
    base.clone().png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toBuffer(),
  ]);
  return [
    { relative: `images/${entry.id}.avif`, buffer: avif, format: "avif" },
    { relative: `images/${entry.id}.webp`, buffer: webp, format: "webp" },
    { relative: `images/${entry.id}.png`, buffer: fallback, format: "png" },
  ];
}

async function videoOutputs(source, entry) {
  const ffmpeg = await findFfmpeg();
  const temporary = await mkdtemp(path.join(os.tmpdir(), "media-prepare-video-"));
  const output = path.join(temporary, `${entry.id}.mp4`);
  const poster = path.join(temporary, `${entry.id}-poster.png`);
  try {
    await run(ffmpeg, [
      "-nostdin", "-hide_banner", "-loglevel", "error", "-i", source,
      "-map_metadata", "-1", "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-preset", "medium", "-crf", "22", "-c:a", "aac", "-b:a", "128k",
      "-movflags", "+faststart", "-y", output,
    ]);
    await run(ffmpeg, [
      "-nostdin", "-hide_banner", "-loglevel", "error", "-ss", String(entry.posterTime),
      "-i", source, "-frames:v", "1", "-vf", "scale='min(1600,iw)':-2",
      "-map_metadata", "-1", "-y", poster,
    ]);
    return [
      { relative: `videos/${entry.id}.mp4`, buffer: await readFile(output), format: "h264-mp4" },
      { relative: `videos/${entry.id}-poster.png`, buffer: await readFile(poster), format: "png-poster" },
    ];
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

async function applyOutput(outputRoot, output, check, state) {
  const relative = validateRelativePath(output.relative, "derived output");
  const destination = path.resolve(outputRoot, relative);
  if (!inside(outputRoot, destination)) fail(`derived output escapes media root: ${relative}`);
  let existing;
  try {
    existing = await readFile(destination);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  if (existing?.equals(output.buffer)) {
    state.unchanged.push(relative);
    return;
  }
  if (check) {
    state.mismatches.push(relative);
    return;
  }
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, output.buffer);
  state.written.push(relative);
}

export async function prepareMedia({
  projectRoot = moduleRoot,
  manifestPath = path.join(projectRoot, "src", "config", "media.yaml"),
  outputRoot = path.join(projectRoot, "public", "media"),
  check = false,
} = {}) {
  projectRoot = path.resolve(projectRoot);
  manifestPath = path.resolve(manifestPath);
  outputRoot = path.resolve(outputRoot);
  if (!inside(projectRoot, outputRoot)) fail("media output root must be inside the project root");
  const manifest = await readManifest(manifestPath);
  const state = { written: [], unchanged: [], mismatches: [], entries: [] };

  for (const entry of manifest.images) {
    const source = await resolveRegularSource(projectRoot, entry.source, `image '${entry.id}' source`, imageExtensions);
    const input = await readFile(source.absolute);
    const outputs = await imageOutputs(input, entry);
    for (const output of outputs) await applyOutput(outputRoot, output, check, state);
    const metadata = await sharp(outputs.find((output) => output.format === "png").buffer).metadata();
    state.entries.push({ id: entry.id, type: "image", source: source.relative, alt: entry.alt, width: metadata.width, height: metadata.height, outputs: outputs.map((output) => `/media/${output.relative}`) });
  }

  for (const entry of manifest.videos) {
    const source = await resolveRegularSource(projectRoot, entry.source, `video '${entry.id}' source`, videoExtensions);
    const outputs = await videoOutputs(source.absolute, entry);
    for (const output of outputs) await applyOutput(outputRoot, output, check, state);
    state.entries.push({ id: entry.id, type: "video", source: source.relative, alt: entry.alt, outputs: outputs.map((output) => `/media/${output.relative}`) });
  }

  for (const entry of manifest.documents) {
    const source = await resolveRegularSource(projectRoot, entry.source, `document '${entry.id}' source`, documentExtensions);
    const output = { relative: `documents/${entry.output}`, buffer: await readFile(source.absolute), format: "pdf" };
    await applyOutput(outputRoot, output, check, state);
    state.entries.push({ id: entry.id, type: "document", source: source.relative, outputs: [`/media/${output.relative}`] });
  }

  state.entries.sort((a, b) => a.id.localeCompare(b.id));
  const generatedManifest = Buffer.from(`${JSON.stringify({ version: 1, entries: state.entries }, null, 2)}\n`);
  await applyOutput(outputRoot, { relative: "manifest.json", buffer: generatedManifest, format: "json" }, check, state);
  if (state.mismatches.length) fail(`media check failed; missing or stale outputs: ${state.mismatches.sort().join(", ")}`);
  state.written.sort();
  state.unchanged.sort();
  return state;
}

function parseArguments(argv) {
  if (argv.length === 0) return { check: false };
  if (argv.length === 1 && argv[0] === "--check") return { check: true };
  fail(`unsupported arguments: ${argv.join(" ")}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await access(moduleRoot, fsConstants.R_OK);
    const result = await prepareMedia(parseArguments(process.argv.slice(2)));
    console.log(`Media prepared: ${result.written.length} written, ${result.unchanged.length} unchanged.`);
  } catch (error) {
    console.error(error?.message ?? "media preparation failed");
    process.exitCode = 1;
  }
}
