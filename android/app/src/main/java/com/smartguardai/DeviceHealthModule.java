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
import android.app.usage.StorageStatsManager;
import android.hardware.display.DisplayManager;
import android.os.storage.StorageManager;
import android.view.Display;
import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import android.util.Base64;
import java.util.LinkedHashSet;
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
            if (Build.VERSION.SDK_INT >= 26) {
                StorageStatsManager storage = context.getSystemService(StorageStatsManager.class);
                if (storage != null) {
                    try {
                        long total = storage.getTotalBytes(StorageManager.UUID_DEFAULT);
                        if (total > 0) result.putDouble("storageDeviceTotal", total);
                    } catch (IOException | RuntimeException unavailable) {
                        // The internal data volume above remains available on these devices.
                    }
                }
            }
            result.putInt("density", context.getResources().getDisplayMetrics().densityDpi);
            DisplayManager displays = context.getSystemService(DisplayManager.class);
            Display display = displays == null ? null : displays.getDisplay(Display.DEFAULT_DISPLAY);
            if (display != null) {
                Display.Mode mode = display.getMode();
                result.putInt("width", Math.min(mode.getPhysicalWidth(), mode.getPhysicalHeight()));
                result.putInt("height", Math.max(mode.getPhysicalWidth(), mode.getPhysicalHeight()));
                result.putDouble("refreshRate", mode.getRefreshRate());
                float peakRefreshRate = mode.getRefreshRate();
                LinkedHashSet<String> resolutions = new LinkedHashSet<>();
                for (Display.Mode supported : display.getSupportedModes()) {
                    int width = Math.min(supported.getPhysicalWidth(), supported.getPhysicalHeight());
                    int height = Math.max(supported.getPhysicalWidth(), supported.getPhysicalHeight());
                    resolutions.add(width + "×" + height);
                    peakRefreshRate = Math.max(peakRefreshRate, supported.getRefreshRate());
                }
                WritableArray modes = Arguments.createArray();
                for (String resolution : resolutions) modes.pushString(resolution);
                result.putArray("displayModes", modes);
                result.putDouble("peakRefreshRate", peakRefreshRate);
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

    @ReactMethod
    public void bundledReferenceImages(String imageSet, Promise promise) {
        WritableArray images = Arguments.createArray();
        if (!imageSet.matches("[a-z0-9-]+")) {
            promise.resolve(images);
            return;
        }
        for (String view : new String[]{"front", "rear"}) {
            String path = "device-references/" + imageSet + "/" + view + ".jpg";
            try (InputStream input = getReactApplicationContext().getAssets().open(path);
                 ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    bytes.write(buffer, 0, count);
                }
                WritableMap image = Arguments.createMap();
                image.putString("view", view);
                image.putString("uri", "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP));
                images.pushMap(image);
            } catch (IOException unavailable) {
                // An absent view remains unavailable rather than showing another phone.
            }
        }
        promise.resolve(images);
    }

    @ReactMethod
    public void forecastAlert(String title, String detail, Promise promise) {
        if (title.length() > 100 || detail.length() > 400) { promise.reject("FORECAST_FAILED", "Invalid forecast alert"); return; }
        Context context = getReactApplicationContext();
        try (HealthHistoryDatabase db = new HealthHistoryDatabase(context)) {
            HealthSamplingJob.alert(db.getWritableDatabase(), "Forecast: " + title, detail, System.currentTimeMillis());
            HealthSamplingJob.postLatest(context);
            promise.resolve(null);
        } catch (Exception failure) { promise.reject("FORECAST_FAILED", "Could not store forecast alert", failure); }
    }

    @ReactMethod
    public void installationId(Promise promise) {
        android.content.SharedPreferences prefs = getReactApplicationContext().getSharedPreferences("smartguard_installation", Context.MODE_PRIVATE);
        String id = prefs.getString("id", null);
        if (id == null) {
            id = java.util.UUID.randomUUID().toString();
            prefs.edit().putString("id", id).apply();
        }
        promise.resolve(id);
    }

    @ReactMethod
    public void printReport(String text, Promise promise) {
        android.app.Activity activity = getCurrentActivity();
        if (activity == null) { promise.reject("PRINT_FAILED", "No active screen"); return; }
        activity.runOnUiThread(() -> {
            try {
                android.print.PrintManager manager = (android.print.PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                if (manager == null) { promise.reject("PRINT_FAILED", "Print service unavailable"); return; }
                manager.print("SmartGuard inspection", new InspectionPrintAdapter(activity, text),
                    new android.print.PrintAttributes.Builder().setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).build());
                promise.resolve(null);
            } catch (RuntimeException failure) { promise.reject("PRINT_FAILED", "Could not open Android print dialog", failure); }
        });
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
