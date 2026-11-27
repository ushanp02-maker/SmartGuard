package com.smartguardai;

import android.content.Context;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

/** Schema for future local sampling. The first milestone never opens or populates it. */
public final class HealthHistoryDatabase extends SQLiteOpenHelper {
    public HealthHistoryDatabase(Context context) {
        super(context, "smartguard_history.db", null, 1);
    }

    @Override
    public void onCreate(SQLiteDatabase database) {
        database.execSQL("CREATE TABLE health_sample ("
            + "id INTEGER PRIMARY KEY, captured_at_ms INTEGER NOT NULL, "
            + "battery_percent INTEGER, battery_temp_c REAL, battery_voltage_v REAL, "
            + "charging_status TEXT, charging_source TEXT, battery_health TEXT, thermal_status TEXT, "
            + "ram_total_bytes INTEGER, ram_available_bytes INTEGER, low_memory INTEGER, "
            + "storage_total_bytes INTEGER, storage_available_bytes INTEGER)");
        database.execSQL("CREATE INDEX health_sample_captured_at ON health_sample(captured_at_ms)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase database, int oldVersion, int newVersion) {
        throw new IllegalStateException("A migration is required for history schema " + newVersion);
    }
}
