/**
 * Post-configures the generated Capacitor Android project:
 * - Declares only strictly required permissions (Internet + optional GPS location)
 * - Marks GPS hardware as optional so Wi-Fi-only tablets can install the APK
 * - Wires safe environment-driven Release signing (from GitHub Secrets, never in repo)
 * - Sets versionName / versionCode cleanly from package.json and CI run number
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

const manifestPath = path.join(root, "android", "app", "src", "main", "AndroidManifest.xml");
const buildGradlePath = path.join(root, "android", "app", "build.gradle");

if (!fs.existsSync(manifestPath)) {
  throw new Error('Android project not found. Run "npx cap add android" first.');
}

// 1. Patch AndroidManifest.xml with minimal required permissions
let manifest = fs.readFileSync(manifestPath, "utf8");

const requiredLines = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-feature android:name="android.hardware.location.gps" android:required="false" />',
  '<uses-feature android:name="android.hardware.location.network" android:required="false" />'
];

const missingLines = requiredLines.filter((line) => !manifest.includes(line));
if (missingLines.length > 0) {
  manifest = manifest.replace(
    "</manifest>",
    `    ${missingLines.join("\n    ")}\n</manifest>`
  );
  fs.writeFileSync(manifestPath, manifest, "utf8");
  console.log(`Updated AndroidManifest.xml (+${missingLines.length} entries)`);
}

// 2. Patch android/app/build.gradle for clean versioning & optional release signing via env vars
let gradle = fs.readFileSync(buildGradlePath, "utf8");

const versionCode = Number(process.env.ANDROID_VERSION_CODE || process.env.GITHUB_RUN_NUMBER || 1);
const versionName = process.env.ANDROID_VERSION_NAME || pkg.version || "1.0.0";

gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);

if (!gradle.includes("ANDROID_KEYSTORE_PATH")) {
  const signingBlock = `
    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath != null && file(ksPath).exists()) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {`;

  gradle = gradle.replace(/buildTypes\s*\{/, signingBlock.trimStart());
  gradle = gradle.replace(
    /release\s*\{/,
    `release {\n            if (System.getenv("ANDROID_KEYSTORE_PATH") != null && file(System.getenv("ANDROID_KEYSTORE_PATH")).exists()) {\n                signingConfig signingConfigs.release\n            }`
  );
  fs.writeFileSync(buildGradlePath, gradle, "utf8");
  console.log(`Updated android/app/build.gradle (v${versionName} / code ${versionCode})`);
} else {
  fs.writeFileSync(buildGradlePath, gradle, "utf8");
  console.log(`Updated version in android/app/build.gradle (v${versionName} / code ${versionCode})`);
}
