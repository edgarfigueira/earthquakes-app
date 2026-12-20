package io.github.edgarfigueira.earthquakes;

import android.content.Context;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/**
 * AndroidX WorkManager periodic background worker.
 * Runs cleanly even when the app is closed or after device reboot, using
 * lightweight pure-Java HTTP polling without waking up WebView.
 */
public class SeismicAlertWorker extends Worker {

    private static final String TAG = "SeismicAlertWorker";

    public SeismicAlertWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        try {
            SeismicAlertEngine.Config cfg = SeismicAlertEngine.loadConfig(ctx);
            if (!cfg.enabled) {
                return Result.success();
            }
            if (!SeismicAlertEngine.canPostNotifications(ctx)) {
                return Result.success();
            }
            SeismicAlertEngine.CheckResult res = SeismicAlertEngine.runCheck(ctx, false);
            Log.i(TAG, "Background seismic check done: fetched=" + res.fetchedCount
                    + " matches=" + res.newMatchCount
                    + (res.error != null ? " err=" + res.error : ""));
        } catch (Exception e) {
            Log.w(TAG, "Unexpected error during background seismic check", e);
        }
        // Always return success for PeriodicWorkRequest so WorkManager stays on its gentle battery schedule
        return Result.success();
    }
}
