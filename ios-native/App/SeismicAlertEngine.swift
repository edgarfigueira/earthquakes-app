import BackgroundTasks
import Foundation
import UserNotifications

/// Pure-Swift native iOS seismic alert engine shared by BGAppRefreshTask (background)
/// and SeismicAlertsPlugin (foreground / manual checks).
///
/// Mirrors the Android SeismicAlertEngine 1:1:
/// - Fetches up to 4 agencies concurrently (USGS, IPMA, EMSC-CSEM, GeoNet)
/// - Deduplicates across agencies using spatio-temporal thresholds (<= 60s, <= 50 km)
/// - Applies minimum magnitude ("All" or M >= threshold), agency filter, and global/local radius filter
/// - Posts smart grouped UNUserNotificationCenter alerts localized in 8 languages with tap-to-epicenter payload
final class SeismicAlertEngine: @unchecked Sendable {

    static let bgTaskIdentifier = "io.github.edgarfigueira.earthquakes.seismicCheck"

    private static let keyConfig = "atlas_seismic_alerts_config_v1"
    private static let keySeen = "atlas_seismic_alerts_seen_v1"
    private static let keyHistory = "atlas_seismic_alerts_history_v1"
    private static let keyLastCheckMs = "atlas_seismic_alerts_last_check_ms"
    private static let keyLastMatchCount = "atlas_seismic_alerts_last_match_count"
    private static let keyLastError = "atlas_seismic_alerts_last_error"

    private static let notifIdLive = "atlas.seismic.alert.live"
    private static let notifIdTest = "atlas.seismic.alert.test"

    private static let userAgent =
        "AtlasSismicoApp/1.1 (+https://github.com/edgarfigueira/earthquakes-app)"
    private static let usgsHourUrl =
        "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson"
    private static let usgsDayUrl =
        "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"
    private static let ipmaArea7Url =
        "https://api.ipma.pt/open-data/observation/seismic/7.json"
    private static let ipmaArea3Url =
        "https://api.ipma.pt/open-data/observation/seismic/3.json"
    private static let ipmaPortalUrl =
        "https://www.ipma.pt/pt/geofisica/sismicidade/"
    private static let emscQueryUrl =
        "https://www.seismicportal.eu/fdsnws/event/1/query"
    private static let emscPortalBase =
        "https://www.seismicportal.eu/event/?unid="
    private static let geonetUrl =
        "https://api.geonet.org.nz/quake?MMI=2"
    private static let geonetPortalBase =
        "https://www.geonet.org.nz/earthquake/"

    private static let dedupMaxDtMs: Int64 = 60_000
    private static let dedupMaxDistKm: Double = 50.0
    private static let seenRetentionMs: Int64 = 48 * 60 * 60 * 1000
    private static let historyRetentionMs: Int64 = 7 * 24 * 60 * 60 * 1000
    private static let maxEventAgeMs: Int64 = 24 * 60 * 60 * 1000
    private static let maxSeenEntries = 650
    private static let maxHistoryEntries = 50

    struct AlertConfig: Codable, Sendable {
        var enabled: Bool = false
        var minMag: Double = 4.0
        var sources: [String] = ["usgs", "ipma", "emsc", "geonet"]
        var zoneMode: String = "global"
        var radiusKm: Double = 500.0
        var zoneLat: Double? = nil
        var zoneLng: Double? = nil
        var zoneLabel: String = ""
        var intervalMinutes: Int = 15
        var lang: String = "pt"

        func toDict() -> [String: Any] {
            var dict: [String: Any] = [
                "enabled": enabled,
                "minMag": minMag,
                "sources": sources,
                "zoneMode": zoneMode,
                "radiusKm": radiusKm,
                "zoneLabel": zoneLabel,
                "intervalMinutes": intervalMinutes,
                "lang": lang
            ]
            if let lat = zoneLat, let lng = zoneLng {
                dict["zoneLat"] = lat
                dict["zoneLng"] = lng
            } else {
                dict["zoneLat"] = NSNull()
                dict["zoneLng"] = NSNull()
            }
            return dict
        }

        static func fromDict(_ dict: [String: Any]?) -> AlertConfig {
            var cfg = AlertConfig()
            guard let dict else { return cfg }

            if let enabled = dict["enabled"] as? Bool {
                cfg.enabled = enabled
            }
            if let mm = parseDouble(dict["minMag"]), mm.isFinite {
                cfg.minMag = max(0.0, min(9.5, mm))
            }
            if let arr = dict["sources"] as? [Any] {
                let valid = Set(["usgs", "ipma", "emsc", "geonet"])
                var parsed: [String] = []
                for item in arr {
                    let s = String(describing: item).lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
                    if valid.contains(s) && !parsed.contains(s) {
                        parsed.append(s)
                    }
                }
                if !parsed.isEmpty { cfg.sources = parsed }
            }
            if let zm = dict["zoneMode"] as? String {
                cfg.zoneMode = (zm == "radius") ? "radius" : "global"
            }
            if let r = parseDouble(dict["radiusKm"]), r.isFinite {
                cfg.radiusKm = max(25.0, min(20000.0, r))
            }
            if let lat = parseDouble(dict["zoneLat"]), let lng = parseDouble(dict["zoneLng"]),
               lat.isFinite, lng.isFinite, lat >= -90, lat <= 90, lng >= -180, lng <= 180 {
                cfg.zoneLat = lat
                cfg.zoneLng = lng
            } else {
                cfg.zoneLat = nil
                cfg.zoneLng = nil
            }
            if let label = dict["zoneLabel"] as? String {
                cfg.zoneLabel = label.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if let iv = parseDouble(dict["intervalMinutes"]), iv.isFinite {
                cfg.intervalMinutes = max(15, min(240, Int(iv.rounded())))
            }
            if let lang = dict["lang"] as? String {
                let clean = lang.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
                if clean.count >= 2 {
                    cfg.lang = String(clean.prefix(2))
                }
            }
            return cfg
        }
    }

    struct QuakeEvent: Sendable {
        var id: String
        var lat: Double
        var lng: Double
        var mag: Double
        var depthKm: Double?
        var place: String
        var timeMs: Int64
        var primaryAgency: String
        var sources: [String]
        var url: String
        var distanceKm: Double?

        var sourceLabel: String {
            sources.isEmpty ? primaryAgency : sources.joined(separator: "+")
        }

        func toDict() -> [String: Any] {
            var out: [String: Any] = [
                "id": id,
                "lat": lat,
                "lng": lng,
                "mag": mag,
                "place": place,
                "time": timeMs,
                "source": sourceLabel,
                "url": url
            ]
            if let d = depthKm {
                out["depth"] = d
            } else {
                out["depth"] = NSNull()
            }
            if let dk = distanceKm {
                out["distanceKm"] = dk
            }
            return out
        }
    }

    struct SeenEntry: Codable, Sendable {
        var id: String
        var timeMs: Int64
        var lat: Double
        var lng: Double
    }

    struct CheckResult: Sendable {
        var checkedAtMs: Int64
        var fetchedCount: Int
        var newMatchCount: Int
        var topEvent: QuakeEvent?
        var error: String?
    }

    /* ---------- UserDefaults Persistence ---------- */

    static func loadConfig() -> AlertConfig {
        guard let data = UserDefaults.standard.data(forKey: keyConfig),
              let cfg = try? JSONDecoder().decode(AlertConfig.self, from: data) else {
            return AlertConfig()
        }
        return cfg
    }

    static func saveConfig(_ cfg: AlertConfig) {
        if let data = try? JSONEncoder().encode(cfg) {
            UserDefaults.standard.set(data, forKey: keyConfig)
        }
    }

    static func getLastCheckMs() -> Int64 {
        Int64(UserDefaults.standard.object(forKey: keyLastCheckMs) as? NSNumber ?? 0)
    }

    static func getLastMatchCount() -> Int {
        UserDefaults.standard.integer(forKey: keyLastMatchCount)
    }

    static func getLastError() -> String {
        UserDefaults.standard.string(forKey: keyLastError) ?? ""
    }

    static func loadSeen() -> [SeenEntry] {
        guard let data = UserDefaults.standard.data(forKey: keySeen),
              let arr = try? JSONDecoder().decode([SeenEntry].self, from: data) else {
            return []
        }
        let cutoff = nowEpochMs() - seenRetentionMs
        return arr.filter { !$0.id.isEmpty && $0.timeMs >= cutoff }
    }

    static func saveSeen(_ entries: [SeenEntry]) {
        let cutoff = nowEpochMs() - seenRetentionMs
        var pruned = entries.filter { !$0.id.isEmpty && $0.timeMs >= cutoff }
        pruned.sort { $0.timeMs > $1.timeMs }
        if pruned.count > maxSeenEntries {
            pruned = Array(pruned.prefix(maxSeenEntries))
        }
        if let data = try? JSONEncoder().encode(pruned) {
            UserDefaults.standard.set(data, forKey: keySeen)
        }
    }

    static func mergeSeenEntries(_ incoming: [SeenEntry]) {
        guard !incoming.isEmpty else { return }
        var current = loadSeen()
        var existingIds = Set(current.map { $0.id })
        for item in incoming where !item.id.isEmpty && !existingIds.contains(item.id) {
            current.append(item)
            existingIds.insert(item.id)
        }
        saveSeen(current)
    }

    struct HistoryEntry: Codable, Sendable {
        var id: String
        var lat: Double
        var lng: Double
        var mag: Double
        var depth: Double?
        var place: String
        var time: Int64
        var source: String
        var url: String
        var distanceKm: Double?
        var alertedAt: Int64
        var isTest: Bool

        func toDict() -> [String: Any] {
            var dict: [String: Any] = [
                "id": id,
                "lat": lat,
                "lng": lng,
                "mag": mag,
                "place": place,
                "time": time,
                "source": source,
                "url": url,
                "alertedAt": alertedAt,
                "isTest": isTest
            ]
            if let depth { dict["depth"] = depth }
            if let distanceKm { dict["distanceKm"] = distanceKm }
            return dict
        }
    }

    static func loadHistoryEntries() -> [HistoryEntry] {
        guard let data = UserDefaults.standard.data(forKey: keyHistory),
              let arr = try? JSONDecoder().decode([HistoryEntry].self, from: data) else {
            return []
        }
        let cutoff = nowEpochMs() - historyRetentionMs
        return arr
            .filter { !$0.id.isEmpty && $0.alertedAt >= cutoff }
            .sorted { $0.alertedAt > $1.alertedAt }
            .prefix(maxHistoryEntries)
            .map { $0 }
    }

    static func loadHistoryDicts() -> [[String: Any]] {
        loadHistoryEntries().map { $0.toDict() }
    }

    static func recordHistory(matches: [QuakeEvent], isTest: Bool) {
        guard !matches.isEmpty else { return }
        let now = nowEpochMs()
        let cutoff = now - historyRetentionMs

        var merged: [HistoryEntry] = []
        var seenIds = Set<String>()

        for (i, q) in matches.enumerated() where !q.id.isEmpty && !seenIds.contains(q.id) {
            seenIds.insert(q.id)
            let alertedAt = now + Int64(matches.count - i)
            merged.append(HistoryEntry(
                id: q.id,
                lat: q.lat,
                lng: q.lng,
                mag: q.mag,
                depth: q.depthKm,
                place: safePlace(q.place),
                time: q.timeMs,
                source: q.sourceLabel,
                url: q.url,
                distanceKm: q.distanceKm != nil ? q.distanceKm!.rounded() : nil,
                alertedAt: alertedAt,
                isTest: isTest
            ))
        }

        for existing in loadHistoryEntries() where existing.alertedAt >= cutoff && !seenIds.contains(existing.id) {
            seenIds.insert(existing.id)
            merged.append(existing)
            if merged.count >= maxHistoryEntries { break }
        }

        let capped = Array(merged.prefix(maxHistoryEntries))
        if let data = try? JSONEncoder().encode(capped) {
            UserDefaults.standard.set(data, forKey: keyHistory)
        }
    }

    static func clearHistory() {
        UserDefaults.standard.removeObject(forKey: keyHistory)
    }

    /* ---------- Background Refresh Scheduling ---------- */

    static func scheduleBackgroundRefresh(cfg: AlertConfig? = nil) {
        let config = cfg ?? loadConfig()
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: bgTaskIdentifier)
        guard config.enabled else { return }

        let request = BGAppRefreshTaskRequest(identifier: bgTaskIdentifier)
        let delaySec = TimeInterval(max(15, config.intervalMinutes) * 60)
        request.earliestBeginDate = Date(timeIntervalSinceNow: delaySec)
        do {
            try BGTaskScheduler.shared.submit(request)
        } catch {
            // Expected on iOS Simulator or when Background App Refresh is turned off by the user
        }
    }

    static func handleBackgroundRefresh(task: BGAppRefreshTask) {
        let cfg = loadConfig()
        if cfg.enabled {
            scheduleBackgroundRefresh(cfg: cfg)
        }

        let workTask = Task {
            let canNotify = await isNotificationAuthorized()
            if cfg.enabled && canNotify {
                _ = await runCheck(baselineOnly: false)
            }
            task.setTaskCompleted(success: true)
        }

        task.expirationHandler = {
            workTask.cancel()
            task.setTaskCompleted(success: false)
        }
    }

    /* ---------- Permission Check ---------- */

    static func getPermissionStatusString() async -> String {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            return "granted"
        case .denied:
            return "denied"
        case .notDetermined:
            return "prompt"
        @unknown default:
            return "prompt"
        }
    }

    static func isNotificationAuthorized() async -> Bool {
        await getPermissionStatusString() == "granted"
    }

    /* ---------- Core Check Pipeline ---------- */

    static func runCheck(baselineOnly: Bool) async -> CheckResult {
        let nowMs = nowEpochMs()
        let cfg = loadConfig()
        let lastCheckMs = getLastCheckMs()
        let useDayUsgs = baselineOnly
            || lastCheckMs <= 0
            || (nowMs - lastCheckMs) > 50 * 60 * 1000

        let lookbackStartMs: Int64 = baselineOnly
            ? (nowMs - maxEventAgeMs)
            : max(
                nowMs - maxEventAgeMs,
                (lastCheckMs > 0 ? lastCheckMs : nowMs - 30 * 60 * 1000) - 10 * 60 * 1000
            )

        let allEvents: [QuakeEvent]
        do {
            allEvents = try await fetchAndMergeFeeds(
                cfg: cfg,
                useDayUsgs: useDayUsgs,
                lookbackStartMs: lookbackStartMs,
                nowMs: nowMs
            )
        } catch {
            let errMsg = error.localizedDescription
            UserDefaults.standard.set(NSNumber(value: nowMs), forKey: keyLastCheckMs)
            UserDefaults.standard.set(errMsg, forKey: keyLastError)
            return CheckResult(
                checkedAtMs: nowMs,
                fetchedCount: 0,
                newMatchCount: 0,
                topEvent: nil,
                error: errMsg
            )
        }

        let seen = loadSeen()
        let firstRunWithoutBaseline = baselineOnly || (seen.isEmpty && lastCheckMs <= 0)

        if firstRunWithoutBaseline {
            let seed = allEvents.map {
                SeenEntry(id: $0.id, timeMs: $0.timeMs, lat: $0.lat, lng: $0.lng)
            }
            mergeSeenEntries(seed)
            UserDefaults.standard.set(NSNumber(value: nowMs), forKey: keyLastCheckMs)
            UserDefaults.standard.set(0, forKey: keyLastMatchCount)
            UserDefaults.standard.set("", forKey: keyLastError)
            return CheckResult(
                checkedAtMs: nowMs,
                fetchedCount: allEvents.count,
                newMatchCount: 0,
                topEvent: nil,
                error: nil
            )
        }

        var matches = filterNewMatches(candidates: allEvents, cfg: cfg, seen: seen, nowMs: nowMs)

        let newlySeen = allEvents.map {
            SeenEntry(id: $0.id, timeMs: $0.timeMs, lat: $0.lat, lng: $0.lng)
        }
        mergeSeenEntries(newlySeen)

        UserDefaults.standard.set(NSNumber(value: nowMs), forKey: keyLastCheckMs)
        UserDefaults.standard.set(matches.count, forKey: keyLastMatchCount)
        UserDefaults.standard.set("", forKey: keyLastError)

        var topEvent: QuakeEvent? = nil
        if !matches.isEmpty {
            sortMatchesForHeadline(&matches)
            topEvent = matches[0]
            if await isNotificationAuthorized() {
                await postSmartNotification(matches: matches, cfg: cfg, isTest: false)
            }
        }

        return CheckResult(
            checkedAtMs: nowMs,
            fetchedCount: allEvents.count,
            newMatchCount: matches.count,
            topEvent: topEvent,
            error: nil
        )
    }

    static func filterNewMatches(
        candidates: [QuakeEvent],
        cfg: AlertConfig,
        seen: [SeenEntry],
        nowMs: Int64
    ) -> [QuakeEvent] {
        let oldestAllowed = nowMs - maxEventAgeMs
        let hasRadius = (cfg.zoneMode == "radius" && cfg.zoneLat != nil && cfg.zoneLng != nil)
        var out: [QuakeEvent] = []

        for var q in candidates {
            if q.timeMs < oldestAllowed { continue }
            if cfg.minMag > 0.0 && q.mag < cfg.minMag - 1e-6 { continue }

            if let zLat = cfg.zoneLat, let zLng = cfg.zoneLng {
                q.distanceKm = haversineKm(lat1: zLat, lon1: zLng, lat2: q.lat, lon2: q.lng)
            } else {
                q.distanceKm = nil
            }

            if hasRadius {
                guard let dist = q.distanceKm, dist <= cfg.radiusKm else { continue }
            }

            if isAlreadySeen(q, seen: seen) { continue }
            out.append(q)
        }
        return out
    }

    private static func isAlreadySeen(_ q: QuakeEvent, seen: [SeenEntry]) -> Bool {
        for s in seen {
            if s.id == q.id { return true }
            let dt = abs(s.timeMs - q.timeMs)
            if dt <= dedupMaxDtMs
                && abs(s.lat - q.lat) <= 1.0
                && abs(s.lng - q.lng) <= 1.2
                && haversineKm(lat1: s.lat, lon1: s.lng, lat2: q.lat, lon2: q.lng) <= dedupMaxDistKm {
                return true
            }
        }
        return false
    }

    static func sortMatchesForHeadline(_ matches: inout [QuakeEvent]) {
        matches.sort { a, b in
            if abs(a.mag - b.mag) > 1e-6 { return a.mag > b.mag }
            return a.timeMs > b.timeMs
        }
    }

    /* ---------- Multi-Agency Concurrent Fetch & Merge ---------- */

    private static func fetchAndMergeFeeds(
        cfg: AlertConfig,
        useDayUsgs: Bool,
        lookbackStartMs: Int64,
        nowMs: Int64
    ) async throws -> [QuakeEvent] {
        let wanted = Set(cfg.sources.isEmpty ? ["usgs", "ipma", "emsc", "geonet"] : cfg.sources)
        let cutoff = nowMs - maxEventAgeMs

        var usgs: [QuakeEvent] = []
        var ipma: [QuakeEvent] = []
        var emsc: [QuakeEvent] = []
        var geonet: [QuakeEvent] = []
        var succeeded = 0
        var lastError: Error? = nil

        await withTaskGroup(of: (String, Result<[QuakeEvent], Error>).self) { group in
            if wanted.contains("usgs") {
                group.addTask {
                    do { return ("usgs", .success(try await fetchUsgs(useDay: useDayUsgs))) }
                    catch { return ("usgs", .failure(error)) }
                }
            }
            if wanted.contains("ipma") {
                group.addTask {
                    do { return ("ipma", .success(try await fetchIpma())) }
                    catch { return ("ipma", .failure(error)) }
                }
            }
            if wanted.contains("emsc") {
                group.addTask {
                    do { return ("emsc", .success(try await fetchEmsc(lookbackStartMs: lookbackStartMs))) }
                    catch { return ("emsc", .failure(error)) }
                }
            }
            if wanted.contains("geonet") {
                group.addTask {
                    do { return ("geonet", .success(try await fetchGeoNet())) }
                    catch { return ("geonet", .failure(error)) }
                }
            }

            for await (agency, result) in group {
                switch result {
                case .success(let list):
                    succeeded += 1
                    let fresh = list.filter { $0.timeMs >= cutoff }
                    switch agency {
                    case "usgs": usgs = fresh
                    case "ipma": ipma = fresh
                    case "emsc": emsc = fresh
                    case "geonet": geonet = fresh
                    default: break
                    }
                case .failure(let err):
                    lastError = err
                }
            }
        }

        if succeeded == 0 {
            throw lastError ?? NSError(
                domain: "SeismicAlertEngine",
                code: -1,
                userInfo: [NSLocalizedDescriptionKey: "All seismic feeds unreachable"]
            )
        }

        var acc = usgs
        acc = mergeTwoLists(base: acc, incoming: ipma)
        acc = mergeTwoLists(base: acc, incoming: emsc)
        acc = mergeTwoLists(base: acc, incoming: geonet)
        return acc
    }

    private static func fetchUsgs(useDay: Bool) async throws -> [QuakeEvent] {
        let data = try await httpGet(urlStr: useDay ? usgsDayUrl : usgsHourUrl, accept: nil)
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let features = root["features"] as? [[String: Any]] else {
            return []
        }
        var out: [QuakeEvent] = []
        for f in features {
            guard let geom = f["geometry"] as? [String: Any],
                  let props = f["properties"] as? [String: Any],
                  let coords = geom["coordinates"] as? [Any], coords.count >= 2,
                  let lng = parseDouble(coords[0]), let lat = parseDouble(coords[1]),
                  let mag = parseDouble(props["mag"]),
                  let timeNum = parseInt64(props["time"]), timeNum > 0 else {
                continue
            }
            let depthVal = coords.count > 2 ? parseDouble(coords[2]) : nil
            let depthKm = (depthVal != nil && depthVal! >= 0) ? depthVal : nil
            let id = (f["id"] as? String) ?? "usgs-\(timeNum)"
            let place = collapseSpaces(props["place"] as? String)
            let url = (props["url"] as? String) ?? "https://earthquake.usgs.gov/"

            out.append(QuakeEvent(
                id: id,
                lat: lat,
                lng: lng,
                mag: round2(mag),
                depthKm: depthKm,
                place: place.isEmpty ? "USGS Event" : place,
                timeMs: timeNum,
                primaryAgency: "USGS",
                sources: ["USGS"],
                url: url,
                distanceKm: nil
            ))
        }
        return out
    }

    private static func fetchIpma() async throws -> [QuakeEvent] {
        let endpoints: [(String, Int)] = [(ipmaArea7Url, 7), (ipmaArea3Url, 3)]
        var combined: [QuakeEvent] = []
        var okCount = 0
        var lastErr: Error? = nil

        for (urlStr, fallbackArea) in endpoints {
            do {
                let data = try await httpGet(urlStr: urlStr, accept: nil)
                guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                    continue
                }
                let idArea = (root["idArea"] as? Int) ?? fallbackArea
                let rows = (root["data"] as? [[String: Any]]) ?? []
                for row in rows {
                    guard let lat = parseDouble(row["lat"]),
                          let lng = parseDouble(row["lon"]),
                          let mag = parseDouble(row["magnitud"]), mag > -90,
                          let timeMs = parseIsoUtcMs(row["time"] as? String), timeMs > 0 else {
                        continue
                    }
                    let sismoId = collapseSpaces(row["sismoId"] as? String)
                    let id = !sismoId.isEmpty
                        ? "ipma-\(sismoId)"
                        : String(format: "ipma-%d-%lld-%.3f-%.3f", idArea, timeMs, lat, lng)
                    let depthVal = parseDouble(row["depth"])
                    let depthKm = (depthVal != nil && depthVal! >= 0) ? depthVal : nil
                    let local = collapseSpaces(row["local"] as? String)
                    let obsRegion = collapseSpaces(row["obsRegion"] as? String)
                    let place = !local.isEmpty ? local : (!obsRegion.isEmpty ? obsRegion : "Portugal (IPMA)")

                    combined.append(QuakeEvent(
                        id: id,
                        lat: lat,
                        lng: lng,
                        mag: round2(mag),
                        depthKm: depthKm,
                        place: place,
                        timeMs: timeMs,
                        primaryAgency: "IPMA",
                        sources: ["IPMA"],
                        url: ipmaPortalUrl,
                        distanceKm: nil
                    ))
                }
                okCount += 1
            } catch {
                lastErr = error
            }
        }

        if okCount == 0 {
            throw lastErr ?? NSError(domain: "SeismicAlertEngine", code: -2, userInfo: nil)
        }

        // Internal IPMA dedup across area 7 & area 3
        var kept: [QuakeEvent] = []
        for cand in combined {
            let isDup = kept.contains { ex in
                if ex.id == cand.id { return true }
                return abs(ex.timeMs - cand.timeMs) <= 15_000
                    && haversineKm(lat1: cand.lat, lon1: cand.lng, lat2: ex.lat, lon2: ex.lng) <= 25.0
            }
            if !isDup { kept.append(cand) }
        }
        return kept
    }

    private static func fetchEmsc(lookbackStartMs: Int64) async throws -> [QuakeEvent] {
        let isoFmt = ISO8601DateFormatter()
        isoFmt.formatOptions = [.withInternetDateTime]
        let startIso = isoFmt.string(from: Date(timeIntervalSince1970: Double(lookbackStartMs) / 1000.0))
        let encoded = startIso.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? startIso
        let urlStr = "\(emscQueryUrl)?format=json&starttime=\(encoded)&limit=400"

        let data = try await httpGet(urlStr: urlStr, accept: nil)
        if data.isEmpty { return [] }
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let features = root["features"] as? [[String: Any]] else {
            return []
        }

        var out: [QuakeEvent] = []
        for f in features {
            guard let props = f["properties"] as? [String: Any] else { continue }
            let geom = f["geometry"] as? [String: Any]
            let coords = geom?["coordinates"] as? [Any]
            let lng = (coords != nil && coords!.count > 0 ? parseDouble(coords![0]) : nil) ?? parseDouble(props["lon"])
            let lat = (coords != nil && coords!.count > 1 ? parseDouble(coords![1]) : nil) ?? parseDouble(props["lat"])
            guard let validLat = lat, let validLng = lng,
                  let mag = parseDouble(props["mag"]),
                  let timeMs = parseIsoUtcMs(props["time"] as? String), timeMs > 0 else {
                continue
            }

            var unid = collapseSpaces((props["unid"] as? String) ?? (f["id"] as? String))
            if unid.isEmpty {
                unid = String(format: "%lld-%.2f-%.2f", timeMs, validLat, validLng)
            }
            var depthVal = parseDouble(props["depth"])
            if depthVal == nil, let c = coords, c.count > 2, let c2 = parseDouble(c[2]) {
                depthVal = abs(c2)
            }
            let depthKm = (depthVal != nil && depthVal! >= 0) ? depthVal : nil
            let region = collapseSpaces(props["flynn_region"] as? String)
            let encUnid = unid.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? unid

            out.append(QuakeEvent(
                id: "emsc-\(unid)",
                lat: validLat,
                lng: validLng,
                mag: round2(mag),
                depthKm: depthKm,
                place: region.isEmpty ? "EMSC Event" : region,
                timeMs: timeMs,
                primaryAgency: "EMSC",
                sources: ["EMSC"],
                url: "\(emscPortalBase)\(encUnid)",
                distanceKm: nil
            ))
        }
        return out
    }

    private static func fetchGeoNet() async throws -> [QuakeEvent] {
        let data = try await httpGet(urlStr: geonetUrl, accept: "application/vnd.geo+json;version=2")
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let features = root["features"] as? [[String: Any]] else {
            return []
        }

        var out: [QuakeEvent] = []
        for f in features {
            guard let props = f["properties"] as? [String: Any],
                  let geom = f["geometry"] as? [String: Any],
                  let coords = geom["coordinates"] as? [Any], coords.count >= 2,
                  let lng = parseDouble(coords[0]), let lat = parseDouble(coords[1]),
                  let mag = parseDouble(props["magnitude"]),
                  let timeMs = parseIsoUtcMs(props["time"] as? String), timeMs > 0 else {
                continue
            }
            var publicId = collapseSpaces(props["publicID"] as? String)
            if publicId.isEmpty { publicId = "gn-\(timeMs)" }
            let depthVal = parseDouble(props["depth"])
            let depthKm = (depthVal != nil && depthVal! >= 0) ? depthVal : nil
            let loc = collapseSpaces(props["locality"] as? String)
            let encId = publicId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? publicId

            out.append(QuakeEvent(
                id: "geonet-\(publicId)",
                lat: lat,
                lng: lng,
                mag: round2(mag),
                depthKm: depthKm,
                place: loc.isEmpty ? "New Zealand (GeoNet)" : loc,
                timeMs: timeMs,
                primaryAgency: "GeoNet",
                sources: ["GeoNet"],
                url: "\(geonetPortalBase)\(encId)",
                distanceKm: nil
            ))
        }
        return out
    }

    private static func agencyPriority(_ agency: String, lat: Double, lng: Double) -> Int {
        if lat >= 28.0 && lat <= 45.0 && lng >= -36.0 && lng <= -4.0 {
            switch agency {
            case "IPMA": return 4
            case "EMSC": return 3
            case "USGS": return 2
            default: return 1
            }
        }
        if lat >= -50.0 && lat <= -32.0 && lng >= 163.0 && lng <= 180.0 {
            switch agency {
            case "GeoNet": return 4
            case "USGS": return 3
            case "EMSC": return 2
            default: return 1
            }
        }
        switch agency {
        case "USGS": return 4
        case "EMSC": return 3
        case "IPMA": return 2
        default: return 1
        }
    }

    private static func mergeTwoLists(base: [QuakeEvent], incoming: [QuakeEvent]) -> [QuakeEvent] {
        if incoming.isEmpty { return base }
        if base.isEmpty { return incoming }

        var result = base
        for inc in incoming {
            var bestIdx = -1
            var bestScore = Double.greatestFiniteMagnitude
            for j in 0..<result.count {
                let b = result[j]
                let dt = abs(inc.timeMs - b.timeMs)
                if dt > dedupMaxDtMs { continue }
                if abs(inc.lat - b.lat) > 1.0 || abs(inc.lng - b.lng) > 1.2 { continue }
                let dist = haversineKm(lat1: inc.lat, lon1: inc.lng, lat2: b.lat, lon2: b.lng)
                if dist <= dedupMaxDistKm {
                    let score = pow(Double(dt) / Double(dedupMaxDtMs), 2.0)
                        + pow(dist / dedupMaxDistKm, 2.0)
                    if score < bestScore {
                        bestScore = score
                        bestIdx = j
                    }
                }
            }
            if bestIdx >= 0 {
                let existing = result[bestIdx]
                let pExist = agencyPriority(existing.primaryAgency, lat: existing.lat, lng: existing.lng)
                let pInc = agencyPriority(inc.primaryAgency, lat: inc.lat, lng: inc.lng)
                var primary = (pExist >= pInc) ? existing : inc
                let secondary = (pExist >= pInc) ? inc : existing
                var mergedSrc = primary.sources
                for s in secondary.sources where !mergedSrc.contains(s) {
                    mergedSrc.append(s)
                }
                primary.sources = mergedSrc
                if primary.depthKm == nil { primary.depthKm = secondary.depthKm }
                result[bestIdx] = primary
            } else {
                result.append(inc)
            }
        }
        return result
    }

    /* ---------- Smart Grouped Notification Builder (8 Languages) ---------- */

    static func postSmartNotification(
        matches: [QuakeEvent],
        cfg: AlertConfig,
        isTest: Bool
    ) async {
        guard !matches.isEmpty else { return }
        guard await isNotificationAuthorized() else { return }

        let lang = cfg.lang.isEmpty ? "pt" : cfg.lang
        var sorted = matches
        sortMatchesForHeadline(&sorted)
        recordHistory(matches: sorted, isTest: isTest)
        let primary = sorted[0]

        let magStr = String(format: "M %.1f", primary.mag)
        let prefix = isTest ? "\(trTestPrefix(lang)) · " : ""

        let content = UNMutableNotificationContent()
        content.sound = .default

        if sorted.count == 1 {
            content.title = "\(prefix)\(magStr) · \(safePlace(primary.place))"
            content.body = formatEventMeta(primary, lang: lang)
        } else {
            content.title = "\(prefix)\(trGroupTitle(lang, count: sorted.count, maxMag: magStr))"
            let limit = min(4, sorted.count)
            var lines: [String] = []
            for i in 0..<limit {
                let q = sorted[i]
                var line = String(format: "• M %.1f · %@ (%@)", q.mag, safePlace(q.place), q.sourceLabel)
                if let dk = q.distanceKm {
                    line += " · \(Int(dk.rounded())) km"
                }
                lines.append(line)
            }
            if sorted.count > limit {
                lines.append(trMoreCount(lang, extra: sorted.count - limit))
            }
            content.body = lines.joined(separator: "\n")
        }

        var userInfo: [AnyHashable: Any] = [
            "id": primary.id,
            "lat": primary.lat,
            "lng": primary.lng,
            "mag": primary.mag,
            "place": safePlace(primary.place),
            "time": primary.timeMs,
            "source": primary.sourceLabel,
            "url": primary.url,
            "alertCount": sorted.count
        ]
        if let d = primary.depthKm {
            userInfo["depth"] = d
        }
        content.userInfo = userInfo

        let request = UNNotificationRequest(
            identifier: isTest ? notifIdTest : notifIdLive,
            content: content,
            trigger: nil
        )
        try? await UNUserNotificationCenter.current().add(request)
    }

    private static func formatEventMeta(_ q: QuakeEvent, lang: String) -> String {
        var parts = [q.sourceLabel]
        if let d = q.depthKm {
            parts.append("\(trDepthShort(lang)) \(Int(d.rounded())) km")
        }
        if let dk = q.distanceKm {
            parts.append(trDistanceShort(lang, km: Int(dk.rounded())))
        }
        return parts.joined(separator: " · ")
    }

    private static func safePlace(_ place: String) -> String {
        let trimmed = place.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? "Epicenter" : trimmed
    }

    /* ---------- 8-Language Notification Strings ---------- */

    private static func trTestPrefix(_ lang: String) -> String {
        switch lang {
        case "en": return "Test"
        case "es": return "Prueba"
        case "de": return "Test"
        case "fr": return "Test"
        case "it": return "Test"
        case "no": return "Test"
        case "zh": return "测试"
        default:   return "Teste"
        }
    }

    private static func trGroupTitle(_ lang: String, count: Int, maxMag: String) -> String {
        switch lang {
        case "en": return "\(count) new earthquakes (max \(maxMag))"
        case "es": return "\(count) nuevos sismos (máx. \(maxMag))"
        case "de": return "\(count) neue Erdbeben (max. \(maxMag))"
        case "fr": return "\(count) nouveaux séismes (max. \(maxMag))"
        case "it": return "\(count) nuovi terremoti (max \(maxMag))"
        case "no": return "\(count) nye jordskjelv (maks \(maxMag))"
        case "zh": return "\(count) 次新地震（最大 \(maxMag)）"
        default:   return "\(count) novos sismos (máx. \(maxMag))"
        }
    }

    private static func trMoreCount(_ lang: String, extra: Int) -> String {
        switch lang {
        case "en": return "+\(extra) more"
        case "es": return "+\(extra) más"
        case "de": return "+\(extra) weitere"
        case "fr": return "+\(extra) autres"
        case "it": return "+\(extra) altri"
        case "no": return "+\(extra) flere"
        case "zh": return "另有 \(extra) 次"
        default:   return "+\(extra) outros"
        }
    }

    private static func trDepthShort(_ lang: String) -> String {
        switch lang {
        case "en": return "Depth"
        case "es": return "Prof."
        case "de": return "Tiefe"
        case "fr": return "Prof."
        case "it": return "Prof."
        case "no": return "Dybde"
        case "zh": return "深度"
        default:   return "Prof."
        }
    }

    private static func trDistanceShort(_ lang: String, km: Int) -> String {
        switch lang {
        case "en": return "\(km) km away"
        case "es": return "a \(km) km"
        case "de": return "\(km) km entfernt"
        case "fr": return "à \(km) km"
        case "it": return "a \(km) km"
        case "no": return "\(km) km unna"
        case "zh": return "距此 \(km) km"
        default:   return "a \(km) km"
        }
    }

    /* ---------- HTTP & Math Utilities ---------- */

    private static func httpGet(urlStr: String, accept: String?) async throws -> Data {
        guard let url = URL(string: urlStr) else {
            throw URLError(.badURL)
        }
        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 12
        req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        req.setValue(accept ?? "application/json", forHTTPHeaderField: "Accept")

        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 12
        config.timeoutIntervalForResource = 15
        let session = URLSession(configuration: config)
        defer { session.finishTasksAndInvalidate() }

        let (data, response) = try await session.data(for: req)
        if let http = response as? HTTPURLResponse {
            if http.statusCode == 204 { return Data() }
            if http.statusCode < 200 || http.statusCode >= 300 {
                throw NSError(
                    domain: "SeismicAlertEngine",
                    code: http.statusCode,
                    userInfo: [NSLocalizedDescriptionKey: "HTTP \(http.statusCode)"]
                )
            }
        }
        return data
    }

    static func haversineKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double) -> Double {
        let r = 6371.0
        let dLat = (lat2 - lat1) * .pi / 180.0
        let dLon = (lon2 - lon1) * .pi / 180.0
        let a = sin(dLat / 2.0) * sin(dLat / 2.0)
            + cos(lat1 * .pi / 180.0) * cos(lat2 * .pi / 180.0)
            * sin(dLon / 2.0) * sin(dLon / 2.0)
        let c = 2.0 * atan2(sqrt(a), sqrt(max(0.0, 1.0 - a)))
        return r * c
    }

    static func nowEpochMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000.0)
    }

    private static func parseIsoUtcMs(_ raw: String?) -> Int64? {
        guard var s = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else {
            return nil
        }
        let hasTz = s.hasSuffix("Z") || s.hasSuffix("z")
            || s.range(of: #"[+-]\d{2}:?\d{2}$"#, options: .regularExpression) != nil
        if !hasTz { s += "Z" }

        let fmtFrac = ISO8601DateFormatter()
        fmtFrac.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = fmtFrac.date(from: s) {
            return Int64(d.timeIntervalSince1970 * 1000.0)
        }
        let fmtPlain = ISO8601DateFormatter()
        fmtPlain.formatOptions = [.withInternetDateTime]
        if let d = fmtPlain.date(from: s) {
            return Int64(d.timeIntervalSince1970 * 1000.0)
        }
        return nil
    }

    static func parseDouble(_ value: Any?) -> Double? {
        if let d = value as? Double { return d }
        if let n = value as? NSNumber { return n.doubleValue }
        if let s = value as? String { return Double(s.trimmingCharacters(in: .whitespacesAndNewlines)) }
        return nil
    }

    static func parseInt64(_ value: Any?) -> Int64? {
        if let i = value as? Int64 { return i }
        if let n = value as? NSNumber { return n.int64Value }
        if let s = value as? String { return Int64(s.trimmingCharacters(in: .whitespacesAndNewlines)) }
        return nil
    }

    private static func round2(_ v: Double) -> Double {
        (v * 100.0).rounded() / 100.0
    }

    private static func collapseSpaces(_ s: String?) -> String {
        guard let s else { return "" }
        return s.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
