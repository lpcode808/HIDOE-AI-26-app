import { execSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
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
  "assets/brand/og-card.png",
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
await stampLastUpdated();
console.log(`Built ${runtimeFiles.length} runtime files in dist/.`);

async function stampLastUpdated() {
  let commitDate;
  try {
    commitDate = new Date(execSync("git log -1 --format=%cI", { cwd: projectRoot }).toString().trim());
  } catch {
    commitDate = new Date();
  }

  const formatted = `${new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Pacific/Honolulu"
  }).format(commitDate)} HST`;

  const indexPath = path.join(outputRoot, "index.html");
  const html = await readFile(indexPath, "utf8");
  const stamped = html.replace(/<dd id="lastUpdated">[^<]*<\/dd>/, `<dd id="lastUpdated">${formatted}</dd>`);
  await writeFile(indexPath, stamped);
}
