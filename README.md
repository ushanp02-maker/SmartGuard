# SmartGuard AI

SmartGuard AI is an Android device health and predictive maintenance project for the HDSE final project. Milestone 1 provides a navigable demo with live Android measurements, local illustrations, and clearly labelled examples of future predictions and historical reports.

## Stack

| Component | Version |
| --- | --- |
| React Native and Community CLI | 0.81.5 and 20.0.0 |
| React and TypeScript | 19.1.0 and 5.9.3 (lockfile) |
| React Navigation | Native 7.5.2, native stack 7.3.26, bottom tabs 7.4.7 |
| Native screens and safe areas | 4.16.0 and 5.6.1 |
| React Native SVG | 15.12.1 |
| AsyncStorage | 2.2.0 for the optional local demo profile |
| Java and Gradle | JDK 17 and wrapper 8.14.3 |
| Android | Minimum API 24, compile/target API 36, Build Tools 36.0.0 and 35.0.0, NDK 27.1.12297006, CMake 3.22.1 |
| SQLite | Android platform SQLite with a Java schema helper, reserved for a later milestone |

The custom device bridge uses the React Native legacy native module interface with Hermes. Kotlin files handle the standard Android application and activity bootstrap.

## Implemented screens

1. Splash
2. Welcome
3. Login
4. Registration
5. Home dashboard
6. Monitoring overview
7. Battery health
8. Charging analysis
9. Thermal monitoring
10. Memory health
11. Storage health
12. AI predictions dashboard
13. Health history
14. Notifications
15. Settings

Home, Monitor, AI Insights, History, and Settings are available from the bottom tabs. Open monitoring details from Home or Monitor, and open Notifications from the bell on Home. Use a sample email such as `viva@example.com` and a sample password of at least eight characters. Demo sign-in accepts valid form input. Remember me stores the demo name and email locally. Logout clears them.

## Live readings and demonstration data

The Java bridge uses Android's battery broadcast and `BatteryManager` constants for state of charge, temperature, voltage, charging status and source, and the Android battery health category. It also reads system thermal status via `PowerManager` on API 29+, RAM and low-memory status via `ActivityManager`, app-volume internal storage via `StatFs`, and manufacturer, model and OS version via `Build`. Used space and utilization are derived in TypeScript. The UI refreshes on launch and foreground resume, every 15 seconds while automatic refresh is enabled, and on manual request. The thermal trend contains up to 12 readings from the current session.

Battery temperature is measured at the battery. The Android health category describes reported battery conditions. It provides no battery capacity estimate. Measurements depend on hardware and Android support. Charging time to full is unavailable, and charging start is the first observed reading in the app session.

Battery, memory and storage history charts, historical records, notifications and AI risk predictions are labelled sample data. The AI screen also gives separate rule-based tips from current measurements. The app does not run an ML model or deliver Android push notifications. The future SQLite schema is present, but historical collection is not active. The onboarding flow is a local demo with no backend. Native measurement support targets Android.

## Windows setup

1. Install Git, Node.js 22 LTS, JDK 17, Android Studio, and optionally VS Code.
2. In Android Studio SDK Manager, install Android SDK Platform 36, Android SDK Build-Tools 36.0.0 and 35.0.0, Android SDK Platform-Tools, NDK (Side by side) 27.1.12297006, and CMake 3.22.1. For an emulator, install Android Emulator and create an API 36 AVD in Device Manager.
3. Set `JAVA_HOME` to your JDK 17 installation and `ANDROID_HOME` to the SDK location shown in Android Studio, normally `%LOCALAPPDATA%\Android\Sdk`. Add `%JAVA_HOME%\bin` and `%ANDROID_HOME%\platform-tools` to your Windows Path. In Android Studio select JDK 17 under the Gradle JDK setting.
4. Open PowerShell from the project root and run:

```powershell
java -version
adb version
npm ci
npm run lint
npm run typecheck
npm test -- --runInBand
```

### Emulator

Start the API 36 AVD in Android Studio Device Manager. In the first terminal, run `npm start`. In the second terminal, run:

```powershell
adb devices
npm run android -- --no-packager
```

Use Emulator Extended Controls → Battery to vary charge level, battery health, and charger state. Use a physical Android phone to verify actual temperatures and charging behavior.

### Physical Android phone

Enable Developer options and USB debugging, attach the phone with a data-capable USB cable, and accept the computer authorization prompt. If Windows cannot detect it, install the manufacturer's USB driver. With Metro running in another terminal:

```powershell
adb devices
adb reverse tcp:8081 tcp:8081
npm run android -- --no-packager
```

If multiple devices are listed, select a single device in the CLI or disconnect the others. For a viva walkthrough, sign in, open each monitoring detail, plug or unplug the charger, refresh the readings, change the History filters, mark a demo notification as read, and log out from Settings.

### APK

From the project root:

```powershell
cd android
.\gradlew.bat :app:assembleDebug
cd ..
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

The debug APK uses Metro. For a self-contained **local demonstration** APK, run `.\gradlew.bat :app:assembleRelease` inside `android`. The output is `android\app\build\outputs\apk\release\app-release.apk`, signed with the local Android debug key. Configure separate production signing before distribution.

## Cloud verification

A clean `npm ci`, ESLint, TypeScript, six Jest tests, and Metro development and production bundling passed. The Android build needs access to `repo.reactnative.dev`, the Maven Central redirect destination for React Native and Hermes Android binaries. The cloud proxy denied access to that host during the build. Validate installation, navigation and actual sensor readings on an emulator or physical phone after building the APK.

## Layout

```text
android/                 Android build, native bridge and SQLite schema
src/components/          Shared UI, charts, vector art and icons
src/navigation/          Auth stack, main stack and five tabs
src/screens/             Authentication, monitoring, AI, history and settings
src/native/              Typed Android bridge and measurement formatting
src/services/            Foreground refresh and future integration interfaces
src/mocks/               Labelled demonstration datasets
src/theme.ts             Colours, spacing and radii
__tests__/               React Native smoke, form and bridge contract tests
```

Future milestones cover persistent SQLite history, background sampling, local notifications, validated predictive models, and production authentication.
