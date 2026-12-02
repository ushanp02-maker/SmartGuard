package com.smartguardai;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import com.facebook.react.bridge.ReadableMap;
import org.json.JSONArray;
import org.json.JSONObject;

public final class HealthHistoryDatabase extends SQLiteOpenHelper {
    private static final String[] RECORDS = {"charging_session", "charge_test", "diagnostic_result",
        "inspection_report", "health_anomaly"};
    public HealthHistoryDatabase(Context context) {
        super(context, "smartguard_history.db", null, 2);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL(SAMPLE_SCHEMA);
        db.execSQL("CREATE INDEX health_sample_captured_at ON health_sample(captured_at_ms)");
        onUpgrade(db, 1, 2);
    }

    static final String SAMPLE_SCHEMA = "CREATE TABLE health_sample (id INTEGER PRIMARY KEY, captured_at_ms INTEGER NOT NULL, "
            + "battery_percent INTEGER, battery_temp_c REAL, battery_voltage_v REAL, "
            + "charging_status TEXT, charging_source TEXT, battery_health TEXT, thermal_status TEXT, "
            + "ram_total_bytes INTEGER, ram_available_bytes INTEGER, low_memory INTEGER, "
            + "storage_total_bytes INTEGER, storage_available_bytes INTEGER)";

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion < 2) {
            db.execSQL(SAMPLE_MIGRATION);
            migrateSamples(db);
            for (String table : RECORDS) {
                db.execSQL("CREATE TABLE " + table + " (id INTEGER PRIMARY KEY, captured_at_ms INTEGER NOT NULL, payload TEXT NOT NULL)");
                db.execSQL("CREATE INDEX " + table + "_captured_at ON " + table + "(captured_at_ms)");
            }
        }
    }

    static final String SAMPLE_MIGRATION = "ALTER TABLE health_sample ADD COLUMN payload TEXT";

    private static void migrateSamples(SQLiteDatabase db) {
        String[] columns = {"id", "captured_at_ms", "battery_percent", "battery_temp_c", "battery_voltage_v",
            "charging_status", "charging_source", "battery_health", "thermal_status", "ram_total_bytes",
            "ram_available_bytes", "low_memory", "storage_total_bytes", "storage_available_bytes"};
        String[] keys = {"", "timestamp", "batteryPercent", "temperature", "voltage", "chargingStatus", "source",
            "batteryHealth", "thermal", "ramTotal", "ramAvailable", "lowMemory", "storageTotal", "storageAvailable"};
        try (Cursor cursor = db.query("health_sample", columns, null, null, null, null, null)) {
            while (cursor.moveToNext()) {
                JSONObject sample = new JSONObject();
                for (int i = 1; i < keys.length; i++) {
                    if (cursor.isNull(i)) continue;
                    if (i >= 5 && i <= 8) sample.put(keys[i], cursor.getString(i));
                    else if (i == 11) sample.put(keys[i], cursor.getInt(i) != 0);
                    else sample.put(keys[i], cursor.getDouble(i));
                }
                ContentValues updated = new ContentValues();
                updated.put("payload", sample.toString());
                db.update("health_sample", updated, "id = ?", new String[]{cursor.getString(0)});
            }
        } catch (org.json.JSONException failure) {
            throw new IllegalStateException("Version 1 sample migration failed", failure);
        }
    }

    static String table(String name) {
        if ("health_sample".equals(name)) return name;
        for (String table : RECORDS) if (table.equals(name)) return table;
        throw new IllegalArgumentException("Unknown history collection");
    }

    void recordAndClose(ReadableMap map) {
        try {
            record(map);
        } finally {
            close();
        }
    }

    synchronized void save(String name, String payload, long time) {
        String table = table(name);
        if ("health_sample".equals(table)) throw new IllegalArgumentException("Use the sampler");
        SQLiteDatabase db = getWritableDatabase();
        insert(db, table, payload, time);
        db.execSQL("DELETE FROM " + table + " WHERE id NOT IN (SELECT id FROM " + table
            + " ORDER BY captured_at_ms DESC, id DESC LIMIT 500)");
    }

    private void record(ReadableMap map) {
        long time = (long) map.getDouble("timestamp");
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            String prior = null;
            try (Cursor cursor = db.rawQuery(
                "SELECT payload FROM health_sample WHERE payload IS NOT NULL ORDER BY captured_at_ms DESC LIMIT 1", null)) {
                if (cursor.moveToFirst()) prior = cursor.getString(0);
            }
            JSONObject previous = prior == null ? new JSONObject() : new JSONObject(prior);
            JSONObject current = new JSONObject(map.toHashMap());
            long last = previous.optLong("timestamp");
            String status = current.optString("chargingStatus");
            String oldStatus = previous.optString("chargingStatus");
            if (time - last >= 30000 || !status.equals(oldStatus)) {
                insert(db, "health_sample", current.toString(), time);
                if ("Charging".equals(status) != "Charging".equals(oldStatus)) {
                    JSONObject event = new JSONObject();
                    event.put("timestamp", time).put("status", status).put("source", current.optString("source"));
                    insert(db, "charging_session", event.toString(), time);
                }
                db.delete("health_sample", "captured_at_ms < ?", new String[]{Long.toString(time - 35L * 86400000)});
                db.delete("charging_session", "captured_at_ms < ?", new String[]{Long.toString(time - 35L * 86400000)});
                HealthSamplingJob.evaluateAlerts(db, current, previous);
            }
            db.setTransactionSuccessful();
        } catch (org.json.JSONException failure) {
            throw new IllegalStateException("Invalid stored health sample", failure);
        } finally {
            db.endTransaction();
        }
    }

    static void insert(SQLiteDatabase db, String table, String payload, long time) {
        ContentValues values = new ContentValues();
        values.put("captured_at_ms", time);
        values.put("payload", payload);
        db.insertOrThrow(table, null, values);
    }

    String read(String name, long since, int limit) {
        JSONArray result = new JSONArray();
        try (Cursor cursor = getReadableDatabase().query(table(name), new String[]{"payload"},
            "captured_at_ms >= ? AND payload IS NOT NULL", new String[]{Long.toString(since)},
            null, null, "captured_at_ms DESC, id DESC", Integer.toString(Math.max(1, Math.min(limit, 120000))))) {
            int count = cursor.getCount();
            int keep = Math.min(count, 3600);
            for (int i = 0; i < keep; i++) {
                int position = keep == 1 ? 0 : (int) ((long) i * (count - 1) / (keep - 1));
                if (cursor.moveToPosition(position)) result.put(cursor.getString(0));
            }
        }
        return result.toString();
    }

    void clearHealth() {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (String table : new String[]{"health_sample","charging_session","health_anomaly"}) db.delete(table,null,null);
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }
}
