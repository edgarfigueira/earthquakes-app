import Capacitor
import Foundation
import UIKit
import UserNotifications

/// Custom Capacitor 8 BridgeViewController that registers our in-app Swift SeismicAlertsPlugin.
open class AtlasBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(SeismicAlertsPlugin())
    }
}

/// Capacitor 8 native iOS plugin implementing the exact same JS API as Android SeismicAlertsPlugin.java:
/// - UNUserNotificationCenter permissions & iOS Settings deep link
/// - BGAppRefreshTask periodic background refresh configuration
/// - Foreground & test smart grouped notifications
/// - Cold-start and warm-resume notification tap-to-epicenter routing
@objc(SeismicAlertsPlugin)
public class SeismicAlertsPlugin: CAPPlugin, CAPBridgedPlugin {

    public let identifier = "SeismicAlertsPlugin"
    public let jsName = "SeismicAlerts"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openNotificationSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "markSeen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkNow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendTestNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showForegroundAlert", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPendingTap", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearHistory", returnType: CAPPluginReturnPromise)
    ]

    private static let tapLock = NSLock()
    private static var pendingTapPayload: [String: Any]? = nil
    private static weak var activePlugin: SeismicAlertsPlugin? = nil

    override public func load() {
        super.load()
        Self.tapLock.lock()
        Self.activePlugin = self
        let queued = Self.pendingTapPayload
        Self.tapLock.unlock()

        if let queued {
            notifyListeners("alertTapped", data: queued, retainUntilConsumed: true)
        }
    }

    public static func handleNotificationTap(userInfo: [AnyHashable: Any]) {
        guard let id = userInfo["id"] as? String, !id.isEmpty else { return }

        var payload: [String: Any] = [
            "id": id,
            "lat": SeismicAlertEngine.parseDouble(userInfo["lat"]) ?? 0.0,
            "lng": SeismicAlertEngine.parseDouble(userInfo["lng"]) ?? 0.0,
            "mag": SeismicAlertEngine.parseDouble(userInfo["mag"]) ?? 0.0,
            "place": (userInfo["place"] as? String) ?? "Epicenter",
            "time": SeismicAlertEngine.parseInt64(userInfo["time"]) ?? SeismicAlertEngine.nowEpochMs(),
            "source": (userInfo["source"] as? String) ?? "USGS",
            "url": (userInfo["url"] as? String) ?? "",
            "alertCount": Int(SeismicAlertEngine.parseInt64(userInfo["alertCount"]) ?? 1)
        ]
        if let d = SeismicAlertEngine.parseDouble(userInfo["depth"]) {
            payload["depth"] = d
        }

        tapLock.lock()
        pendingTapPayload = payload
        let plugin = activePlugin
        tapLock.unlock()

        plugin?.notifyListeners("alertTapped", data: payload, retainUntilConsumed: true)
    }

    private func buildStatusPayload() async -> [String: Any] {
        let cfg = SeismicAlertEngine.loadConfig()
        let perm = await SeismicAlertEngine.getPermissionStatusString()
        return [
            "supported": true,
            "permission": perm,
            "config": cfg.toDict(),
            "lastCheckMs": SeismicAlertEngine.getLastCheckMs(),
            "lastMatchCount": SeismicAlertEngine.getLastMatchCount(),
            "lastError": SeismicAlertEngine.getLastError(),
            "history": SeismicAlertEngine.loadHistoryDicts()
        ]
    }

    @objc public func getStatus(_ call: CAPPluginCall) {
        Task {
            let status = await buildStatusPayload()
            call.resolve(status)
        }
    }

    @objc public func clearHistory(_ call: CAPPluginCall) {
        SeismicAlertEngine.clearHistory()
        call.resolve()
    }

    @objc override public func checkPermissions(_ call: CAPPluginCall) {
        Task {
            let perm = await SeismicAlertEngine.getPermissionStatusString()
            call.resolve(["notifications": perm])
        }
    }

    @objc override public func requestPermissions(_ call: CAPPluginCall) {
        Task {
            do {
                _ = try await UNUserNotificationCenter.current().requestAuthorization(
                    options: [.alert, .badge, .sound]
                )
            } catch {
                // Fall through and resolve current authorization status
            }
            let perm = await SeismicAlertEngine.getPermissionStatusString()
            call.resolve(["notifications": perm])
        }
    }

    @objc public func openNotificationSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString),
               UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            call.resolve()
        }
    }

    @objc public func configure(_ call: CAPPluginCall) {
        let rawDict = call.options as? [String: Any]
        let cfg = SeismicAlertEngine.AlertConfig.fromDict(rawDict)
        SeismicAlertEngine.saveConfig(cfg)

        if let seedRaw = call.options["seedSeen"] as? [[String: Any]] {
            SeismicAlertEngine.mergeSeenEntries(parseSeenArray(seedRaw))
        }

        SeismicAlertEngine.scheduleBackgroundRefresh(cfg: cfg)

        Task {
            let status = await buildStatusPayload()
            call.resolve(status)
        }
    }

    @objc public func markSeen(_ call: CAPPluginCall) {
        if let rawEvents = call.options["events"] as? [[String: Any]] {
            SeismicAlertEngine.mergeSeenEntries(parseSeenArray(rawEvents))
        }
        call.resolve()
    }

    @objc public func checkNow(_ call: CAPPluginCall) {
        Task {
            let res = await SeismicAlertEngine.runCheck(baselineOnly: false)
            var out: [String: Any] = [
                "checkedAtMs": res.checkedAtMs,
                "fetchedCount": res.fetchedCount,
                "newMatchCount": res.newMatchCount,
                "error": res.error ?? ""
            ]
            if let top = res.topEvent {
                out["topEvent"] = top.toDict()
            }
            out["history"] = SeismicAlertEngine.loadHistoryDicts()
            call.resolve(out)
        }
    }

    @objc public func sendTestNotification(_ call: CAPPluginCall) {
        Task {
            guard await SeismicAlertEngine.isNotificationAuthorized() else {
                call.reject("Notifications permission not granted")
                return
            }
            var cfg = SeismicAlertEngine.loadConfig()
            if let lang = call.getString("lang"), lang.count >= 2 {
                cfg.lang = String(lang.prefix(2)).lowercased()
            }

            let rawEvents = (call.options["events"] as? [[String: Any]]) ?? []
            var events = parseQuakeArray(rawEvents)
            if events.isEmpty {
                events.append(SeismicAlertEngine.QuakeEvent(
                    id: "test-azores-\(SeismicAlertEngine.nowEpochMs())",
                    lat: 38.72,
                    lng: -27.22,
                    mag: 4.6,
                    depthKm: 12.0,
                    place: "Terceira, Açores",
                    timeMs: SeismicAlertEngine.nowEpochMs(),
                    primaryAgency: "IPMA",
                    sources: ["IPMA"],
                    url: "https://www.ipma.pt/pt/geofisica/sismicidade/",
                    distanceKm: nil
                ))
            }

            await SeismicAlertEngine.postSmartNotification(matches: events, cfg: cfg, isTest: true)
            call.resolve(["posted": true, "count": events.count])
        }
    }

    @objc public func showForegroundAlert(_ call: CAPPluginCall) {
        Task {
            guard await SeismicAlertEngine.isNotificationAuthorized() else {
                call.resolve(["posted": false])
                return
            }
            let cfg = SeismicAlertEngine.loadConfig()
            let rawEvents = (call.options["events"] as? [[String: Any]]) ?? []
            let events = parseQuakeArray(rawEvents)
            guard !events.isEmpty else {
                call.resolve(["posted": false])
                return
            }
            await SeismicAlertEngine.postSmartNotification(matches: events, cfg: cfg, isTest: false)
            call.resolve(["posted": true, "count": events.count])
        }
    }

    @objc public func getPendingTap(_ call: CAPPluginCall) {
        Self.tapLock.lock()
        let event = Self.pendingTapPayload
        Self.pendingTapPayload = nil
        Self.tapLock.unlock()

        if let event {
            call.resolve(["event": event])
        } else {
            call.resolve(["event": NSNull()])
        }
    }

    private func parseSeenArray(_ raw: [[String: Any]]) -> [SeismicAlertEngine.SeenEntry] {
        var out: [SeismicAlertEngine.SeenEntry] = []
        for obj in raw {
            guard let id = obj["id"] as? String, !id.isEmpty,
                  let lat = SeismicAlertEngine.parseDouble(obj["lat"]),
                  let lng = SeismicAlertEngine.parseDouble(obj["lng"]) else {
                continue
            }
            let timeMs = SeismicAlertEngine.parseInt64(obj["time"])
                ?? SeismicAlertEngine.parseInt64(obj["t"])
                ?? SeismicAlertEngine.nowEpochMs()
            out.append(SeismicAlertEngine.SeenEntry(id: id, timeMs: timeMs, lat: lat, lng: lng))
        }
        return out
    }

    private func parseQuakeArray(_ raw: [[String: Any]]) -> [SeismicAlertEngine.QuakeEvent] {
        var out: [SeismicAlertEngine.QuakeEvent] = []
        for (idx, obj) in raw.enumerated() {
            guard let lat = SeismicAlertEngine.parseDouble(obj["lat"]),
                  let lng = SeismicAlertEngine.parseDouble(obj["lng"]),
                  let mag = SeismicAlertEngine.parseDouble(obj["mag"]) else {
                continue
            }
            let id = (obj["id"] as? String) ?? "alert-\(idx)-\(SeismicAlertEngine.nowEpochMs())"
            let depthVal = SeismicAlertEngine.parseDouble(obj["depth"])
            let depthKm = (depthVal != nil && depthVal! >= 0) ? depthVal : nil
            let place = (obj["place"] as? String) ?? "Epicenter"
            let timeMs = SeismicAlertEngine.parseInt64(obj["time"]) ?? SeismicAlertEngine.nowEpochMs()
            let src = (obj["source"] as? String) ?? "USGS"
            let url = (obj["url"] as? String) ?? ""
            let dk = SeismicAlertEngine.parseDouble(obj["distanceKm"])

            out.append(SeismicAlertEngine.QuakeEvent(
                id: id,
                lat: lat,
                lng: lng,
                mag: mag,
                depthKm: depthKm,
                place: place,
                timeMs: timeMs,
                primaryAgency: src,
                sources: [src],
                url: url,
                distanceKm: (dk != nil && dk! >= 0) ? dk : nil
            ))
        }
        return out
    }
}
