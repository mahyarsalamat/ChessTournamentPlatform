// Generates the committed PWA icons under public/icons/ from the same simple
// SVG logo as src/app/icon.svg (green tile + white Lucide chess knight).
// Run manually with: node scripts/generate-icons.mjs
// Requires a local Chrome or Edge installation (same as generate-seed-assets);
// it is not part of the app build.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "icons");

const chromeCandidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

const chrome = chromeCandidates.find((candidate) => existsSync(candidate));
if (!chrome) {
  console.error("Chrome or Edge was not found. Set CHROME_PATH and run again.");
  process.exit(1);
}

const PRIMARY = "#0f6b4f";

// Lucide ChessKnight (same paths as src/app/icon.svg), drawn in a 32x32 viewBox.
const knightPaths = `
  <path d="M5 20a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/>
  <path d="M16.5 18c1-2 2.5-5 2.5-9a7 7 0 0 0-7-7H6.635a1 1 0 0 0-.768 1.64L7 5l-2.32 5.802a2 2 0 0 0 .95 2.526l2.87 1.456"/>
  <path d="m15 5 1.425-1.425m.575 4.425 1.53-1.53M9.713 12.185 7 18"/>
`;
const knightGroup = `<g transform="translate(4 4)" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${knightPaths}</g>`;

function iconSvg({ size, rounded, glyphScale }) {
  const tile = rounded
    ? `<rect width="32" height="32" rx="8" fill="${PRIMARY}"/>`
    : `<rect width="32" height="32" fill="${PRIMARY}"/>`;
  const glyph = `<g transform="translate(16 16) scale(${glyphScale}) translate(-16 -16)">${knightGroup}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">${tile}${glyph}</svg>`;
}

function iconHtml(svg) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
* { box-sizing: border-box; }
html, body { margin: 0; width: 100%; height: 100%; background: transparent; overflow: hidden; }
svg { display: block; }
</style>
</head>
<body>${svg}</body>
</html>`;
}

function runChrome(args) {
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", ...args], {
    stdio: "ignore",
    timeout: 60_000,
  });
}

const tempDir = mkdtempSync(path.join(os.tmpdir(), "tchess-icons-"));
mkdirSync(outDir, { recursive: true });

const targets = [
  // Standard "any" icons: rounded tile on a transparent canvas, matching icon.svg.
  { file: "icon-192.png", size: 192, rounded: true, glyphScale: 1 },
  { file: "icon-512.png", size: 512, rounded: true, glyphScale: 1 },
  // Maskable icon: full-bleed square with the glyph inside the safe zone.
  { file: "icon-maskable-512.png", size: 512, rounded: false, glyphScale: 0.72 },
  // iOS applies its own mask; supply an opaque full-bleed square.
  { file: "apple-touch-icon.png", size: 180, rounded: false, glyphScale: 0.8 },
];

for (const target of targets) {
  const htmlPath = path.join(tempDir, `${target.file}.html`);
  writeFileSync(htmlPath, iconHtml(iconSvg(target)), "utf8");
  const outPath = path.join(outDir, target.file);
  runChrome([
    "--hide-scrollbars",
    "--default-background-color=00000000",
    `--window-size=${target.size},${target.size}`,
    "--force-device-scale-factor=1",
    `--screenshot=${outPath}`,
    pathToFileURL(htmlPath).href,
  ]);
  console.log(`${target.file}: ${statSync(outPath).size} bytes`);
}

rmSync(tempDir, { recursive: true, force: true });
