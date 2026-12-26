// Runs after `next build`: lists the exported files and writes out/sw.js from scripts/sw.template.js.
// The cache version is a hash of every precached file plus the worker source, so any content
// change produces a different sw.js, which is what makes browsers detect an update.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const outDir = fileURLToPath(new URL(`../${process.env.OUT_DIR ?? "out"}/`, import.meta.url));
const base = process.env.BASE_PATH ?? "";
const templateFile = fileURLToPath(new URL("./sw.template.js", import.meta.url));

/**
 * Not needed offline: the worker itself, the link preview picture, the detailed pages, source maps, dotfiles, error pages, and RSC payloads
 * (.txt), which are only requested by client-side navigation between routes; this app has one route.
 */
function isExcluded(file) {
  return (
    file === "sw.js" ||
    file === "og.png" ||
    file.startsWith("art/") || // cached one by one when opened
   
    /\.(map|txt)$/.test(file) ||
    /(^|\/)\./.test(file) ||
    /^(404|_not-found)(\.html$|\/)/.test(file)
  );
}

const entries = await readdir(outDir, { recursive: true, withFileTypes: true }).catch(() => {
  console.error("out/ not found. Run `next build` first.");
  process.exit(1);
});
const files = entries
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(outDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
  .filter((file) => !isExcluded(file))
  .sort();

if (!files.includes("index.html")) {
  console.error("out/index.html is missing; refusing to write a service worker.");
  process.exit(1);
}

const template = await readFile(templateFile, "utf8");
const hash = createHash("sha256").update(template).update(base);
let bytes = 0;
for (const file of files) {
  const content = await readFile(path.join(outDir, file));
  bytes += content.length;
  hash.update(`\0${file}\0`).update(content);
}
const version = hash.digest("hex").slice(0, 16);

// "/" rather than "/index.html": many hosts redirect the latter.
const urls = files.map((file) =>
  file === "index.html" ? `${base}/` : `${base}/${file.split("/").map(encodeURIComponent).join("/")}`,
);

const output = template
  .replace('"__VERSION__"', () => JSON.stringify(version))
  .replace('"__BASE__"', () => JSON.stringify(base))
  .replace('["__PRECACHE__"]', () => JSON.stringify(urls, null, 2));
if (/"__(VERSION|BASE|PRECACHE)__"/.test(output)) throw new Error("sw.template.js placeholders were not replaced");

await writeFile(path.join(outDir, "sw.js"), output);
console.log(`Service worker ${version}: ${urls.length} files, ${(bytes / 1024).toFixed(0)} KiB precached`);
