import { createReadStream } from "node:fs";
import { access, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const root = path.resolve(process.cwd(), "dist");
const port = Number(process.env.PORT || 4173);
const types = { ".avif": "image/avif", ".css": "text/css", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".pdf": "application/pdf", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp" };
createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    let decoded = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (decoded.split("/").includes("..") || decoded.includes("\0")) throw new Error("unsafe");
    let candidate = path.resolve(root, decoded || "index.html");
    if (!candidate.startsWith(`${root}${path.sep}`) && candidate !== path.join(root, "index.html")) throw new Error("unsafe");
    try { if ((await stat(candidate)).isDirectory()) candidate = path.join(candidate, "index.html"); } catch { /* resolve below */ }
    try { await access(candidate); } catch { candidate = path.join(root, decoded, "index.html"); }
    await access(candidate);
    response.writeHead(200, { "content-type": types[path.extname(candidate)] || "application/octet-stream", "cache-control": "no-store" });
    createReadStream(candidate).pipe(response);
  } catch {
    response.writeHead(404, { "content-type": "text/plain" }); response.end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`static server ready on ${port}`));
