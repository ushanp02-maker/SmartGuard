package com.smartguardai;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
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
            promise.resolve(result);
        } catch (RuntimeException failure) {
            promise.reject("DEVICE_READ_FAILED", "Android could not read device measurements.", failure);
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
