import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");
const htmlFiles = [];
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(child);
    else if (entry.isFile() && entry.name.endsWith(".html")) htmlFiles.push(child);
  }
}
await walk(dist);
const findings = [];
const site = new URL("https://haoxiran.com/");
async function exists(candidate) {
  try { await access(candidate); return true; } catch { return false; }
}
function localPath(value, pageUrl) {
  if (/^(?:mailto:|tel:|javascript:|data:)/i.test(value) || value.startsWith("#")) return null;
  let url;
  try { url = new URL(value, pageUrl); } catch { return { invalid: true }; }
  if (url.origin !== site.origin) return null;
  return decodeURIComponent(url.pathname);
}
for (const file of htmlFiles.sort()) {
  const relative = path.relative(dist, file).split(path.sep).join("/");
  const pathname = relative === "index.html" ? "/" : `/${relative.replace(/index\.html$/, "")}`;
  const pageUrl = new URL(pathname, site);
  const html = await readFile(file, "utf8");
  const attributes = [...html.matchAll(/\b(?:href|src|poster)=["']([^"']+)["']/gi)].map((match) => match[1]);
  for (const match of html.matchAll(/\bsrcset=["']([^"']+)["']/gi)) {
    for (const candidate of match[1].split(",")) attributes.push(candidate.trim().split(/\s+/)[0]);
  }
  for (const value of attributes) {
    const local = localPath(value, pageUrl);
    if (!local) continue;
    if (local.invalid || local.includes("\0") || local.split("/").includes("..")) {
      findings.push({ location: relative, category_id: "INVALID_INTERNAL_URL" });
      continue;
    }
    const decoded = local.replace(/^\/+/, "");
    const candidates = local.endsWith("/")
      ? [path.join(dist, decoded, "index.html")]
      : [path.join(dist, decoded), path.join(dist, decoded, "index.html"), path.join(dist, `${decoded}.html`)];
    if (!(await Promise.all(candidates.map(exists))).some(Boolean)) findings.push({ location: relative, category_id: "MISSING_INTERNAL_TARGET" });
  }
}
const unique = [...new Map(findings.map((item) => [`${item.location}\0${item.category_id}`, item])).values()];
console.log(JSON.stringify({ status: unique.length ? "FAIL" : "PASS", checked_pages: htmlFiles.length, findings: unique }));
if (unique.length) process.exitCode = 1;
