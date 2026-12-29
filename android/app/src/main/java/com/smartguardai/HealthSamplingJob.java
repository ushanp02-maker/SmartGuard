package com.smartguardai;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Build;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public final class HealthSamplingJob extends JobService {
    private static final int JOB = 48132;
    private static final String PREFS = "smartguard_monitoring";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Future<?> current;

    static boolean configure(Context context, boolean enabled) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler == null) return false;
        if (!enabled) {
            scheduler.cancel(JOB);
            return true;
        }
        return scheduler.schedule(new JobInfo.Builder(JOB, new ComponentName(context, HealthSamplingJob.class))
            .setPeriodic(15 * 60 * 1000L).setPersisted(true).build()) == JobScheduler.RESULT_SUCCESS;
    }

    static boolean enabled(Context context) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        return scheduler != null && scheduler.getPendingJob(JOB) != null;
    }

    static boolean alertsEnabled(Context context) {
        return context.getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("alerts", false);
    }

    static void setAlerts(Context context, boolean enabled) {
        context.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("alerts", enabled).apply();
    }

    @Override public boolean onStartJob(JobParameters parameters) {
        current = worker.submit(() -> {
            try {
                DeviceHealthModule.snapshot(this);
                if (!Thread.currentThread().isInterrupted()) { DeferredForecast.evaluate(this); postLatest(this); }
            } finally {
                new android.os.Handler(getMainLooper()).post(() -> {
                    if (current != null) jobFinished(parameters, false);
                });
            }
        });
        return true;
    }

    @Override public boolean onStopJob(JobParameters parameters) {
        if (current != null) current.cancel(true);
        current = null;
        return false;
    }

    @Override public void onDestroy() {
        worker.shutdownNow();
        super.onDestroy();
    }

    static void evaluateAlerts(SQLiteDatabase db, JSONObject now, JSONObject prior) throws org.json.JSONException {
        long time = now.getLong("timestamp");
        if (now.optDouble("temperature", 0) >= 43) alert(db, "Battery temperature", now.optDouble("temperature") + " °C at the battery. Pause intensive use.", time);
        String health = now.optString("batteryHealth");
        if (!health.isEmpty() && !"Good".equals(health)) alert(db, "Battery health warning", "Android reports " + health + ".", time);
        if (now.has("storageAvailable") && now.optDouble("storageAvailable") < 1024L*1024*1024)
            alert(db, "Low storage", "Less than 1 GiB remains on the internal data volume.", time);
        if ("Charging".equals(prior.optString("chargingStatus")) && "Not charging".equals(now.optString("chargingStatus"))
            && now.has("source") && !"Unplugged".equals(now.optString("source")))
            alert(db, "Charging interruption", "Charging stopped while Android still reported external power.", time);
    }

    static void alert(SQLiteDatabase db, String label, String detail, long time) throws org.json.JSONException {
        try (Cursor cursor = db.rawQuery("SELECT payload FROM health_anomaly WHERE captured_at_ms >= ?",
            new String[]{Long.toString(time - 6L*3600000)})) {
            while (cursor.moveToNext()) if (label.equals(new JSONObject(cursor.getString(0)).optString("label"))) return;
        }
        JSONObject alert = new JSONObject();
        alert.put("label", label).put("detail",detail).put("timestamp",time);
        HealthHistoryDatabase.insert(db,"health_anomaly",alert.toString(),time);
        db.delete("health_anomaly","captured_at_ms < ?",new String[]{Long.toString(time - 35L*86400000)});
    }

    static void postLatest(Context context) {
        android.content.SharedPreferences preferences = context.getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!preferences.getBoolean("alerts",false)) return;
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return;
        try (HealthHistoryDatabase db = new HealthHistoryDatabase(context)) {
            org.json.JSONArray alerts = new org.json.JSONArray(db.read("health_anomaly",System.currentTimeMillis()-3600000,1));
            if (alerts.length()==0) return;
            JSONObject event = new JSONObject(alerts.getString(0));
            long time = event.getLong("timestamp");
            if (time <= preferences.getLong("lastNotification",0)) return;
            String channel = "device_health";
            if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(new NotificationChannel(channel,"Device health", NotificationManager.IMPORTANCE_DEFAULT));
            Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(context,channel) : new Notification.Builder(context);
            manager.notify(84,builder.setSmallIcon(android.R.drawable.stat_notify_error).setContentTitle(event.getString("label"))
                .setContentText(event.getString("detail")).setStyle(new Notification.BigTextStyle().bigText(event.getString("detail"))).setAutoCancel(true).build());
            preferences.edit().putLong("lastNotification",time).apply();
        } catch (org.json.JSONException ignored) {
            // Invalid local alert payload.
        }
    }
}
