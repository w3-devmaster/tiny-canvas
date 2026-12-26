// Dependency-free static server for the production export in out/.
// Usage: [PORT=4173] [HOST=127.0.0.1] [OUT_DIR=out] [BASE_PATH=/sub] node scripts/serve.mjs
// Service workers need HTTPS or localhost, so exposing it with HOST=0.0.0.0 gives other devices
// the app but not offline mode.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(`../${process.env.OUT_DIR ?? "out"}`, import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const basePath = process.env.BASE_PATH ?? "";
const host = process.env.HOST ?? "127.0.0.1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

/** Maps a URL path to a file inside `root`, or undefined. */
async function resolveFile(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(urlPath);
  } catch {
    return undefined;
  }
  if (pathname.includes("\0")) return undefined;
  const base = path.resolve(root, `.${path.posix.resolve("/", pathname)}`);
  if (base !== root && !base.startsWith(root + path.sep)) return undefined;
  for (const file of [base, `${base}.html`, path.join(base, "index.html")]) {
    const info = await stat(file).catch(() => undefined);
    if (info?.isFile()) return { file, size: info.size };
  }
  return undefined;
}

function cacheControl(file) {
  const relative = path.relative(root, file).split(path.sep).join("/");
  if (relative.startsWith("_next/static/")) return "public, max-age=31536000, immutable";
  if (relative.endsWith(".html") || relative === "sw.js") return "no-cache";
  return "public, max-age=3600";
}

const server = createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const urlPath = (req.url ?? "/").split(/[?#]/, 1)[0];
  const found = urlPath.startsWith(`${basePath}/`) ? await resolveFile(urlPath.slice(basePath.length)) : undefined;
  const target = found ?? (await resolveFile("/404.html"));
  const status = found ? 200 : 404;
  if (!target) {
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
  res.writeHead(status, {
    "Content-Type": MIME[path.extname(target.file).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": target.size,
    "Cache-Control": found ? cacheControl(target.file) : "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  createReadStream(target.file)
    .on("error", () => res.destroy())
    .pipe(res);
});

server.on("error", (error) => {
  console.error(error.message);
  process.exit(1);
});

if (!(await stat(path.join(root, "index.html")).catch(() => undefined))) {
  console.error("out/index.html not found. Run `pnpm build` first.");
  process.exit(1);
}
server.listen(port, host, () => console.log(`TinyCanvas: http://${host}:${port}${basePath}/`));
