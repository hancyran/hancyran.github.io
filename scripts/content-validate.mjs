import { lstat, readFile, realpath, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import {
  collectionNames,
  collectionSchemas,
  siteConfigSchema,
  themeConfigSchema,
} from "../src/config/content-schema.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const supportedExtensions = new Set([".md", ".mdx", ".yaml", ".yml", ".json"]);

function parseMarkdown(source, file) {
  if (!source.startsWith("---\n")) throw new Error(`${file}: missing YAML frontmatter`);
  const closing = source.indexOf("\n---", 4);
  if (closing < 0) throw new Error(`${file}: unterminated YAML frontmatter`);
  const data = YAML.parse(source.slice(4, closing));
  return { data, body: source.slice(closing + 4).trim() };
}

async function listEntryFiles(directory) {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(entries.map(async (entry) => {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) return listEntryFiles(absolute);
      return supportedExtensions.has(path.extname(entry.name).toLowerCase()) ? [absolute] : [];
    }));
    return nested.flat().sort();
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

async function readEntry(file) {
  const source = await readFile(file, "utf8");
  const extension = path.extname(file).toLowerCase();
  if (extension === ".md" || extension === ".mdx") return parseMarkdown(source, file);
  if (extension === ".json") return { data: JSON.parse(source), body: "" };
  return { data: YAML.parse(source), body: "" };
}

function formatIssues(file, issues) {
  return issues.map((issue) => `${file}: ${issue.path.join(".") || "entry"}: ${issue.message}`);
}

async function validateMediaReference(publicDir, reference, label) {
  const relative = reference.slice(1);
  const candidate = path.resolve(publicDir, relative);
  const publicPrefix = `${path.resolve(publicDir)}${path.sep}`;
  if (!candidate.startsWith(publicPrefix)) return `${label}: path escapes public directory`;
  try {
    const [candidateReal, publicReal, stats] = await Promise.all([realpath(candidate), realpath(publicDir), lstat(candidate)]);
    if (!candidateReal.startsWith(`${publicReal}${path.sep}`) || !stats.isFile()) {
      return `${label}: referenced media is not a regular file inside public`;
    }
  } catch {
    return `${label}: referenced local media is missing`;
  }
  return null;
}

async function validateConfig(configDir, errors) {
  for (const [filename, schema] of [["site.yaml", siteConfigSchema], ["theme.yaml", themeConfigSchema]]) {
    const file = path.join(configDir, filename);
    try {
      const parsed = schema.safeParse(YAML.parse(await readFile(file, "utf8")));
      if (!parsed.success) errors.push(...formatIssues(file, parsed.error.issues));
    } catch (error) {
      errors.push(`${file}: ${error?.message ?? "could not read configuration"}`);
    }
  }
}

export async function validateContent({
  contentDir = path.join(root, "src", "content"),
  publicDir = path.join(root, "public"),
  configDir = path.join(root, "src", "config"),
  validateConfigFiles = true,
} = {}) {
  const errors = [];
  const records = [];
  const seenSlugs = new Map();

  if (validateConfigFiles) await validateConfig(configDir, errors);

  for (const collection of collectionNames) {
    const files = await listEntryFiles(path.join(contentDir, collection));
    if (collection === "profile" && files.length > 1) {
      errors.push(`${path.join(contentDir, collection)}: profile collection accepts at most one entry`);
    }
    for (const file of files) {
      let entry;
      try {
        entry = await readEntry(file);
      } catch (error) {
        errors.push(`${file}: ${error?.message ?? "could not parse entry"}`);
        continue;
      }
      const result = collectionSchemas[collection].safeParse(entry.data);
      if (!result.success) {
        errors.push(...formatIssues(file, result.error.issues));
        continue;
      }
      if (["profile", "projects", "publications"].includes(collection) && [".md", ".mdx"].includes(path.extname(file)) && !entry.body) {
        errors.push(`${file}: Markdown body must not be empty`);
      }
      const previous = seenSlugs.get(result.data.slug);
      if (previous) errors.push(`${file}: duplicate slug '${result.data.slug}' also used by ${previous}`);
      else seenSlugs.set(result.data.slug, file);

      for (const [index, media] of result.data.media.entries()) {
        for (const key of ["src", "poster"]) {
          const reference = media[key];
          if (!reference) continue;
          const error = await validateMediaReference(publicDir, reference, `${file}: media.${index}.${key}`);
          if (error) errors.push(error);
        }
      }
      records.push({ collection, file, data: result.data, body: entry.body });
    }
  }

  return { ok: errors.length === 0, errors: errors.sort(), records };
}

export function contentValidationExitCode(result) {
  return result.ok ? 0 : 1;
}

function parseArguments(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!value || !["--content", "--public", "--config"].includes(flag)) throw new Error(`invalid argument: ${flag ?? ""}`);
    if (flag === "--content") options.contentDir = path.resolve(value);
    if (flag === "--public") options.publicDir = path.resolve(value);
    if (flag === "--config") options.configDir = path.resolve(value);
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await validateContent(parseArguments(process.argv.slice(2)));
    if (!result.ok) {
      console.error(result.errors.join("\n"));
      process.exitCode = contentValidationExitCode(result);
    } else {
      console.log(`Validated ${result.records.length} content entries across ${collectionNames.length} optional collections.`);
    }
  } catch (error) {
    console.error(error?.message ?? "content validation failed");
    process.exitCode = 1;
  }
}
