package com.smartguardai;

import android.app.Activity;
import android.bluetooth.BluetoothManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.location.Location;
import android.location.LocationManager;
import android.location.LocationListener;
import android.media.AudioManager;
import android.media.MediaRecorder;
import android.media.ToneGenerator;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.Base64;
import com.facebook.react.bridge.*;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.util.HashMap;

public final class DiagnosticsModule extends ReactContextBaseJavaModule implements SensorEventListener, LifecycleEventListener {
    private static final int CAMERA_REQUEST = 1842;
    private final ReactApplicationContext context;
    private final SensorManager sensors;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final HashMap<Integer, float[]> samples = new HashMap<>();
    private String torch;
    private ToneGenerator tone;
    private MediaRecorder microphone;
    private File audioFile;
    private Promise photo;
    private Runnable stopLocation;

    public DiagnosticsModule(ReactApplicationContext context) {
        super(context);
        this.context = context;
        sensors = context.getSystemService(SensorManager.class);
        context.addLifecycleEventListener(this);
        context.addActivityEventListener(new BaseActivityEventListener() {
            @Override public void onActivityResult(Activity activity, int request, int result, Intent data) {
                if (request != CAMERA_REQUEST || photo == null) return;
                Promise pending = photo;
                photo = null;
                Bitmap bitmap = result == Activity.RESULT_OK && data != null && data.getExtras() != null
                    ? (Bitmap) data.getExtras().get("data") : null;
                if (bitmap == null) {
                    pending.resolve(null);
                    return;
                }
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                bitmap.compress(Bitmap.CompressFormat.JPEG, 80, output);
                pending.resolve("data:image/jpeg;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP));
            }
        });
    }

    @Override public String getName() { return "SmartGuardDiagnostics"; }
    @Override public void onHostResume() {}
    @Override public void onHostPause() { stopAll(); }
    @Override public void onHostDestroy() { stopAll(); }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    @Override public synchronized void onSensorChanged(SensorEvent event) {
        samples.put(event.sensor.getType(), event.values.clone());
    }

    @ReactMethod public void startSensor(int type, Promise promise) {
        handler.post(() -> {
            if (sensors != null) sensors.unregisterListener(this);
            synchronized (this) { samples.clear(); }
            Sensor sensor = sensors == null ? null : sensors.getDefaultSensor(type);
            promise.resolve(sensor != null && sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI, handler));
        });
    }

    @ReactMethod public synchronized void sensor(int type, Promise promise) {
        float[] values = samples.get(type);
        WritableArray result = Arguments.createArray();
        if (values != null) for (float value : values) if (Float.isFinite(value)) result.pushDouble(value);
        promise.resolve(result);
    }

    @ReactMethod public void action(String action, Promise promise) {
        handler.post(() -> {
            try {
                WritableMap result = Arguments.createMap();
                boolean supported;
                switch (action) {
                    case "vibration":
                        Vibrator vibrator = context.getSystemService(Vibrator.class);
                        supported = vibrator != null && vibrator.hasVibrator();
                        if (supported) {
                            if (android.os.Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createOneShot(500, VibrationEffect.DEFAULT_AMPLITUDE));
                            else vibrator.vibrate(500);
                        }
                        break;
                    case "flashlight":
                        CameraManager camera = context.getSystemService(CameraManager.class);
                        supported = false;
                        if (camera != null) {
                            if (torch != null) {
                                camera.setTorchMode(torch, false);
                                torch = null;
                                supported = true;
                            } else {
                                for (String id : camera.getCameraIdList()) {
                                    if (!Boolean.TRUE.equals(camera.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE))) continue;
                                    camera.setTorchMode(id, true);
                                    torch = id;
                                    supported = true;
                                    break;
                                }
                            }
                        }
                        result.putBoolean("on",torch != null);
                        break;
                    case "speaker":
                        if (tone != null) tone.release();
                        tone = new ToneGenerator(AudioManager.STREAM_MUSIC, 30);
                        supported = tone.startTone(ToneGenerator.TONE_PROP_BEEP, 500);
                        break;
                    case "microphone":
                        stopMicrophone();
                        audioFile = File.createTempFile("smartguard-mic-", ".m4a", context.getCacheDir());
                        microphone = new MediaRecorder();
                        microphone.setAudioSource(MediaRecorder.AudioSource.MIC);
                        microphone.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
                        microphone.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                        microphone.setOutputFile(audioFile.getAbsolutePath());
                        microphone.prepare();
                        microphone.start();
                        MediaRecorder recording = microphone;
                        handler.postDelayed(() -> {
                            try {
                                if (microphone != recording) {
                                    promise.resolve(null);
                                    return;
                                }
                                WritableMap reading = Arguments.createMap();
                                reading.putBoolean("supported", true);
                                reading.putDouble("value", recording.getMaxAmplitude());
                                promise.resolve(reading);
                            } catch (RuntimeException failure) {
                                promise.reject("MICROPHONE_FAILED","Could not read microphone input", failure);
                            } finally {
                                if (microphone == recording) stopMicrophone();
                            }
                        }, 2500);
                        return;
                    case "bluetooth":
                        BluetoothManager bluetooth = context.getSystemService(BluetoothManager.class);
                        supported = bluetooth != null && bluetooth.getAdapter() != null;
                        if (supported) result.putBoolean("on",bluetooth.getAdapter().isEnabled());
                        break;
                    case "wifi":
                        WifiManager wifi = context.getApplicationContext().getSystemService(WifiManager.class);
                        supported = wifi != null && context.getPackageManager().hasSystemFeature("android.hardware.wifi");
                        if (supported) result.putBoolean("on", wifi.isWifiEnabled());
                        break;
                    case "gps":
                        LocationManager location = context.getSystemService(LocationManager.class);
                        supported = location != null && location.getAllProviders().contains(LocationManager.GPS_PROVIDER);
                        if (supported && location.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                            requestFix(location, promise);
                            return;
                        }
                        result.putBoolean("on",false);
                        break;
                    default:
                        throw new IllegalArgumentException("Unknown diagnostic");
                }
                result.putBoolean("supported",supported);
                promise.resolve(result);
            } catch (SecurityException failure) {
                promise.reject("PERMISSION_DENIED", "Android denied the diagnostic permission", failure);
            } catch (Exception failure) {
                stopMicrophone();
                promise.reject("DIAGNOSTIC_FAILED", "This diagnostic could not complete", failure);
            }
        });
    }

    private void requestFix(LocationManager manager, Promise promise) {
        if (stopLocation != null) stopLocation.run();
        WritableMap result = Arguments.createMap();
        result.putBoolean("supported",true);
        result.putBoolean("on",true);
        Location cached = manager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
        if (cached != null && System.currentTimeMillis() - cached.getTime() <= 60000) {
            result.putDouble("value",Math.max(0,System.currentTimeMillis()-cached.getTime())/1000.0);
            promise.resolve(result);
            return;
        }
        LocationListener listener = new LocationListener() {
            @Override public void onLocationChanged(Location location) {
                if (stopLocation == null) return;
                result.putDouble("value",Math.max(0,System.currentTimeMillis()-location.getTime())/1000.0);
                stopLocation.run();
            }
            @Override public void onStatusChanged(String provider,int status,android.os.Bundle extras) {}
            @Override public void onProviderEnabled(String provider) {}
            @Override public void onProviderDisabled(String provider) {
                if (stopLocation != null) stopLocation.run();
            }
        };
        manager.requestSingleUpdate(LocationManager.GPS_PROVIDER,listener,Looper.getMainLooper());
        stopLocation = () -> {
            Runnable pending = stopLocation;
            stopLocation = null;
            handler.removeCallbacks(pending);
            manager.removeUpdates(listener);
            promise.resolve(result);
        };
        handler.postDelayed(stopLocation,12000);
    }

    @ReactMethod public void capture(boolean front, Promise promise) {
        handler.post(() -> {
            Activity activity = getCurrentActivity();
            if (activity == null || photo != null) {
                promise.reject("CAMERA_BUSY","Camera capture unavailable");
                return;
            }
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra("android.intent.extras.CAMERA_FACING", front ? 1 : 0);
            try {
                photo = promise;
                activity.startActivityForResult(intent,CAMERA_REQUEST);
            } catch (RuntimeException failure) {
                photo = null;
                promise.reject("CAMERA_UNAVAILABLE","No compatible Android camera app was available",failure);
            }
        });
    }

    @ReactMethod public void stop() { stopAll(); }
    private void stopAll() {
        handler.post(() -> {
            if (sensors != null) sensors.unregisterListener(this);
            synchronized (this) { samples.clear(); }
            if (tone != null) { tone.release(); tone = null; }
            stopMicrophone();
            if (stopLocation != null) stopLocation.run();
            if (torch != null) {
                try {
                    CameraManager camera = context.getSystemService(CameraManager.class);
                    if (camera != null) camera.setTorchMode(torch,false);
                } catch (Exception ignored) {
                    // Camera service ended while leaving the test.
                }
                torch = null;
            }
        });
    }

    private void stopMicrophone() {
        if (microphone != null) {
            try { microphone.stop(); } catch (RuntimeException ignored) {}
            microphone.release();
            microphone = null;
        }
        if (audioFile != null) {
            audioFile.delete();
            audioFile = null;
        }
    }
}
