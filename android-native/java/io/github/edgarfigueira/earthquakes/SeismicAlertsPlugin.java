package io.github.edgarfigueira.earthquakes;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Capacitor 8 native plugin bridging the web UI with Android WorkManager
 * background seismic polling, Android 13+ notification permissions, and
 * tap-to-epicenter deep linking.
 */
@CapacitorPlugin(
        name = "SeismicAlerts",
        permissions = {
                @Permission(
                        alias = "notifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                )
        }
)
public class SeismicAlertsPlugin extends Plugin {

    private static final String UNIQUE_WORK_NAME = "atlas_seismic_alerts_periodic";

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private JSObject pendingTap = null;

    @Override
    public void load() {
        super.load();
        SeismicAlertEngine.Config cfg = SeismicAlertEngine.loadConfig(getContext());
        SeismicAlertEngine.ensureNotificationChannel(getContext(), cfg.lang);
        if (getActivity() != null && getActivity().getIntent() != null) {
            inspectIntentForAlertTap(getActivity().getIntent());
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        inspectIntentForAlertTap(intent);
    }

    private void inspectIntentForAlertTap(Intent intent) {
        if (intent == null) return;
        String id = intent.getStringExtra(SeismicAlertEngine.EXTRA_ALERT_ID);
        if (id == null || id.isEmpty()) return;

        JSObject payload = new JSObject();
        payload.put("id", id);
        payload.put("lat", intent.getDoubleExtra(SeismicAlertEngine.EXTRA_ALERT_LAT, 0.0));
        payload.put("lng", intent.getDoubleExtra(SeismicAlertEngine.EXTRA_ALERT_LNG, 0.0));
        payload.put("mag", intent.getDoubleExtra(SeismicAlertEngine.EXTRA_ALERT_MAG, 0.0));
        if (intent.hasExtra(SeismicAlertEngine.EXTRA_ALERT_DEPTH)) {
            payload.put("depth", intent.getDoubleExtra(SeismicAlertEngine.EXTRA_ALERT_DEPTH, 10.0));
        }
        payload.put("place", intent.getStringExtra(SeismicAlertEngine.EXTRA_ALERT_PLACE));
        payload.put("time", intent.getLongExtra(SeismicAlertEngine.EXTRA_ALERT_TIME, System.currentTimeMillis()));
        payload.put("source", intent.getStringExtra(SeismicAlertEngine.EXTRA_ALERT_SOURCE));
        payload.put("url", intent.getStringExtra(SeismicAlertEngine.EXTRA_ALERT_URL));
        payload.put("alertCount", intent.getIntExtra(SeismicAlertEngine.EXTRA_ALERT_COUNT, 1));

        // Clear extra so config changes/rotations never replay the tap
        intent.removeExtra(SeismicAlertEngine.EXTRA_ALERT_ID);

        pendingTap = payload;
        notifyListeners("alertTapped", payload, true);
    }

    private String resolvePermissionString() {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return SeismicAlertEngine.canPostNotifications(ctx) ? "granted" : "denied";
        }
        PermissionState state = getPermissionState("notifications");
        if (state == PermissionState.GRANTED && SeismicAlertEngine.canPostNotifications(ctx)) {
            return "granted";
        }
        if (state == PermissionState.DENIED) {
            return "denied";
        }
        return "prompt";
    }

    private JSObject buildStatusObject() {
        Context ctx = getContext();
        SeismicAlertEngine.Config cfg = SeismicAlertEngine.loadConfig(ctx);
        JSObject out = new JSObject();
        out.put("supported", true);
        out.put("permission", resolvePermissionString());
        try {
            out.put("config", JSObject.fromJSONObject(cfg.toJson()));
        } catch (Exception e) {
            out.put("config", new JSObject());
        }
        out.put("lastCheckMs", SeismicAlertEngine.getLastCheckMs(ctx));
        out.put("lastMatchCount", SeismicAlertEngine.getLastMatchCount(ctx));
        out.put("lastError", SeismicAlertEngine.getLastError(ctx));
        try {
            out.put("history", new JSArray(SeismicAlertEngine.loadHistoryJson(ctx).toString()));
        } catch (Exception e) {
            out.put("history", new JSArray());
        }
        return out;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void clearHistory(PluginCall call) {
        SeismicAlertEngine.clearHistory(getContext());
        call.resolve();
    }

    @PluginMethod
    @Override
    public void checkPermissions(PluginCall call) {
        JSObject res = new JSObject();
        res.put("notifications", resolvePermissionString());
        call.resolve(res);
    }

    @PluginMethod
    @Override
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject res = new JSObject();
            res.put("notifications", resolvePermissionString());
            call.resolve(res);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("notifications", resolvePermissionString());
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("notifications", resolvePermissionString());
        call.resolve(res);
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                fallback.setData(Uri.fromParts("package", ctx.getPackageName(), null));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    @PluginMethod
    public void configure(PluginCall call) {
        Context ctx = getContext();
        JSObject data = call.getData();
        SeismicAlertEngine.Config cfg = SeismicAlertEngine.Config.fromJson(data);
        SeismicAlertEngine.saveConfig(ctx, cfg);
        SeismicAlertEngine.ensureNotificationChannel(ctx, cfg.lang);

        // Optional seed list from currently loaded UI earthquakes so first enable does not spam
        JSArray seedArr = call.getArray("seedSeen");
        if (seedArr != null && seedArr.length() > 0) {
            SeismicAlertEngine.mergeSeenEntries(ctx, parseSeenArray(seedArr));
        }

        WorkManager wm = WorkManager.getInstance(ctx);
        if (cfg.enabled) {
            Constraints constraints = new Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build();
            long repeatMinutes = Math.max(15L, cfg.intervalMinutes);
            PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                    SeismicAlertWorker.class,
                    repeatMinutes,
                    TimeUnit.MINUTES,
                    5L,
                    TimeUnit.MINUTES
            )
                    .setConstraints(constraints)
                    .build();
            wm.enqueueUniquePeriodicWork(
                    UNIQUE_WORK_NAME,
                    ExistingPeriodicWorkPolicy.UPDATE,
                    request
            );
        } else {
            wm.cancelUniqueWork(UNIQUE_WORK_NAME);
        }

        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void markSeen(PluginCall call) {
        JSArray arr = call.getArray("events");
        if (arr != null && arr.length() > 0) {
            SeismicAlertEngine.mergeSeenEntries(getContext(), parseSeenArray(arr));
        }
        call.resolve();
    }

    @PluginMethod
    public void checkNow(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        ioExecutor.execute(() -> {
            SeismicAlertEngine.CheckResult res = SeismicAlertEngine.runCheck(ctx, false);
            JSObject out = new JSObject();
            out.put("checkedAtMs", res.checkedAtMs);
            out.put("fetchedCount", res.fetchedCount);
            out.put("newMatchCount", res.newMatchCount);
            out.put("error", res.error != null ? res.error : "");
            if (res.topEvent != null) {
                try {
                    out.put("topEvent", JSObject.fromJSONObject(res.topEvent.toJson()));
                } catch (Exception ignored) {}
            }
            try {
                out.put("history", new JSArray(SeismicAlertEngine.loadHistoryJson(ctx).toString()));
            } catch (Exception ignored) {}
            call.resolve(out);
        });
    }

    @PluginMethod
    public void sendTestNotification(PluginCall call) {
        Context ctx = getContext();
        if (!SeismicAlertEngine.canPostNotifications(ctx)) {
            call.reject("Notifications permission not granted");
            return;
        }
        SeismicAlertEngine.Config cfg = SeismicAlertEngine.loadConfig(ctx);
        String overrideLang = call.getString("lang");
        if (overrideLang != null && overrideLang.length() >= 2) {
            cfg.lang = overrideLang.substring(0, 2);
        }

        JSArray eventsArr = call.getArray("events");
        List<SeismicAlertEngine.QuakeEvent> events = parseQuakeArray(eventsArr);
        if (events.isEmpty()) {
            SeismicAlertEngine.QuakeEvent sample = new SeismicAlertEngine.QuakeEvent();
            sample.id = "test-azores-" + System.currentTimeMillis();
            sample.lat = 38.72;
            sample.lng = -27.22;
            sample.mag = 4.6;
            sample.depthKm = 12.0;
            sample.place = "Terceira, Açores";
            sample.timeMs = System.currentTimeMillis();
            sample.primaryAgency = "IPMA";
            sample.sources.add("IPMA");
            sample.url = "https://www.ipma.pt/pt/geofisica/sismicidade/";
            events.add(sample);
        }

        SeismicAlertEngine.postSmartNotification(ctx, events, cfg, true);
        JSObject res = new JSObject();
        res.put("posted", true);
        res.put("count", events.size());
        call.resolve(res);
    }

    @PluginMethod
    public void showForegroundAlert(PluginCall call) {
        Context ctx = getContext();
        if (!SeismicAlertEngine.canPostNotifications(ctx)) {
            call.resolve(new JSObject().put("posted", false));
            return;
        }
        SeismicAlertEngine.Config cfg = SeismicAlertEngine.loadConfig(ctx);
        JSArray eventsArr = call.getArray("events");
        List<SeismicAlertEngine.QuakeEvent> events = parseQuakeArray(eventsArr);
        if (events.isEmpty()) {
            call.resolve(new JSObject().put("posted", false));
            return;
        }
        SeismicAlertEngine.postSmartNotification(ctx, events, cfg, false);
        call.resolve(new JSObject().put("posted", true).put("count", events.size()));
    }

    @PluginMethod
    public void getPendingTap(PluginCall call) {
        JSObject out = new JSObject();
        if (pendingTap != null) {
            out.put("event", pendingTap);
            pendingTap = null;
        } else {
            out.put("event", JSONObject.NULL);
        }
        call.resolve(out);
    }

    private static List<SeismicAlertEngine.SeenEntry> parseSeenArray(JSArray arr) {
        List<SeismicAlertEngine.SeenEntry> out = new ArrayList<>();
        try {
            JSONArray raw = new JSONArray(arr.toString());
            for (int i = 0; i < raw.length(); i++) {
                JSONObject o = raw.optJSONObject(i);
                if (o == null) continue;
                String id = o.optString("id", "");
                long time = o.optLong("time", o.optLong("t", System.currentTimeMillis()));
                double lat = o.optDouble("lat", Double.NaN);
                double lng = o.optDouble("lng", Double.NaN);
                if (!id.isEmpty() && Double.isFinite(lat) && Double.isFinite(lng)) {
                    out.add(new SeismicAlertEngine.SeenEntry(id, time, lat, lng));
                }
            }
        } catch (Exception ignored) {}
        return out;
    }

    private static List<SeismicAlertEngine.QuakeEvent> parseQuakeArray(JSArray arr) {
        List<SeismicAlertEngine.QuakeEvent> out = new ArrayList<>();
        if (arr == null) return out;
        try {
            JSONArray raw = new JSONArray(arr.toString());
            for (int i = 0; i < raw.length(); i++) {
                JSONObject o = raw.optJSONObject(i);
                if (o == null) continue;
                double lat = o.optDouble("lat", Double.NaN);
                double lng = o.optDouble("lng", Double.NaN);
                double mag = o.optDouble("mag", Double.NaN);
                if (!Double.isFinite(lat) || !Double.isFinite(lng) || !Double.isFinite(mag)) continue;
                SeismicAlertEngine.QuakeEvent q = new SeismicAlertEngine.QuakeEvent();
                q.id = o.optString("id", "alert-" + i + "-" + System.currentTimeMillis());
                q.lat = lat;
                q.lng = lng;
                q.mag = mag;
                if (!o.isNull("depth")) {
                    double d = o.optDouble("depth", Double.NaN);
                    if (Double.isFinite(d) && d >= 0) q.depthKm = d;
                }
                q.place = o.optString("place", "Epicenter");
                q.timeMs = o.optLong("time", System.currentTimeMillis());
                String src = o.optString("source", "USGS");
                q.primaryAgency = src;
                q.sources.add(src);
                q.url = o.optString("url", "");
                if (!o.isNull("distanceKm")) {
                    double dk = o.optDouble("distanceKm", Double.NaN);
                    if (Double.isFinite(dk) && dk >= 0) q.distanceKm = dk;
                }
                out.add(q);
            }
        } catch (Exception ignored) {}
        return out;
    }
}
