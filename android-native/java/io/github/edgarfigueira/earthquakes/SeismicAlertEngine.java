package io.github.edgarfigueira.earthquakes;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Pure-Java native Android seismic alert engine shared by WorkManager (background)
 * and SeismicAlertsPlugin (foreground/manual checks).
 *
 * Fetches up to 4 agencies (USGS, IPMA, EMSC-CSEM, GeoNet), deduplicates across
 * agencies using geodesic + temporal thresholds (<= 60s, <= 50 km), applies the
 * user's minimum magnitude, agency, and global/radius zone filters, and posts
 * smart grouped notifications that deep-link straight to the epicenter on tap.
 */
public final class SeismicAlertEngine {

    private static final String TAG = "SeismicAlertEngine";
    private static final String PREFS_NAME = "atlas_seismic_alerts_v1";
    private static final String KEY_CONFIG = "config_json";
    private static final String KEY_SEEN = "seen_events_json";
    private static final String KEY_HISTORY = "alert_history_json";
    private static final String KEY_LAST_CHECK_MS = "last_check_ms";
    private static final String KEY_LAST_MATCH_COUNT = "last_match_count";
    private static final String KEY_LAST_ERROR = "last_error";

    public static final String CHANNEL_ID = "seismic_alerts_v1";
    public static final String ACTION_OPEN_ALERT = "io.github.edgarfigueira.earthquakes.ACTION_OPEN_ALERT";

    public static final String EXTRA_ALERT_ID = "alert_quake_id";
    public static final String EXTRA_ALERT_LAT = "alert_quake_lat";
    public static final String EXTRA_ALERT_LNG = "alert_quake_lng";
    public static final String EXTRA_ALERT_MAG = "alert_quake_mag";
    public static final String EXTRA_ALERT_DEPTH = "alert_quake_depth";
    public static final String EXTRA_ALERT_PLACE = "alert_quake_place";
    public static final String EXTRA_ALERT_TIME = "alert_quake_time";
    public static final String EXTRA_ALERT_SOURCE = "alert_quake_source";
    public static final String EXTRA_ALERT_URL = "alert_quake_url";
    public static final String EXTRA_ALERT_COUNT = "alert_match_count";

    private static final int NOTIF_ID_LIVE = 41001;
    private static final int NOTIF_ID_TEST = 41002;

    private static final String USER_AGENT =
            "AtlasSismicoApp/1.1 (+https://github.com/edgarfigueira/earthquakes-app)";
    private static final String USGS_HOUR_URL =
            "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson";
    private static final String USGS_DAY_URL =
            "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson";
    private static final String IPMA_AREA_7_URL =
            "https://api.ipma.pt/open-data/observation/seismic/7.json";
    private static final String IPMA_AREA_3_URL =
            "https://api.ipma.pt/open-data/observation/seismic/3.json";
    private static final String IPMA_PORTAL_URL =
            "https://www.ipma.pt/pt/geofisica/sismicidade/";
    private static final String EMSC_QUERY_URL =
            "https://www.seismicportal.eu/fdsnws/event/1/query";
    private static final String EMSC_PORTAL_BASE =
            "https://www.seismicportal.eu/event/?unid=";
    private static final String GEONET_URL =
            "https://api.geonet.org.nz/quake?MMI=2";
    private static final String GEONET_PORTAL_BASE =
            "https://www.geonet.org.nz/earthquake/";

    private static final long DEDUP_MAX_DT_MS = 60_000L;
    private static final double DEDUP_MAX_DIST_KM = 50.0;
    private static final long SEEN_RETENTION_MS = 48L * 60L * 60L * 1000L;
    private static final long HISTORY_RETENTION_MS = 7L * 24L * 60L * 60L * 1000L;
    private static final long MAX_EVENT_AGE_MS = 24L * 60L * 60L * 1000L;
    private static final int MAX_SEEN_ENTRIES = 650;
    private static final int MAX_HISTORY_ENTRIES = 50;

    private SeismicAlertEngine() {}

    public static final class Config {
        public boolean enabled = false;
        public double minMag = 4.0;
        public List<String> sources = new ArrayList<>();
        public String zoneMode = "global"; // "global" | "radius"
        public double radiusKm = 500.0;
        public Double zoneLat = null;
        public Double zoneLng = null;
        public String zoneLabel = "";
        public int intervalMinutes = 15;
        public String lang = "pt";

        public Config() {
            sources.add("usgs");
            sources.add("ipma");
            sources.add("emsc");
            sources.add("geonet");
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("enabled", enabled);
                obj.put("minMag", minMag);
                JSONArray arr = new JSONArray();
                for (String s : sources) arr.put(s);
                obj.put("sources", arr);
                obj.put("zoneMode", zoneMode);
                obj.put("radiusKm", radiusKm);
                obj.put("zoneLat", zoneLat != null ? zoneLat : JSONObject.NULL);
                obj.put("zoneLng", zoneLng != null ? zoneLng : JSONObject.NULL);
                obj.put("zoneLabel", zoneLabel != null ? zoneLabel : "");
                obj.put("intervalMinutes", intervalMinutes);
                obj.put("lang", lang != null ? lang : "pt");
            } catch (Exception ignored) {}
            return obj;
        }

        public static Config fromJson(JSONObject obj) {
            Config cfg = new Config();
            if (obj == null) return cfg;
            cfg.enabled = obj.optBoolean("enabled", false);
            double mm = obj.optDouble("minMag", 4.0);
            cfg.minMag = Double.isFinite(mm) ? Math.max(0.0, Math.min(9.5, mm)) : 4.0;

            JSONArray srcArr = obj.optJSONArray("sources");
            if (srcArr != null && srcArr.length() > 0) {
                List<String> parsed = new ArrayList<>();
                for (int i = 0; i < srcArr.length(); i++) {
                    String s = srcArr.optString(i, "").toLowerCase(Locale.ROOT).trim();
                    if (("usgs".equals(s) || "ipma".equals(s) || "emsc".equals(s) || "geonet".equals(s))
                            && !parsed.contains(s)) {
                        parsed.add(s);
                    }
                }
                if (!parsed.isEmpty()) cfg.sources = parsed;
            }

            String zm = obj.optString("zoneMode", "global");
            cfg.zoneMode = "radius".equals(zm) ? "radius" : "global";

            double r = obj.optDouble("radiusKm", 500.0);
            cfg.radiusKm = Double.isFinite(r) ? Math.max(25.0, Math.min(20000.0, r)) : 500.0;

            if (!obj.isNull("zoneLat") && !obj.isNull("zoneLng")) {
                double lat = obj.optDouble("zoneLat", Double.NaN);
                double lng = obj.optDouble("zoneLng", Double.NaN);
                if (Double.isFinite(lat) && Double.isFinite(lng)
                        && lat >= -90.0 && lat <= 90.0 && lng >= -180.0 && lng <= 180.0) {
                    cfg.zoneLat = lat;
                    cfg.zoneLng = lng;
                }
            }

            cfg.zoneLabel = obj.optString("zoneLabel", "").trim();

            int iv = obj.optInt("intervalMinutes", 15);
            cfg.intervalMinutes = Math.max(15, Math.min(240, iv));

            String lang = obj.optString("lang", "pt").toLowerCase(Locale.ROOT).trim();
            if (lang.length() >= 2) cfg.lang = lang.substring(0, 2);
            return cfg;
        }
    }

    public static final class QuakeEvent {
        public String id;
        public double lat;
        public double lng;
        public double mag;
        public Double depthKm;
        public String place;
        public long timeMs;
        public String primaryAgency;
        public List<String> sources = new ArrayList<>();
        public String url;
        public Double distanceKm; // optional distance to user's saved zone center

        public String sourceLabel() {
            if (sources == null || sources.isEmpty()) {
                return primaryAgency != null ? primaryAgency : "USGS";
            }
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < sources.size(); i++) {
                if (i > 0) sb.append("+");
                sb.append(sources.get(i));
            }
            return sb.toString();
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("id", id);
                obj.put("lat", lat);
                obj.put("lng", lng);
                obj.put("mag", mag);
                obj.put("depth", depthKm != null ? depthKm : JSONObject.NULL);
                obj.put("place", place != null ? place : "");
                obj.put("time", timeMs);
                obj.put("source", sourceLabel());
                obj.put("url", url != null ? url : "");
            } catch (Exception ignored) {}
            return obj;
        }
    }

    public static final class SeenEntry {
        public String id;
        public long timeMs;
        public double lat;
        public double lng;

        public SeenEntry(String id, long timeMs, double lat, double lng) {
            this.id = id;
            this.timeMs = timeMs;
            this.lat = lat;
            this.lng = lng;
        }
    }

    public static final class CheckResult {
        public long checkedAtMs;
        public int fetchedCount;
        public int newMatchCount;
        public QuakeEvent topEvent;
        public String error;
    }

    /* ---------- SharedPreferences Persistence ---------- */

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static Config loadConfig(Context ctx) {
        String raw = prefs(ctx).getString(KEY_CONFIG, null);
        if (raw == null || raw.isEmpty()) return new Config();
        try {
            return Config.fromJson(new JSONObject(raw));
        } catch (Exception e) {
            return new Config();
        }
    }

    public static void saveConfig(Context ctx, Config cfg) {
        prefs(ctx).edit().putString(KEY_CONFIG, cfg.toJson().toString()).apply();
    }

    public static long getLastCheckMs(Context ctx) {
        return prefs(ctx).getLong(KEY_LAST_CHECK_MS, 0L);
    }

    public static int getLastMatchCount(Context ctx) {
        return prefs(ctx).getInt(KEY_LAST_MATCH_COUNT, 0);
    }

    public static String getLastError(Context ctx) {
        return prefs(ctx).getString(KEY_LAST_ERROR, "");
    }

    public static List<SeenEntry> loadSeen(Context ctx) {
        String raw = prefs(ctx).getString(KEY_SEEN, null);
        List<SeenEntry> out = new ArrayList<>();
        if (raw == null || raw.isEmpty()) return out;
        long cutoff = System.currentTimeMillis() - SEEN_RETENTION_MS;
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                long t = o.optLong("t", 0L);
                if (t < cutoff) continue;
                String id = o.optString("id", "");
                double lat = o.optDouble("lat", Double.NaN);
                double lng = o.optDouble("lng", Double.NaN);
                if (!id.isEmpty() && Double.isFinite(lat) && Double.isFinite(lng)) {
                    out.add(new SeenEntry(id, t, lat, lng));
                }
            }
        } catch (Exception ignored) {}
        return out;
    }

    public static void saveSeen(Context ctx, List<SeenEntry> entries) {
        long cutoff = System.currentTimeMillis() - SEEN_RETENTION_MS;
        List<SeenEntry> pruned = new ArrayList<>();
        for (SeenEntry e : entries) {
            if (e != null && e.id != null && !e.id.isEmpty() && e.timeMs >= cutoff) {
                pruned.add(e);
            }
        }
        pruned.sort((a, b) -> Long.compare(b.timeMs, a.timeMs));
        if (pruned.size() > MAX_SEEN_ENTRIES) {
            pruned = pruned.subList(0, MAX_SEEN_ENTRIES);
        }
        JSONArray arr = new JSONArray();
        for (SeenEntry e : pruned) {
            try {
                JSONObject o = new JSONObject();
                o.put("id", e.id);
                o.put("t", e.timeMs);
                o.put("lat", e.lat);
                o.put("lng", e.lng);
                arr.put(o);
            } catch (Exception ignored) {}
        }
        prefs(ctx).edit().putString(KEY_SEEN, arr.toString()).apply();
    }

    public static void mergeSeenEntries(Context ctx, List<SeenEntry> incoming) {
        if (incoming == null || incoming.isEmpty()) return;
        List<SeenEntry> current = loadSeen(ctx);
        Set<String> ids = new HashSet<>();
        for (SeenEntry e : current) ids.add(e.id);
        for (SeenEntry inc : incoming) {
            if (inc == null || inc.id == null || inc.id.isEmpty()) continue;
            if (!ids.contains(inc.id)) {
                current.add(inc);
                ids.add(inc.id);
            }
        }
        saveSeen(ctx, current);
    }

    public static JSONArray loadHistoryJson(Context ctx) {
        JSONArray out = new JSONArray();
        String raw = prefs(ctx).getString(KEY_HISTORY, null);
        if (raw == null || raw.isEmpty()) return out;
        long cutoff = System.currentTimeMillis() - HISTORY_RETENTION_MS;
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                long alertedAt = o.optLong("alertedAt", o.optLong("time", 0L));
                if (alertedAt < cutoff) continue;
                out.put(o);
                if (out.length() >= MAX_HISTORY_ENTRIES) break;
            }
        } catch (Exception ignored) {}
        return out;
    }

    public static void recordHistory(Context ctx, List<QuakeEvent> events, boolean isTest) {
        if (events == null || events.isEmpty()) return;
        long now = System.currentTimeMillis();
        long cutoff = now - HISTORY_RETENTION_MS;

        List<JSONObject> merged = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();

        for (int i = 0; i < events.size(); i++) {
            QuakeEvent q = events.get(i);
            if (q == null || q.id == null || q.id.isEmpty()) continue;
            if (seenIds.contains(q.id)) continue;
            seenIds.add(q.id);
            long alertedAt = now + (events.size() - i);
            JSONObject obj = q.toJson();
            try {
                if (q.distanceKm != null) {
                    obj.put("distanceKm", Math.round(q.distanceKm));
                }
                obj.put("alertedAt", alertedAt);
                obj.put("isTest", isTest);
            } catch (Exception ignored) {}
            merged.add(obj);
        }

        JSONArray existing = loadHistoryJson(ctx);
        for (int i = 0; i < existing.length(); i++) {
            JSONObject o = existing.optJSONObject(i);
            if (o == null) continue;
            String id = o.optString("id", "");
            long alertedAt = o.optLong("alertedAt", o.optLong("time", 0L));
            if (id.isEmpty() || alertedAt < cutoff || seenIds.contains(id)) continue;
            seenIds.add(id);
            merged.add(o);
            if (merged.size() >= MAX_HISTORY_ENTRIES) break;
        }

        JSONArray arr = new JSONArray();
        for (int i = 0; i < Math.min(MAX_HISTORY_ENTRIES, merged.size()); i++) {
            arr.put(merged.get(i));
        }
        prefs(ctx).edit().putString(KEY_HISTORY, arr.toString()).apply();
    }

    public static void clearHistory(Context ctx) {
        prefs(ctx).edit().remove(KEY_HISTORY).apply();
    }

    /* ---------- Notification Permissions & Channel ---------- */

    public static boolean canPostNotifications(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
    }

    public static void ensureNotificationChannel(Context ctx, String lang) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                trChannelName(lang),
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription(trChannelDesc(lang));
        channel.enableVibration(true);
        nm.createNotificationChannel(channel);
    }

    /* ---------- Core Check Pipeline ---------- */

    public static CheckResult runCheck(Context ctx, boolean baselineOnly) {
        CheckResult res = new CheckResult();
        res.checkedAtMs = System.currentTimeMillis();

        Config cfg = loadConfig(ctx);
        long lastCheckMs = getLastCheckMs(ctx);
        boolean useDayUsgs = baselineOnly
                || lastCheckMs <= 0L
                || (res.checkedAtMs - lastCheckMs) > 50L * 60L * 1000L;

        long lookbackStartMs = baselineOnly
                ? res.checkedAtMs - MAX_EVENT_AGE_MS
                : Math.max(res.checkedAtMs - MAX_EVENT_AGE_MS,
                           (lastCheckMs > 0L ? lastCheckMs : res.checkedAtMs - 30L * 60L * 1000L) - 10L * 60L * 1000L);

        List<QuakeEvent> allEvents;
        try {
            allEvents = fetchAndMergeFeeds(cfg, useDayUsgs, lookbackStartMs, res.checkedAtMs);
        } catch (Exception e) {
            res.error = e.getMessage() != null ? e.getMessage() : "Network error";
            prefs(ctx).edit()
                    .putLong(KEY_LAST_CHECK_MS, res.checkedAtMs)
                    .putString(KEY_LAST_ERROR, res.error)
                    .apply();
            return res;
        }

        res.fetchedCount = allEvents.size();

        List<SeenEntry> seen = loadSeen(ctx);
        boolean firstRunWithoutBaseline = baselineOnly || (seen.isEmpty() && lastCheckMs <= 0L);

        if (firstRunWithoutBaseline) {
            List<SeenEntry> seed = new ArrayList<>();
            for (QuakeEvent q : allEvents) {
                seed.add(new SeenEntry(q.id, q.timeMs, q.lat, q.lng));
            }
            mergeSeenEntries(ctx, seed);
            prefs(ctx).edit()
                    .putLong(KEY_LAST_CHECK_MS, res.checkedAtMs)
                    .putInt(KEY_LAST_MATCH_COUNT, 0)
                    .putString(KEY_LAST_ERROR, "")
                    .apply();
            return res;
        }

        List<QuakeEvent> matches = filterNewMatches(allEvents, cfg, seen, res.checkedAtMs);
        res.newMatchCount = matches.size();

        // Mark all freshly observed events (within window) as seen so future cycles only alert once
        List<SeenEntry> newlySeen = new ArrayList<>();
        for (QuakeEvent q : allEvents) {
            newlySeen.add(new SeenEntry(q.id, q.timeMs, q.lat, q.lng));
        }
        mergeSeenEntries(ctx, newlySeen);

        prefs(ctx).edit()
                .putLong(KEY_LAST_CHECK_MS, res.checkedAtMs)
                .putInt(KEY_LAST_MATCH_COUNT, matches.size())
                .putString(KEY_LAST_ERROR, "")
                .apply();

        if (!matches.isEmpty()) {
            sortMatchesForHeadline(matches);
            res.topEvent = matches.get(0);
            if (canPostNotifications(ctx)) {
                postSmartNotification(ctx, matches, cfg, false);
            }
        }

        return res;
    }

    public static List<QuakeEvent> filterNewMatches(
            List<QuakeEvent> candidates,
            Config cfg,
            List<SeenEntry> seen,
            long nowMs
    ) {
        List<QuakeEvent> out = new ArrayList<>();
        long oldestAllowedMs = nowMs - MAX_EVENT_AGE_MS;
        boolean hasRadius = "radius".equals(cfg.zoneMode)
                && cfg.zoneLat != null && cfg.zoneLng != null;

        for (QuakeEvent q : candidates) {
            if (q == null) continue;
            if (q.timeMs < oldestAllowedMs) continue;
            if (cfg.minMag > 0.0 && q.mag < cfg.minMag - 1e-6) continue;

            if (cfg.zoneLat != null && cfg.zoneLng != null) {
                q.distanceKm = haversineKm(cfg.zoneLat, cfg.zoneLng, q.lat, q.lng);
            } else {
                q.distanceKm = null;
            }

            if (hasRadius && (q.distanceKm == null || q.distanceKm > cfg.radiusKm)) {
                continue;
            }

            if (isAlreadySeen(q, seen)) continue;
            out.add(q);
        }
        return out;
    }

    private static boolean isAlreadySeen(QuakeEvent q, List<SeenEntry> seen) {
        for (SeenEntry s : seen) {
            if (s.id.equals(q.id)) return true;
            long dt = Math.abs(s.timeMs - q.timeMs);
            if (dt <= DEDUP_MAX_DT_MS
                    && Math.abs(s.lat - q.lat) <= 1.0
                    && Math.abs(s.lng - q.lng) <= 1.2
                    && haversineKm(s.lat, s.lng, q.lat, q.lng) <= DEDUP_MAX_DIST_KM) {
                return true;
            }
        }
        return false;
    }

    public static void sortMatchesForHeadline(List<QuakeEvent> matches) {
        Collections.sort(matches, new Comparator<QuakeEvent>() {
            @Override
            public int compare(QuakeEvent a, QuakeEvent b) {
                int magCmp = Double.compare(b.mag, a.mag);
                if (magCmp != 0) return magCmp;
                return Long.compare(b.timeMs, a.timeMs);
            }
        });
    }

    /* ---------- Multi-Agency Fetch & Spatio-Temporal Deduplication ---------- */

    private static List<QuakeEvent> fetchAndMergeFeeds(
            Config cfg,
            boolean useDayUsgs,
            long lookbackStartMs,
            long nowMs
    ) throws Exception {
        Set<String> wanted = new HashSet<>(cfg.sources);
        if (wanted.isEmpty()) {
            wanted.add("usgs");
            wanted.add("ipma");
            wanted.add("emsc");
            wanted.add("geonet");
        }

        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            Future<List<QuakeEvent>> fUsgs = wanted.contains("usgs")
                    ? pool.submit(() -> fetchUsgs(useDayUsgs))
                    : null;
            Future<List<QuakeEvent>> fIpma = wanted.contains("ipma")
                    ? pool.submit(SeismicAlertEngine::fetchIpma)
                    : null;
            Future<List<QuakeEvent>> fEmsc = wanted.contains("emsc")
                    ? pool.submit(() -> fetchEmsc(lookbackStartMs))
                    : null;
            Future<List<QuakeEvent>> fGeoNet = wanted.contains("geonet")
                    ? pool.submit(SeismicAlertEngine::fetchGeoNet)
                    : null;

            List<QuakeEvent> usgs = new ArrayList<>();
            List<QuakeEvent> ipma = new ArrayList<>();
            List<QuakeEvent> emsc = new ArrayList<>();
            List<QuakeEvent> geonet = new ArrayList<>();
            int succeeded = 0;
            Exception lastErr = null;

            if (fUsgs != null) {
                try { usgs = fUsgs.get(); succeeded++; }
                catch (Exception e) { lastErr = e; Log.w(TAG, "USGS fetch failed", e); }
            }
            if (fIpma != null) {
                try { ipma = fIpma.get(); succeeded++; }
                catch (Exception e) { lastErr = e; Log.w(TAG, "IPMA fetch failed", e); }
            }
            if (fEmsc != null) {
                try { emsc = fEmsc.get(); succeeded++; }
                catch (Exception e) { lastErr = e; Log.w(TAG, "EMSC fetch failed", e); }
            }
            if (fGeoNet != null) {
                try { geonet = fGeoNet.get(); succeeded++; }
                catch (Exception e) { lastErr = e; Log.w(TAG, "GeoNet fetch failed", e); }
            }

            if (succeeded == 0) {
                throw lastErr != null ? lastErr : new Exception("All seismic feeds unreachable");
            }

            long cutoff = nowMs - MAX_EVENT_AGE_MS;
            usgs = filterByAge(usgs, cutoff);
            ipma = filterByAge(ipma, cutoff);
            emsc = filterByAge(emsc, cutoff);
            geonet = filterByAge(geonet, cutoff);

            List<QuakeEvent> acc = usgs;
            acc = mergeTwoLists(acc, ipma);
            acc = mergeTwoLists(acc, emsc);
            acc = mergeTwoLists(acc, geonet);
            return acc;
        } finally {
            pool.shutdownNow();
        }
    }

    private static List<QuakeEvent> filterByAge(List<QuakeEvent> list, long cutoffMs) {
        List<QuakeEvent> out = new ArrayList<>();
        for (QuakeEvent q : list) {
            if (q != null && q.timeMs >= cutoffMs) out.add(q);
        }
        return out;
    }

    private static List<QuakeEvent> fetchUsgs(boolean useDay) throws Exception {
        String body = httpGet(useDay ? USGS_DAY_URL : USGS_HOUR_URL, null);
        JSONObject root = new JSONObject(body);
        JSONArray features = root.optJSONArray("features");
        List<QuakeEvent> out = new ArrayList<>();
        if (features == null) return out;
        for (int i = 0; i < features.length(); i++) {
            JSONObject f = features.optJSONObject(i);
            if (f == null) continue;
            JSONObject geom = f.optJSONObject("geometry");
            JSONObject props = f.optJSONObject("properties");
            if (geom == null || props == null) continue;
            JSONArray coords = geom.optJSONArray("coordinates");
            if (coords == null || coords.length() < 2) continue;
            double lng = coords.optDouble(0, Double.NaN);
            double lat = coords.optDouble(1, Double.NaN);
            double mag = props.optDouble("mag", Double.NaN);
            long time = props.optLong("time", -1L);
            if (!Double.isFinite(lat) || !Double.isFinite(lng) || !Double.isFinite(mag) || time <= 0L) {
                continue;
            }
            QuakeEvent q = new QuakeEvent();
            q.id = f.optString("id", "usgs-" + time);
            q.lat = lat;
            q.lng = lng;
            q.mag = round2(mag);
            double d = coords.length() > 2 ? coords.optDouble(2, Double.NaN) : Double.NaN;
            q.depthKm = Double.isFinite(d) && d >= 0 ? d : null;
            q.place = collapseSpaces(props.optString("place", "USGS Event"));
            q.timeMs = time;
            q.primaryAgency = "USGS";
            q.sources.add("USGS");
            q.url = props.optString("url", "https://earthquake.usgs.gov/");
            out.add(q);
        }
        return out;
    }

    private static List<QuakeEvent> fetchIpma() throws Exception {
        List<QuakeEvent> combined = new ArrayList<>();
        int ok = 0;
        Exception lastErr = null;
        String[] urls = { IPMA_AREA_7_URL, IPMA_AREA_3_URL };
        int[] areaIds = { 7, 3 };
        for (int idx = 0; idx < urls.length; idx++) {
            try {
                String body = httpGet(urls[idx], null);
                JSONObject root = new JSONObject(body);
                int idArea = root.optInt("idArea", areaIds[idx]);
                JSONArray rows = root.optJSONArray("data");
                if (rows != null) {
                    for (int i = 0; i < rows.length(); i++) {
                        JSONObject row = rows.optJSONObject(i);
                        if (row == null) continue;
                        double lat = parseDoubleSafe(row.opt("lat"));
                        double lng = parseDoubleSafe(row.opt("lon"));
                        double mag = parseDoubleSafe(row.opt("magnitud"));
                        long time = parseIsoUtcMs(row.optString("time", ""));
                        if (!Double.isFinite(lat) || !Double.isFinite(lng)
                                || !Double.isFinite(mag) || mag <= -90.0 || time <= 0L) {
                            continue;
                        }
                        QuakeEvent q = new QuakeEvent();
                        String sismoId = collapseSpaces(row.optString("sismoId", ""));
                        q.id = !sismoId.isEmpty()
                                ? "ipma-" + sismoId
                                : String.format(Locale.US, "ipma-%d-%d-%.3f-%.3f", idArea, time, lat, lng);
                        q.lat = lat;
                        q.lng = lng;
                        q.mag = round2(mag);
                        double d = parseDoubleSafe(row.opt("depth"));
                        q.depthKm = Double.isFinite(d) && d >= 0 ? d : null;
                        String obsRegion = collapseSpaces(row.optString("obsRegion", ""));
                        String local = collapseSpaces(row.optString("local", ""));
                        q.place = !local.isEmpty() ? local : (!obsRegion.isEmpty() ? obsRegion : "Portugal (IPMA)");
                        q.timeMs = time;
                        q.primaryAgency = "IPMA";
                        q.sources.add("IPMA");
                        q.url = IPMA_PORTAL_URL;
                        combined.add(q);
                    }
                }
                ok++;
            } catch (Exception e) {
                lastErr = e;
            }
        }
        if (ok == 0) {
            throw lastErr != null ? lastErr : new Exception("IPMA unreachable");
        }
        // Internal IPMA dedup across area 7 & area 3 (<= 15s, <= 25km)
        List<QuakeEvent> kept = new ArrayList<>();
        for (QuakeEvent cand : combined) {
            boolean dup = false;
            for (QuakeEvent ex : kept) {
                if (ex.id.equals(cand.id)) { dup = true; break; }
                if (Math.abs(ex.timeMs - cand.timeMs) <= 15_000L
                        && haversineKm(cand.lat, cand.lng, ex.lat, ex.lng) <= 25.0) {
                    dup = true;
                    break;
                }
            }
            if (!dup) kept.add(cand);
        }
        return kept;
    }

    private static List<QuakeEvent> fetchEmsc(long lookbackStartMs) throws Exception {
        String iso = DateTimeFormatter.ISO_INSTANT.format(Instant.ofEpochMilli(lookbackStartMs));
        String url = EMSC_QUERY_URL + "?format=json&starttime="
                + URLEncoder.encode(iso, "UTF-8") + "&limit=400";
        String body = httpGet(url, null);
        if (body == null || body.trim().isEmpty()) return new ArrayList<>();
        JSONObject root = new JSONObject(body);
        JSONArray features = root.optJSONArray("features");
        List<QuakeEvent> out = new ArrayList<>();
        if (features == null) return out;
        for (int i = 0; i < features.length(); i++) {
            JSONObject f = features.optJSONObject(i);
            if (f == null) continue;
            JSONObject props = f.optJSONObject("properties");
            JSONObject geom = f.optJSONObject("geometry");
            if (props == null) continue;
            JSONArray coords = geom != null ? geom.optJSONArray("coordinates") : null;
            double lng = coords != null && coords.length() > 0
                    ? coords.optDouble(0, parseDoubleSafe(props.opt("lon")))
                    : parseDoubleSafe(props.opt("lon"));
            double lat = coords != null && coords.length() > 1
                    ? coords.optDouble(1, parseDoubleSafe(props.opt("lat")))
                    : parseDoubleSafe(props.opt("lat"));
            double mag = parseDoubleSafe(props.opt("mag"));
            long time = parseIsoUtcMs(props.optString("time", ""));
            if (!Double.isFinite(lat) || !Double.isFinite(lng) || !Double.isFinite(mag) || time <= 0L) {
                continue;
            }
            String unid = collapseSpaces(props.optString("unid", f.optString("id", "")));
            if (unid.isEmpty()) {
                unid = String.format(Locale.US, "%d-%.2f-%.2f", time, lat, lng);
            }
            QuakeEvent q = new QuakeEvent();
            q.id = "emsc-" + unid;
            q.lat = lat;
            q.lng = lng;
            q.mag = round2(mag);
            double d = parseDoubleSafe(props.opt("depth"));
            if (!Double.isFinite(d) && coords != null && coords.length() > 2) {
                d = Math.abs(coords.optDouble(2, Double.NaN));
            }
            q.depthKm = Double.isFinite(d) && d >= 0 ? d : null;
            String region = collapseSpaces(props.optString("flynn_region", ""));
            q.place = !region.isEmpty() ? region : "EMSC Event";
            q.timeMs = time;
            q.primaryAgency = "EMSC";
            q.sources.add("EMSC");
            q.url = EMSC_PORTAL_BASE + URLEncoder.encode(unid, "UTF-8");
            out.add(q);
        }
        return out;
    }

    private static List<QuakeEvent> fetchGeoNet() throws Exception {
        String body = httpGet(GEONET_URL, "application/vnd.geo+json;version=2");
        JSONObject root = new JSONObject(body);
        JSONArray features = root.optJSONArray("features");
        List<QuakeEvent> out = new ArrayList<>();
        if (features == null) return out;
        for (int i = 0; i < features.length(); i++) {
            JSONObject f = features.optJSONObject(i);
            if (f == null) continue;
            JSONObject props = f.optJSONObject("properties");
            JSONObject geom = f.optJSONObject("geometry");
            if (props == null || geom == null) continue;
            JSONArray coords = geom.optJSONArray("coordinates");
            if (coords == null || coords.length() < 2) continue;
            double lng = coords.optDouble(0, Double.NaN);
            double lat = coords.optDouble(1, Double.NaN);
            double mag = parseDoubleSafe(props.opt("magnitude"));
            long time = parseIsoUtcMs(props.optString("time", ""));
            if (!Double.isFinite(lat) || !Double.isFinite(lng) || !Double.isFinite(mag) || time <= 0L) {
                continue;
            }
            String publicId = collapseSpaces(props.optString("publicID", ""));
            if (publicId.isEmpty()) publicId = "gn-" + time;
            QuakeEvent q = new QuakeEvent();
            q.id = "geonet-" + publicId;
            q.lat = lat;
            q.lng = lng;
            q.mag = round2(mag);
            double d = parseDoubleSafe(props.opt("depth"));
            q.depthKm = Double.isFinite(d) && d >= 0 ? d : null;
            String loc = collapseSpaces(props.optString("locality", ""));
            q.place = !loc.isEmpty() ? loc : "New Zealand (GeoNet)";
            q.timeMs = time;
            q.primaryAgency = "GeoNet";
            q.sources.add("GeoNet");
            q.url = GEONET_PORTAL_BASE + URLEncoder.encode(publicId, "UTF-8");
            out.add(q);
        }
        return out;
    }

    private static int agencyPriority(String agency, double lat, double lng) {
        if (lat >= 28.0 && lat <= 45.0 && lng >= -36.0 && lng <= -4.0) {
            if ("IPMA".equals(agency)) return 4;
            if ("EMSC".equals(agency)) return 3;
            if ("USGS".equals(agency)) return 2;
            return 1;
        }
        if (lat >= -50.0 && lat <= -32.0 && lng >= 163.0 && lng <= 180.0) {
            if ("GeoNet".equals(agency)) return 4;
            if ("USGS".equals(agency)) return 3;
            if ("EMSC".equals(agency)) return 2;
            return 1;
        }
        if ("USGS".equals(agency)) return 4;
        if ("EMSC".equals(agency)) return 3;
        if ("IPMA".equals(agency)) return 2;
        return 1;
    }

    private static List<QuakeEvent> mergeTwoLists(List<QuakeEvent> base, List<QuakeEvent> incoming) {
        if (incoming.isEmpty()) return new ArrayList<>(base);
        if (base.isEmpty()) return new ArrayList<>(incoming);

        List<QuakeEvent> result = new ArrayList<>(base);
        for (QuakeEvent inc : incoming) {
            int bestIdx = -1;
            double bestScore = Double.MAX_VALUE;
            for (int j = 0; j < result.size(); j++) {
                QuakeEvent b = result.get(j);
                long dt = Math.abs(inc.timeMs - b.timeMs);
                if (dt > DEDUP_MAX_DT_MS) continue;
                if (Math.abs(inc.lat - b.lat) > 1.0 || Math.abs(inc.lng - b.lng) > 1.2) continue;
                double dist = haversineKm(inc.lat, inc.lng, b.lat, b.lng);
                if (dist <= DEDUP_MAX_DIST_KM) {
                    double score = Math.pow(dt / (double) DEDUP_MAX_DT_MS, 2.0)
                            + Math.pow(dist / DEDUP_MAX_DIST_KM, 2.0);
                    if (score < bestScore) {
                        bestScore = score;
                        bestIdx = j;
                    }
                }
            }
            if (bestIdx >= 0) {
                QuakeEvent existing = result.get(bestIdx);
                int pExist = agencyPriority(existing.primaryAgency, existing.lat, existing.lng);
                int pInc = agencyPriority(inc.primaryAgency, inc.lat, inc.lng);
                QuakeEvent primary = pExist >= pInc ? existing : inc;
                QuakeEvent secondary = pExist >= pInc ? inc : existing;
                Set<String> mergedSrc = new LinkedHashSet<>();
                mergedSrc.addAll(primary.sources);
                mergedSrc.addAll(secondary.sources);
                primary.sources = new ArrayList<>(mergedSrc);
                if (primary.depthKm == null) primary.depthKm = secondary.depthKm;
                result.set(bestIdx, primary);
            } else {
                result.add(inc);
            }
        }
        return result;
    }

    /* ---------- Smart Grouped Notification Builder ---------- */

    public static void postSmartNotification(
            Context ctx,
            List<QuakeEvent> matches,
            Config cfg,
            boolean isTest
    ) {
        if (matches == null || matches.isEmpty()) return;
        if (!canPostNotifications(ctx)) return;

        String lang = cfg != null && cfg.lang != null ? cfg.lang : "pt";
        ensureNotificationChannel(ctx, lang);

        List<QuakeEvent> sorted = new ArrayList<>(matches);
        sortMatchesForHeadline(sorted);
        recordHistory(ctx, sorted, isTest);
        QuakeEvent primary = sorted.get(0);

        String title;
        String shortBody;
        String expandedBody;

        if (sorted.size() == 1) {
            String magStr = String.format(Locale.US, "M %.1f", primary.mag);
            String prefix = isTest ? trTestPrefix(lang) + " · " : "";
            title = prefix + magStr + " · " + safePlace(primary.place);
            shortBody = formatEventMeta(primary, lang);
            expandedBody = shortBody;
        } else {
            String magStr = String.format(Locale.US, "M %.1f", primary.mag);
            String prefix = isTest ? trTestPrefix(lang) + " · " : "";
            title = prefix + trGroupTitle(lang, sorted.size(), magStr);
            shortBody = String.format(
                    Locale.US,
                    "%s · %s (%s) · %s",
                    magStr,
                    safePlace(primary.place),
                    primary.sourceLabel(),
                    trMoreCount(lang, sorted.size() - 1)
            );
            StringBuilder sb = new StringBuilder();
            int limit = Math.min(5, sorted.size());
            for (int i = 0; i < limit; i++) {
                QuakeEvent q = sorted.get(i);
                if (i > 0) sb.append('\n');
                sb.append("• ")
                  .append(String.format(Locale.US, "M %.1f", q.mag))
                  .append(" · ")
                  .append(safePlace(q.place))
                  .append(" (")
                  .append(q.sourceLabel())
                  .append(")");
                if (q.distanceKm != null) {
                    sb.append(" · ").append(Math.round(q.distanceKm)).append(" km");
                }
            }
            if (sorted.size() > limit) {
                sb.append('\n').append(trMoreCount(lang, sorted.size() - limit));
            }
            expandedBody = sb.toString();
        }

        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setAction(ACTION_OPEN_ALERT);
        intent.setData(Uri.parse("atlassismico://alert/" + Uri.encode(primary.id) + "?t=" + System.currentTimeMillis()));
        intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(EXTRA_ALERT_ID, primary.id);
        intent.putExtra(EXTRA_ALERT_LAT, primary.lat);
        intent.putExtra(EXTRA_ALERT_LNG, primary.lng);
        intent.putExtra(EXTRA_ALERT_MAG, primary.mag);
        if (primary.depthKm != null) {
            intent.putExtra(EXTRA_ALERT_DEPTH, primary.depthKm);
        }
        intent.putExtra(EXTRA_ALERT_PLACE, safePlace(primary.place));
        intent.putExtra(EXTRA_ALERT_TIME, primary.timeMs);
        intent.putExtra(EXTRA_ALERT_SOURCE, primary.sourceLabel());
        intent.putExtra(EXTRA_ALERT_URL, primary.url != null ? primary.url : "");
        intent.putExtra(EXTRA_ALERT_COUNT, sorted.size());

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentIntent = PendingIntent.getActivity(
                ctx,
                isTest ? NOTIF_ID_TEST : NOTIF_ID_LIVE,
                intent,
                piFlags
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_seismic)
                .setContentTitle(title)
                .setContentText(shortBody)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(expandedBody))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .setAutoCancel(true)
                .setWhen(primary.timeMs > 0L ? primary.timeMs : System.currentTimeMillis())
                .setShowWhen(true)
                .setColor(0xFFEA580C)
                .setContentIntent(contentIntent);

        try {
            NotificationManagerCompat.from(ctx).notify(
                    isTest ? NOTIF_ID_TEST : NOTIF_ID_LIVE,
                    builder.build()
            );
        } catch (SecurityException se) {
            Log.w(TAG, "Notification permission denied while posting", se);
        }
    }

    private static String formatEventMeta(QuakeEvent q, String lang) {
        StringBuilder sb = new StringBuilder();
        sb.append(q.sourceLabel());
        if (q.depthKm != null) {
            sb.append(" · ").append(trDepthShort(lang)).append(" ")
              .append(String.format(Locale.US, "%.0f km", q.depthKm));
        }
        if (q.distanceKm != null) {
            sb.append(" · ").append(trDistanceShort(lang, Math.round(q.distanceKm)));
        }
        return sb.toString();
    }

    private static String safePlace(String place) {
        if (place == null || place.trim().isEmpty()) return "Epicenter";
        return place.trim();
    }

    /* ---------- 8-Language Localized Notification Strings ---------- */

    private static String trChannelName(String lang) {
        switch (lang) {
            case "en": return "Seismic Alerts";
            case "es": return "Alertas sísmicas";
            case "de": return "Erdbebenwarnungen";
            case "fr": return "Alertes sismiques";
            case "it": return "Avvisi sismici";
            case "no": return "Jordskjelvvarsler";
            case "zh": return "地震警报";
            default:   return "Alertas sísmicos";
        }
    }

    private static String trChannelDesc(String lang) {
        switch (lang) {
            case "en": return "Notifications for new earthquakes matching your alert filters";
            case "es": return "Notificaciones de nuevos terremotos según tus filtros";
            case "de": return "Benachrichtigungen für neue Erdbeben gemäß deinen Filtern";
            case "fr": return "Notifications des nouveaux séismes selon vos filtres";
            case "it": return "Notifiche per nuovi terremoti secondo i tuoi filtri";
            case "no": return "Varsler om nye jordskjelv som samsvarer med filtrene dine";
            case "zh": return "符合筛选条件的新地震通知";
            default:   return "Notificações de novos sismos de acordo com os teus filtros";
        }
    }

    private static String trTestPrefix(String lang) {
        switch (lang) {
            case "en": return "Test";
            case "es": return "Prueba";
            case "de": return "Test";
            case "fr": return "Test";
            case "it": return "Test";
            case "no": return "Test";
            case "zh": return "测试";
            default:   return "Teste";
        }
    }

    private static String trGroupTitle(String lang, int count, String maxMag) {
        switch (lang) {
            case "en": return count + " new earthquakes (max " + maxMag + ")";
            case "es": return count + " nuevos sismos (máx. " + maxMag + ")";
            case "de": return count + " neue Erdbeben (max. " + maxMag + ")";
            case "fr": return count + " nouveaux séismes (max. " + maxMag + ")";
            case "it": return count + " nuovi terremoti (max " + maxMag + ")";
            case "no": return count + " nye jordskjelv (maks " + maxMag + ")";
            case "zh": return count + " 次新地震（最大 " + maxMag + "）";
            default:   return count + " novos sismos (máx. " + maxMag + ")";
        }
    }

    private static String trMoreCount(String lang, int extra) {
        switch (lang) {
            case "en": return "+" + extra + " more";
            case "es": return "+" + extra + " más";
            case "de": return "+" + extra + " weitere";
            case "fr": return "+" + extra + " autres";
            case "it": return "+" + extra + " altri";
            case "no": return "+" + extra + " flere";
            case "zh": return "另有 " + extra + " 次";
            default:   return "+" + extra + " outros";
        }
    }

    private static String trDepthShort(String lang) {
        switch (lang) {
            case "en": return "Depth";
            case "es": return "Prof.";
            case "de": return "Tiefe";
            case "fr": return "Prof.";
            case "it": return "Prof.";
            case "no": return "Dybde";
            case "zh": return "深度";
            default:   return "Prof.";
        }
    }

    private static String trDistanceShort(String lang, long km) {
        switch (lang) {
            case "en": return km + " km away";
            case "es": return "a " + km + " km";
            case "de": return km + " km entfernt";
            case "fr": return "à " + km + " km";
            case "it": return "a " + km + " km";
            case "no": return km + " km unna";
            case "zh": return "距此 " + km + " km";
            default:   return "a " + km + " km";
        }
    }

    /* ---------- HTTP & Math Utilities ---------- */

    private static String httpGet(String urlStr, String acceptHeader) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(12_000);
            conn.setReadTimeout(15_000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setRequestProperty("Accept", acceptHeader != null ? acceptHeader : "application/json");

            int code = conn.getResponseCode();
            if (code == 204) return "";
            if (code < 200 || code >= 300) {
                throw new Exception("HTTP " + code + " for " + urlStr);
            }
            InputStream is = conn.getInputStream();
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                char[] buf = new char[4096];
                int n;
                while ((n = br.read(buf)) != -1) {
                    sb.append(buf, 0, n);
                }
            }
            return sb.toString();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    public static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2.0) * Math.sin(dLat / 2.0)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2.0) * Math.sin(dLon / 2.0);
        double c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0.0, 1.0 - a)));
        return r * c;
    }

    private static long parseIsoUtcMs(String raw) {
        if (raw == null) return -1L;
        String s = raw.trim();
        if (s.isEmpty()) return -1L;
        try {
            if (!s.endsWith("Z") && !s.matches(".*[+-]\\d{2}:?\\d{2}$")) {
                s = s + "Z";
            }
            return OffsetDateTime.parse(s).toInstant().toEpochMilli();
        } catch (Exception e) {
            try {
                return Instant.parse(s).toEpochMilli();
            } catch (Exception ignored) {
                return -1L;
            }
        }
    }

    private static double parseDoubleSafe(Object val) {
        if (val == null || val == JSONObject.NULL) return Double.NaN;
        if (val instanceof Number) return ((Number) val).doubleValue();
        try {
            String s = String.valueOf(val).trim();
            if (s.isEmpty()) return Double.NaN;
            return Double.parseDouble(s);
        } catch (Exception e) {
            return Double.NaN;
        }
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static String collapseSpaces(String s) {
        if (s == null) return "";
        return s.replaceAll("\\s+", " ").trim();
    }
}
