/**
 * Post-configures the generated Capacitor 8 iOS Xcode project (SPM template):
 * - Installs native Swift SeismicAlertEngine, SeismicAlertsPlugin (CAPBridgedPlugin),
 *   AtlasBridgeViewController, and Apple's mandatory PrivacyInfo.xcprivacy manifest
 * - Registers those 3 files cleanly in App.xcodeproj/project.pbxproj
 * - Patches Info.plist with required App Store keys (DisplayName, ITSAppUsesNonExemptEncryption,
 *   NSLocationWhenInUseUsageDescription, UIBackgroundModes=fetch, BGTaskSchedulerPermittedIdentifiers)
 * - Patches AppDelegate.swift (UNUserNotificationCenterDelegate + BGTaskScheduler) and
 *   SceneDelegate.swift (AtlasBridgeViewController)
 * - Sets MARKETING_VERSION, CURRENT_PROJECT_VERSION, Bundle ID, and optional DEVELOPMENT_TEAM
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const capCfg = JSON.parse(fs.readFileSync(path.join(root, "capacitor.config.json"), "utf8"));

const iosAppDir = path.join(root, "ios", "App", "App");
const pbxprojPath = path.join(root, "ios", "App", "App.xcodeproj", "project.pbxproj");
const infoPlistPath = path.join(iosAppDir, "Info.plist");
const appDelegatePath = path.join(iosAppDir, "AppDelegate.swift");
const sceneDelegatePath = path.join(iosAppDir, "SceneDelegate.swift");

if (!fs.existsSync(pbxprojPath) || !fs.existsSync(infoPlistPath)) {
  throw new Error('iOS project not found. Run "npx cap add ios" first.');
}

const bundleId = process.env.APPLE_BUNDLE_ID || capCfg.appId || "io.github.edgarfigueira.earthquakes";
const displayName = capCfg.appName || "Atlas Sísmico";
const marketingVersion = process.env.IOS_VERSION_NAME || pkg.version || "1.1.0";
const buildNumber = String(
  Number(process.env.IOS_BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER || 1)
);
const teamId = (process.env.APPLE_TEAM_ID || "").trim();

// 1. Copy native Swift files & PrivacyInfo.xcprivacy into ios/App/App/
const nativeSwiftDir = path.join(root, "ios-native", "App");
for (const file of ["SeismicAlertEngine.swift", "SeismicAlertsPlugin.swift"]) {
  fs.copyFileSync(path.join(nativeSwiftDir, file), path.join(iosAppDir, file));
}
fs.copyFileSync(
  path.join(root, "ios-native", "PrivacyInfo.xcprivacy"),
  path.join(iosAppDir, "PrivacyInfo.xcprivacy")
);
console.log("Installed native iOS Swift sources and PrivacyInfo.xcprivacy");

// 2. Register Swift sources + PrivacyInfo.xcprivacy in project.pbxproj (idempotent)
let pbx = fs.readFileSync(pbxprojPath, "utf8");

function addPbxFile({
  fileName,
  fileType,
  buildFileId,
  fileRefId,
  phase // "Sources" | "Resources"
}) {
  if (pbx.includes(`/* ${fileName} */`)) return;

  const phaseComment = phase === "Sources" ? `${fileName} in Sources` : `${fileName} in Resources`;

  pbx = pbx.replace(
    "/* End PBXBuildFile section */",
    `\t\t${buildFileId} /* ${phaseComment} */ = {isa = PBXBuildFile; fileRef = ${fileRefId} /* ${fileName} */; };\n/* End PBXBuildFile section */`
  );

  pbx = pbx.replace(
    "/* End PBXFileReference section */",
    `\t\t${fileRefId} /* ${fileName} */ = {isa = PBXFileReference; lastKnownFileType = ${fileType}; path = ${fileName}; sourceTree = "<group>"; };\n/* End PBXFileReference section */`
  );

  pbx = pbx.replace(
    /(\/\* AppDelegate\.swift \*\/,)/,
    `$1\n\t\t\t\t${fileRefId} /* ${fileName} */,`
  );

  if (phase === "Sources") {
    pbx = pbx.replace(
      /(\/\* AppDelegate\.swift in Sources \*\/,)/,
      `$1\n\t\t\t\t${buildFileId} /* ${phaseComment} */,`
    );
  } else {
    pbx = pbx.replace(
      /(\/\* Assets\.xcassets in Resources \*\/,)/,
      `$1\n\t\t\t\t${buildFileId} /* ${phaseComment} */,`
    );
  }
}

addPbxFile({
  fileName: "SeismicAlertEngine.swift",
  fileType: "sourcecode.swift",
  buildFileId: "A1B2C3D4E5F6010101010001",
  fileRefId: "A1B2C3D4E5F6010101010002",
  phase: "Sources"
});

addPbxFile({
  fileName: "SeismicAlertsPlugin.swift",
  fileType: "sourcecode.swift",
  buildFileId: "A1B2C3D4E5F6010101010003",
  fileRefId: "A1B2C3D4E5F6010101010004",
  phase: "Sources"
});

addPbxFile({
  fileName: "PrivacyInfo.xcprivacy",
  fileType: "text.xml",
  buildFileId: "A1B2C3D4E5F6010101010005",
  fileRefId: "A1B2C3D4E5F6010101010006",
  phase: "Resources"
});

// Update version, build number, bundle ID, and optional team ID in project.pbxproj
pbx = pbx.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${marketingVersion};`);
pbx = pbx.replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${buildNumber};`);
pbx = pbx.replace(
  /PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g,
  `PRODUCT_BUNDLE_IDENTIFIER = ${bundleId};`
);

if (teamId) {
  if (/DEVELOPMENT_TEAM = [^;]*;/.test(pbx)) {
    pbx = pbx.replace(/DEVELOPMENT_TEAM = [^;]*;/g, `DEVELOPMENT_TEAM = ${teamId};`);
  } else {
    pbx = pbx.replace(
      /(PRODUCT_BUNDLE_IDENTIFIER = [^;]+;)/g,
      `$1\n\t\t\t\tDEVELOPMENT_TEAM = ${teamId};`
    );
  }
}

fs.writeFileSync(pbxprojPath, pbx, "utf8");
console.log(
  `Updated project.pbxproj (bundle=${bundleId}, v${marketingVersion} / build ${buildNumber}${
    teamId ? `, team=${teamId}` : ""
  })`
);

// 3. Patch Info.plist with required App Store, Geolocation, and BGAppRefresh entries
let plist = fs.readFileSync(infoPlistPath, "utf8");

plist = plist.replace(
  /<key>CFBundleDisplayName<\/key>\s*<string>[^<]*<\/string>/,
  `<key>CFBundleDisplayName</key>\n\t<string>${displayName}</string>`
);

const extraPlistEntries = [
  {
    key: "ITSAppUsesNonExemptEncryption",
    xml: `\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>`
  },
  {
    key: "NSLocationWhenInUseUsageDescription",
    xml: `\t<key>NSLocationWhenInUseUsageDescription</key>\n\t<string>Usada opcionalmente para mostrar a tua posição no mapa, calcular a distância aos epicentros e filtrar alertas sísmicos por raio local.</string>`
  },
  {
    key: "UIBackgroundModes",
    xml: `\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>fetch</string>\n\t</array>`
  },
  {
    key: "BGTaskSchedulerPermittedIdentifiers",
    xml: `\t<key>BGTaskSchedulerPermittedIdentifiers</key>\n\t<array>\n\t\t<string>io.github.edgarfigueira.earthquakes.seismicCheck</string>\n\t</array>`
  }
];

const missingPlist = extraPlistEntries
  .filter((entry) => !plist.includes(`<key>${entry.key}</key>`))
  .map((entry) => entry.xml);

if (missingPlist.length > 0) {
  plist = plist.replace(
    /<\/dict>\s*<\/plist>\s*$/,
    `${missingPlist.join("\n")}\n</dict>\n</plist>\n`
  );
  fs.writeFileSync(infoPlistPath, plist, "utf8");
  console.log(`Updated Info.plist (+${missingPlist.length} Apple compliance / BGTask entries)`);
}

// 4. Patch AppDelegate.swift for UNUserNotificationCenterDelegate + BGTaskScheduler
const appDelegateCode = `import BackgroundTasks
import Capacitor
import UIKit
import UserNotifications

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    var window: UIWindow?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self

        BGTaskScheduler.shared.register(
            forTaskWithIdentifier: SeismicAlertEngine.bgTaskIdentifier,
            using: nil
        ) { task in
            if let refreshTask = task as? BGAppRefreshTask {
                SeismicAlertEngine.handleBackgroundRefresh(task: refreshTask)
            } else {
                task.setTaskCompleted(success: false)
            }
        }

        let cfg = SeismicAlertEngine.loadConfig()
        if cfg.enabled {
            SeismicAlertEngine.scheduleBackgroundRefresh(cfg: cfg)
        }
        return true
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        let cfg = SeismicAlertEngine.loadConfig()
        if cfg.enabled {
            SeismicAlertEngine.scheduleBackgroundRefresh(cfg: cfg)
        }
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let config = UISceneConfiguration(
            name: "Default Configuration",
            sessionRole: connectingSceneSession.role
        )
        config.delegateClass = SceneDelegate.self
        return config
    }

    // Show test & foreground alert banners with sound even while the app is open
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .list, .sound])
    }

    // Route notification taps (cold start & warm resume) straight to the epicenter on the map
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        SeismicAlertsPlugin.handleNotificationTap(userInfo: response.notification.request.content.userInfo)
        completionHandler()
    }
}
`;

fs.writeFileSync(appDelegatePath, appDelegateCode, "utf8");
console.log("Updated AppDelegate.swift (UNUserNotificationCenterDelegate + BGTaskScheduler)");

// 5. Patch SceneDelegate.swift to mount AtlasBridgeViewController (registers SeismicAlertsPlugin)
if (fs.existsSync(sceneDelegatePath)) {
  let sceneCode = fs.readFileSync(sceneDelegatePath, "utf8");
  if (sceneCode.includes("CAPBridgeViewController()")) {
    sceneCode = sceneCode.replace(
      "CAPBridgeViewController()",
      "AtlasBridgeViewController()"
    );
    fs.writeFileSync(sceneDelegatePath, sceneCode, "utf8");
    console.log("Updated SceneDelegate.swift to use AtlasBridgeViewController");
  }
}
