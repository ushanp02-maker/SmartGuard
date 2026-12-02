package com.smartguardai;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.content.pm.FeatureInfo;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CameraCharacteristics;
import android.view.WindowManager;
import com.facebook.react.bridge.WritableArray;
import android.os.StatFs;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;

public final class DeviceHealthModule extends ReactContextBaseJavaModule {
    public DeviceHealthModule(ReactApplicationContext context) {
        super(context);
    }

    @Override
    public String getName() {
        return "DeviceHealth";
    }

    @ReactMethod
    public void read(Promise promise) {
        try {
            Context context = getReactApplicationContext();
            WritableMap result = snapshot(context);
            HealthSamplingJob.postLatest(context);
            promise.resolve(result);
        } catch (RuntimeException failure) {
            promise.reject("DEVICE_READ_FAILED", "Android could not read device measurements.", failure);
        }
    }

    static WritableMap snapshot(Context context) {
            WritableMap result = Arguments.createMap();
            Intent battery = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (battery != null && battery.getBooleanExtra(BatteryManager.EXTRA_PRESENT, false)) {
                readBattery(battery, result);
            }
            ActivityManager activity = context.getSystemService(ActivityManager.class);
            if (activity != null) {
                ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
                activity.getMemoryInfo(memory);
                if (memory.totalMem > 0) {
                    result.putDouble("ramTotal", memory.totalMem);
                    result.putDouble("ramAvailable", memory.availMem);
                    result.putBoolean("lowMemory", memory.lowMemory);
                }
            }
            StatFs storage = new StatFs(context.getFilesDir().getAbsolutePath());
            result.putDouble("storageTotal", storage.getTotalBytes());
            result.putDouble("storageAvailable", storage.getAvailableBytes());
            PowerManager power = context.getSystemService(PowerManager.class);
            if (Build.VERSION.SDK_INT >= 29 && power != null) {
                String[] levels = {"None", "Light", "Moderate", "Severe", "Critical", "Emergency", "Shutdown"};
                int level = power.getCurrentThermalStatus();
                if (level >= 0 && level < levels.length) {
                    result.putString("thermal", levels[level]);
                }
            }
            result.putString("manufacturer", Build.MANUFACTURER);
            result.putString("model", Build.MODEL);
            result.putString("android", Build.VERSION.RELEASE);
            result.putDouble("timestamp", System.currentTimeMillis());
            BatteryManager manager = context.getSystemService(BatteryManager.class);
            if (manager != null) {
                batteryProperty(result, manager, "currentUa", BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
                batteryProperty(result, manager, "averageCurrentUa", BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE);
                batteryProperty(result, manager, "chargeCounterUah", BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
            }
            new HealthHistoryDatabase(context).recordAndClose(result);
            return result;
    }

    @ReactMethod public void history(String table, double since, int limit, Promise promise) {
        try (HealthHistoryDatabase db = new HealthHistoryDatabase(getReactApplicationContext())) {
            promise.resolve(db.read(table, (long) since, limit));
        } catch (RuntimeException failure) {
            promise.reject("HISTORY_FAILED", "Could not read saved records", failure);
        }
    }

    @ReactMethod public void saveRecord(String table, String payload, Promise promise) {
        try (HealthHistoryDatabase db = new HealthHistoryDatabase(getReactApplicationContext())) {
            db.save(table, payload, System.currentTimeMillis());
            promise.resolve(null);
        } catch (RuntimeException failure) {
            promise.reject("SAVE_FAILED", "Could not save the record", failure);
        }
    }

    @ReactMethod public void clearHealth(Promise promise) {
        try (HealthHistoryDatabase db = new HealthHistoryDatabase(getReactApplicationContext())) {
            db.clearHealth();
            promise.resolve(null);
        } catch (RuntimeException failure) {
            promise.reject("DELETE_FAILED", "Could not delete health history", failure);
        }
    }

    @ReactMethod public void background(boolean enabled, Promise promise) {
        promise.resolve(HealthSamplingJob.configure(getReactApplicationContext(), enabled));
    }

    @ReactMethod public void backgroundEnabled(Promise promise) {
        promise.resolve(HealthSamplingJob.enabled(getReactApplicationContext()));
    }

    @ReactMethod public void alertsEnabled(Promise promise) {
        promise.resolve(HealthSamplingJob.alertsEnabled(getReactApplicationContext()));
    }

    @ReactMethod public void enableAlerts(boolean enabled, Promise promise) {
        HealthSamplingJob.setAlerts(getReactApplicationContext(), enabled);
        promise.resolve(null);
    }

    private static void batteryProperty(WritableMap result, BatteryManager manager, String key, int property) {
        int value = manager.getIntProperty(property);
        if (value != Integer.MIN_VALUE) result.putInt(key, value);
    }

    @ReactMethod
    public void identify(Promise promise) {
        try {
            Context context = getReactApplicationContext();
            WritableMap result = Arguments.createMap();
            result.putString("manufacturer", Build.MANUFACTURER);
            result.putString("brand", Build.BRAND);
            result.putString("model", Build.MODEL);
            result.putString("device", Build.DEVICE);
            result.putString("product", Build.PRODUCT);
            result.putString("board", Build.BOARD);
            result.putString("hardware", Build.HARDWARE);
            result.putString("android", Build.VERSION.RELEASE);
            result.putInt("api", Build.VERSION.SDK_INT);
            result.putString("fingerprint", Build.FINGERPRINT);
            result.putString("securityPatch", Build.VERSION.SECURITY_PATCH);
            result.putString("buildTags", Build.TAGS);
            if (Build.VERSION.SDK_INT >= 31) {
                result.putString("socManufacturer", Build.SOC_MANUFACTURER);
                result.putString("socModel", Build.SOC_MODEL);
            }
            WritableArray abis = Arguments.createArray();
            for (String abi : Build.SUPPORTED_ABIS) abis.pushString(abi);
            result.putArray("abis", abis);
            result.putInt("cores", Runtime.getRuntime().availableProcessors());
            ActivityManager activity = context.getSystemService(ActivityManager.class);
            if (activity != null) {
                ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
                activity.getMemoryInfo(memory);
                if (memory.totalMem > 0) result.putDouble("ramTotal", memory.totalMem);
            }
            result.putDouble("storageTotal", new StatFs(context.getFilesDir().getAbsolutePath()).getTotalBytes());
            result.putInt("density", context.getResources().getDisplayMetrics().densityDpi);
            WindowManager windows = context.getSystemService(WindowManager.class);
            if (windows != null) {
                android.view.Display display = windows.getDefaultDisplay();
                android.view.Display.Mode mode = display.getMode();
                result.putInt("width", Math.min(mode.getPhysicalWidth(), mode.getPhysicalHeight()));
                result.putInt("height", Math.max(mode.getPhysicalWidth(), mode.getPhysicalHeight()));
                result.putDouble("refreshRate", mode.getRefreshRate());
            }
            WritableArray features = Arguments.createArray();
            for (FeatureInfo feature : context.getPackageManager().getSystemAvailableFeatures()) {
                if (feature.name != null) features.pushString(feature.name);
            }
            result.putArray("features", features);
            SensorManager sensors = context.getSystemService(SensorManager.class);
            if (sensors != null) {
                WritableArray available = Arguments.createArray();
                for (Sensor sensor : sensors.getSensorList(Sensor.TYPE_ALL)) available.pushString(sensor.getName());
                result.putArray("sensors", available);
            }
            CameraManager cameras = context.getSystemService(CameraManager.class);
            if (cameras != null) {
                try {
                    WritableArray available = Arguments.createArray();
                    for (String id : cameras.getCameraIdList()) {
                        CameraCharacteristics info = cameras.getCameraCharacteristics(id);
                        Integer facing = info.get(CameraCharacteristics.LENS_FACING);
                        android.util.Size size = info.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE);
                        String lens = facing == null ? "Unknown lens" : facing == CameraCharacteristics.LENS_FACING_FRONT
                            ? "Front" : facing == CameraCharacteristics.LENS_FACING_BACK ? "Rear" : "External";
                        available.pushString(lens + (size == null ? "" : " · " + size.getWidth() + "×" + size.getHeight()));
                    }
                    result.putArray("cameras", available);
                } catch (android.hardware.camera2.CameraAccessException | SecurityException ignored) {
                    // This firmware does not expose camera characteristics to this app.
                }
            }
            promise.resolve(result);
        } catch (RuntimeException failure) {
            promise.reject("IDENTIFICATION_FAILED", "Android could not identify this device.", failure);
        }
    }

    private static void readBattery(Intent battery, WritableMap result) {
        int level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
        if (scale > 0 && level >= 0 && level <= scale) {
            result.putInt("batteryPercent", Math.round(100f * level / scale));
        }
        if (battery.hasExtra(BatteryManager.EXTRA_TEMPERATURE)) {
            result.putDouble("temperature", battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.0);
        }
        int millivolts = battery.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1);
        if (millivolts > 0) {
            result.putDouble("voltage", millivolts / 1000.0);
        }
        switch (battery.getIntExtra(BatteryManager.EXTRA_STATUS, -1)) {
            case BatteryManager.BATTERY_STATUS_CHARGING: result.putString("chargingStatus", "Charging"); break;
            case BatteryManager.BATTERY_STATUS_DISCHARGING: result.putString("chargingStatus", "Discharging"); break;
            case BatteryManager.BATTERY_STATUS_NOT_CHARGING: result.putString("chargingStatus", "Not charging"); break;
            case BatteryManager.BATTERY_STATUS_FULL: result.putString("chargingStatus", "Full"); break;
        }
        switch (battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1)) {
            case 0: result.putString("source", "Unplugged"); break;
            case BatteryManager.BATTERY_PLUGGED_AC: result.putString("source", "AC adapter"); break;
            case BatteryManager.BATTERY_PLUGGED_USB: result.putString("source", "USB"); break;
            case BatteryManager.BATTERY_PLUGGED_WIRELESS: result.putString("source", "Wireless"); break;
            case BatteryManager.BATTERY_PLUGGED_DOCK: result.putString("source", "Dock"); break;
        }
        switch (battery.getIntExtra(BatteryManager.EXTRA_HEALTH, -1)) {
            case BatteryManager.BATTERY_HEALTH_GOOD: result.putString("batteryHealth", "Good"); break;
            case BatteryManager.BATTERY_HEALTH_OVERHEAT: result.putString("batteryHealth", "Overheat"); break;
            case BatteryManager.BATTERY_HEALTH_DEAD: result.putString("batteryHealth", "Dead"); break;
            case BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE: result.putString("batteryHealth", "Overvoltage"); break;
            case BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE: result.putString("batteryHealth", "Failure"); break;
            case BatteryManager.BATTERY_HEALTH_COLD: result.putString("batteryHealth", "Cold"); break;
        }
    }
}
