/**
 * Post-configures the generated Capacitor Android project:
 * - Declares strictly required permissions (Internet, optional GPS, Android 13+ POST_NOTIFICATIONS)
 * - Marks GPS hardware as optional so Wi-Fi-only tablets can install the APK
 * - Installs the native SeismicAlerts Capacitor plugin, WorkManager background worker, and notification icon
 * - Registers SeismicAlertsPlugin in MainActivity before super.onCreate()
 * - Adds androidx.work:work-runtime & R8 keep rules for background alerts
 * - Wires safe environment-driven Release signing (from GitHub Secrets, never in repo)
 * - Sets versionName / versionCode cleanly from package.json and CI run number
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

const androidAppDir = path.join(root, "android", "app");
const manifestPath = path.join(androidAppDir, "src", "main", "AndroidManifest.xml");
const buildGradlePath = path.join(androidAppDir, "build.gradle");
const proguardPath = path.join(androidAppDir, "proguard-rules.pro");
const javaDestDir = path.join(
  androidAppDir,
  "src",
  "main",
  "java",
  "io",
  "github",
  "edgarfigueira",
  "earthquakes"
);
const drawableDestDir = path.join(androidAppDir, "src", "main", "res", "drawable");
const mainActivityPath = path.join(javaDestDir, "MainActivity.java");

if (!fs.existsSync(manifestPath)) {
  throw new Error('Android project not found. Run "npx cap add android" first.');
}

// 1. Patch AndroidManifest.xml with minimal required permissions (including Android 13+ notifications)
let manifest = fs.readFileSync(manifestPath, "utf8");

const requiredLines = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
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

// 2. Copy native Java plugin/worker sources & monochrome notification icon
const nativeJavaSrc = path.join(
  root,
  "android-native",
  "java",
  "io",
  "github",
  "edgarfigueira",
  "earthquakes"
);
if (fs.existsSync(nativeJavaSrc)) {
  fs.mkdirSync(javaDestDir, { recursive: true });
  let copiedJava = 0;
  for (const file of fs.readdirSync(nativeJavaSrc)) {
    if (!file.endsWith(".java")) continue;
    fs.copyFileSync(path.join(nativeJavaSrc, file), path.join(javaDestDir, file));
    copiedJava++;
  }
  console.log(`Installed ${copiedJava} native Android Java sources for SeismicAlerts`);
}

const nativeDrawableSrc = path.join(root, "android-native", "res", "drawable");
if (fs.existsSync(nativeDrawableSrc)) {
  fs.mkdirSync(drawableDestDir, { recursive: true });
  let copiedRes = 0;
  for (const file of fs.readdirSync(nativeDrawableSrc)) {
    fs.copyFileSync(path.join(nativeDrawableSrc, file), path.join(drawableDestDir, file));
    copiedRes++;
  }
  console.log(`Installed ${copiedRes} native Android notification drawable(s)`);
}

// 3. Register SeismicAlertsPlugin inside MainActivity.java before super.onCreate()
if (fs.existsSync(mainActivityPath)) {
  let mainAct = fs.readFileSync(mainActivityPath, "utf8");
  if (!mainAct.includes("SeismicAlertsPlugin.class")) {
    if (mainAct.includes("super.onCreate(savedInstanceState);")) {
      mainAct = mainAct.replace(
        "super.onCreate(savedInstanceState);",
        "registerPlugin(SeismicAlertsPlugin.class);\n        super.onCreate(savedInstanceState);"
      );
    } else {
      // Minimal Capacitor BridgeActivity template without onCreate override
      if (!mainAct.includes("import android.os.Bundle;")) {
        mainAct = mainAct.replace(
          "import com.getcapacitor.BridgeActivity;",
          "import android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;"
        );
      }
      mainAct = mainAct.replace(
        /extends\s+BridgeActivity\s*\{[\s\S]*\}/,
        `extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(SeismicAlertsPlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n}`
      );
    }
    fs.writeFileSync(mainActivityPath, mainAct, "utf8");
    console.log("Registered SeismicAlertsPlugin in MainActivity.java");
  }
} else {
  throw new Error(`MainActivity.java not found at ${mainActivityPath}`);
}

// 4. Patch android/app/build.gradle: WorkManager dependency, clean versioning & optional signing
let gradle = fs.readFileSync(buildGradlePath, "utf8");

if (!gradle.includes("androidx.work:work-runtime")) {
  gradle = gradle.replace(
    /dependencies\s*\{/,
    'dependencies {\n    implementation "androidx.work:work-runtime:2.10.0"'
  );
  console.log("Added androidx.work:work-runtime:2.10.0 to android/app/build.gradle");
}

const versionCode = Number(process.env.ANDROID_VERSION_CODE || process.env.GITHUB_RUN_NUMBER || 1);
const versionName = process.env.ANDROID_VERSION_NAME || pkg.version || "1.1.0";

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

// 5. Append R8/ProGuard keep rules for reflective Capacitor plugin & WorkManager Worker
const keepRules = `
# Atlas Sismico — keep native SeismicAlerts Capacitor plugin & WorkManager worker
-keep class io.github.edgarfigueira.earthquakes.SeismicAlertsPlugin { *; }
-keep class io.github.edgarfigueira.earthquakes.SeismicAlertWorker { *; }
-keep class io.github.edgarfigueira.earthquakes.SeismicAlertEngine { *; }
`;

const existingProguard = fs.existsSync(proguardPath)
  ? fs.readFileSync(proguardPath, "utf8")
  : "";
if (!existingProguard.includes("SeismicAlertWorker")) {
  fs.writeFileSync(proguardPath, existingProguard + keepRules, "utf8");
  console.log("Appended SeismicAlerts keep rules to android/app/proguard-rules.pro");
}

// 6. Enforce Google Play 2026 mandatory Target API 36 (Android 16) in android/variables.gradle
const variablesGradlePath = path.join(root, "android", "variables.gradle");
if (fs.existsSync(variablesGradlePath)) {
  let varsGradle = fs.readFileSync(variablesGradlePath, "utf8");
  const ensureMinSdkValue = (content, key, minVal) =>
    content.replace(new RegExp(`(${key}\\s*=\\s*)(\\d+)`), (_, prefix, cur) => {
      const next = Math.max(Number(cur), minVal);
      return `${prefix}${next}`;
    });
  varsGradle = ensureMinSdkValue(varsGradle, "compileSdkVersion", 36);
  varsGradle = ensureMinSdkValue(varsGradle, "targetSdkVersion", 36);
  fs.writeFileSync(variablesGradlePath, varsGradle, "utf8");
  console.log("Verified compileSdkVersion/targetSdkVersion >= 36 in android/variables.gradle");
}

