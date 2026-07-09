import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = path.join(projectRoot, "dist");

const runtimeFiles = [
  "index.html",
  "styles.css",
  "app.js",
  "storage.js",
  "sw.js",
  "manifest.webmanifest",
  "data/event.js",
  "data/generated/conference-data.js",
  "assets/brand/summit-banner.png",
  "assets/icons/favicon.svg",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-128.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png"
];

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

for (const relativePath of runtimeFiles) {
  const destination = path.join(outputRoot, relativePath);
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(path.join(projectRoot, relativePath), destination);
}

await writeFile(path.join(outputRoot, ".nojekyll"), "");
console.log(`Built ${runtimeFiles.length} runtime files in dist/.`);
