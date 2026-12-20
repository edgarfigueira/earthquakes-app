/**
 * Copies Leaflet, Leaflet.heat, and @tmcw/togeojson from node_modules into
 * www/vendor/ so the PWA and Android APK boot 100% locally without CDN calls.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const vendorDir = path.join(root, "www", "vendor");
const leafletImgDir = path.join(vendorDir, "images");

fs.mkdirSync(leafletImgDir, { recursive: true });

const copies = [
  ["node_modules/leaflet/dist/leaflet.js", "www/vendor/leaflet.js"],
  ["node_modules/leaflet/dist/leaflet.css", "www/vendor/leaflet.css"],
  ["node_modules/leaflet.heat/dist/leaflet-heat.js", "www/vendor/leaflet-heat.js"],
  ["node_modules/@tmcw/togeojson/dist/togeojson.umd.js", "www/vendor/togeojson.umd.js"]
];

for (const [srcRel, dstRel] of copies) {
  const src = path.join(root, srcRel);
  const dst = path.join(root, dstRel);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing dependency file: ${srcRel}. Run "npm install" first.`);
  }
  fs.copyFileSync(src, dst);
  console.log(`Copied ${srcRel} -> ${dstRel}`);
}

// Copy Leaflet default marker PNG assets referenced by leaflet.css
const srcImagesDir = path.join(root, "node_modules/leaflet/dist/images");
if (fs.existsSync(srcImagesDir)) {
  for (const file of fs.readdirSync(srcImagesDir)) {
    fs.copyFileSync(path.join(srcImagesDir, file), path.join(leafletImgDir, file));
  }
}

console.log("Web vendor bundle ready in www/vendor/");
