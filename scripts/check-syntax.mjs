/**
 * Automated local validation script:
 * - Syntax checks every .js / .mjs file via `node --check`
 * - Validates JSON manifests (`package.json`, `capacitor.config.json`, `www/manifest.json`)
 * - Verifies all 8 languages in `www/js/i18n/translations-ui.js` have 100% key parity
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function walkJs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "vendor" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (/\.(m?js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

let errors = 0;

// 1. Validate JSON files
for (const rel of ["package.json", "capacitor.config.json", "www/manifest.json"]) {
  try {
    JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
    console.log(`✓ JSON valid: ${rel}`);
  } catch (err) {
    console.error(`✗ Invalid JSON in ${rel}:`, err.message);
    errors++;
  }
}

// 2. Syntax check all JS/MJS files
const jsFiles = walkJs(root);
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (err) {
    console.error(`✗ Syntax error in ${path.relative(root, file)}:\n${err.stderr?.toString()}`);
    errors++;
  }
}
console.log(`✓ Checked syntax of ${jsFiles.length} JS/MJS files`);

// 3. Verify 8-language translation completeness
const uiMod = await import(pathToFileURL(path.join(root, "www/js/i18n/translations-ui.js")).href);
const { SUPPORTED_LANGS, UI_TRANSLATIONS } = uiMod;
const refKeys = Object.keys(UI_TRANSLATIONS.pt);
for (const lang of SUPPORTED_LANGS) {
  const dict = UI_TRANSLATIONS[lang] || {};
  const missing = refKeys.filter((k) => !(k in dict));
  const extra = Object.keys(dict).filter((k) => !(k in UI_TRANSLATIONS.pt));
  if (missing.length || extra.length) {
    console.error(`✗ Language "${lang}" mismatch: missing=${missing.join(",")} extra=${extra.join(",")}`);
    errors++;
  }
}
console.log(`✓ Verified 8-language parity (${refKeys.length} keys × ${SUPPORTED_LANGS.length} languages)`);

// 4. Verify required local GeoJSON datasets exist
for (const rel of ["www/data/placas.geojson", "www/data/falhas.geojson"]) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    console.error(`✗ Missing dataset: ${rel}`);
    errors++;
  } else {
    const parsed = JSON.parse(fs.readFileSync(full, "utf8"));
    console.log(`✓ GeoJSON valid: ${rel} (${parsed.features?.length ?? 0} features)`);
  }
}

if (errors > 0) {
  process.exit(1);
}
console.log("All checks passed!");
