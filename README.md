# SmartGuard AI

**Final branch update:** See [FINAL_DEVELOPMENT.md](FINAL_DEVELOPMENT.md) for the current prediction models, configuration, cloud API, run instructions and limitations. The historical mid-viva details below describe the original milestone.

**Buy Smart. Own Longer. Sell Confidently.**

SmartGuard AI is an Android smartphone inspection, health monitoring and charger comparison app for the HDSE mid-viva. It uses Android-reported measurements, local Android hardware tests and explainable rules. It does not certify authenticity, provide manufacturer attestation, measure charger output at the wall, or run a trained machine-learning model.

## Stack

React Native 0.81.5, React 19.1.0, Community CLI 20.0.0, TypeScript 5.9.3 (lockfile), React Navigation native 7.5.2 / native stack 7.3.26 / bottom tabs 7.4.7, SVG 15.12.1, AsyncStorage 2.2.0, Android system SQLite, Java 17 and Gradle wrapper 8.14.3. Android minimum API 24, compile/target API 36. Native Kotlin files remain standard bootstrap. The package lock gained no new dependency.

## Product workflows

The baseline splash, welcome, demo login and registration, home, monitoring overview, five monitoring detail screens, insights, history, notifications and settings remain accessible. A valid sample email and eight-character sample password enter the demo. Optional Remember me stores name and email locally.

New routes are Device information, Authenticity Check, Reference comparison, BuySafe, Hardware diagnostics, Diagnostic, Inspection results, Saved inspections, ChargeLab, Live charging test, and Compare charging tests. The existing History, AI Insights and Notifications screens now use real device data. Compare charging tests also serves as the saved-test list. The five bottom tabs remain unchanged.

### Device identity and photos

`DeviceHealthModule` reads manufacturer, brand, Android model, device and product codes, board, hardware, SoC on API 31+, ABI, available CPU count, physical RAM, app data-volume size, active display mode and density, Android release/API/patch/fingerprint/tags, features, sensors, and accessible camera characteristics. Manufacturer and marketed model are separate. Absent values are shown as unavailable.

The bundled catalogue covers Samsung Galaxy A16 5G (SM-A166B and SM-A166B/DS) and selected Google Pixel, other Samsung, Xiaomi, Redmi, POCO, OnePlus, OPPO, vivo, realme and Nothing models. The A16 entry is scoped to the 4 GB RAM / 128 GB UK SKU with an Exynos 1330 and a 1080 × 2340 display. [Samsung UK product reference](https://www.samsung.com/uk/business/smartphones/galaxy-a/galaxy-a16-5g-blue-black-128gb-sm-a166bzkdeub/). References link to [Google Pixel specifications](https://support.google.com/pixelphone/answer/7158570), [Samsung Galaxy S24 specifications](https://www.samsung.com/global/galaxy/galaxy-s24/specs/), [Xiaomi specifications](https://www.mi.com/global/xiaomi-14/specs/), [Redmi specifications](https://www.mi.com/global/product/redmi-note-13-pro-5g/specs), [POCO specifications](https://www.po.co/global/product/poco-f6/specs), [OnePlus specifications](https://www.oneplus.com/global/12/specs) and [Nothing specifications](https://nothing.tech/pages/phone-2). The catalogue is intentionally conservative. For an unmatched manufacturer and model, SmartGuard can download the free [Google Play supported device list](https://support.google.com/googleplay/answer/1727131). An exact unambiguous manufacturer/model result is cached locally as a commercial name only. The download URL does not include the user’s device data. The fallback does not provide verified hardware specifications.

For recognized models only, the app queries the [Wikidata API](https://www.wikidata.org/w/api.php) for an unambiguous model entity, uses its P18 image, and verifies the file’s creator and reusable licence via the [Wikimedia Commons API](https://commons.wikimedia.org/w/api.php). Accepted image URLs are restricted to Wikimedia. Attribution and the licence link appear in the app. The metadata cache uses a 30-day refresh window, with a stale-cache fallback. An ambiguous or missing image, unsupported model, blocked host, offline image failure or unapproved licence shows a generic illustration. This integration requests a catalogue model name, never a serial number, IMEI, build fingerprint or live measurements. Multiple documented angles are not guaranteed.

### Authenticity methodology

Exact model aliases select a reference; unlisted model numbers are unsupported. Manufacturer, brand, model number, chipset, physical RAM, storage and display are compared. The device product name and hardware identifier are shown as Android reports them. They are unavailable for comparison when the manufacturer has no comparable published value. A known hardware alias can identify the chipset if Android omits the SoC name. RAM comparisons allow for reserved memory. Storage uses Android’s device capacity when accessible and falls back to a wider tolerance for the app’s data volume. A listed screen resolution can match an Android-supported display mode even when a reduced mode is active. Rows show Matched, Mismatch detected, Further verification required, or Unavailable. For firmware, CPU ABI, system feature flags, cameras, and refresh rate, differences can require manual verification even without a firm mismatch. A consistency result requires at least five matches and at least one measured hardware specification. The derived commercial name is explicitly labelled as using existing identification evidence. These are comparisons of reported specifications and cannot establish authenticity.

The A16 photo loader reads front and rear JPEGs only from the app’s packaged Android assets and performs no network lookup. The previously contributed photos are now in the correct Android asset folder (their provenance has not been independently verified). To replace them with verified copies, use `android/app/src/main/assets/device-references/sm-a166b/front.jpg` and `android/app/src/main/assets/device-references/sm-a166b/rear.jpg` before the release build. On Windows, verify they are inside the APK with `jar tf android\app\build\outputs\apk\release\app-release.apk | Select-String 'device-references/sm-a166b'`. An unavailable photo is explicitly described as unavailable.

IMEI is user-entered, validated for format and Luhn checksum, and kept only in the current form. SmartGuard links to the [TRCSL website](https://www.trc.gov.lk/). The official SMS instructions could not be verified in the cloud, so the app defers to the current official procedure.

### BuySafe

Start a brand-new or second-hand inspection, run tests, return to the inspection, review the advisory, save it, and share the text report through Android. The report preserves the distinction between confirmed, failed, denied, unsupported and unperformed checks. Active progress is held in the current app session. Completed reports and individual saved results persist.

Diagnostics include touchscreen tiles, full-screen display colours, vibration, torch, speaker, microphone input amplitude, front/rear camera-assisted capture, accelerometer, gyroscope, proximity, ambient light, magnetic field, Bluetooth, Wi-Fi, GPS, charging, storage, and battery/thermal. Audio is recorded briefly in private cache for amplitude measurement and then deleted; the app retains no playable recording. Camera capture requests the system camera and displays its thumbnail. Depending on the camera app, the user may need to select the intended front or rear lens manually. GPS requests a recent or fresh fix for up to 12 seconds and stores no coordinates. The photograph and location are not included in reports. Reports use Android text sharing. PDF generation is not included.

### ChargeLab and real history

ChargeLab samples in the foreground every two seconds during a user-started test. Battery current in µA × voltage in V ÷ 1,000,000 gives estimated battery-side W when Android reports positive current while charging. Negative, zero or unsupported current does not produce a power reading. The app reports average and peak power, average current, power variability, temperature and percentage changes, observed duration and interruptions where supported. Compare saved runs under similar charge, temperature and activity. Samples and estimates cannot diagnose a specific faulty accessory on their own.

`HealthHistoryDatabase` upgrades the original SQLite schema to v2. It migrates original sample fields into JSON and keeps indexed timestamps with tables `health_sample`, `charging_session`, `charge_test`, `diagnostic_result`, `inspection_report`, and `health_anomaly`. Foreground sampling runs every 15 seconds while the main app is active and automatic refresh is enabled. The database stores a new sample at most once per 30 seconds unless charging status changes. Health samples, charging transitions and alerts are retained for 35 days. Other record tables retain their most recent 500 entries. Long history queries return a bounded selection across the requested period. Daily, weekly and monthly views use actual recorded values and show an empty state until data is available. Settings can clear health samples, charging transitions and alerts while keeping saved inspections and tests.

`HealthSamplingJob` uses one persisted Android JobScheduler job for opt-in deferred sampling at a requested 30-minute interval. Android decides actual timing. Force-stop, Doze and manufacturer battery policies can interrupt or delay jobs. There is no ongoing foreground service. Native rules write alerts for elevated temperature, reported battery health warnings, critically low storage and plugged charging interruptions, with a six-hour per-rule cooldown. Android notifications are opt-in; in-app alert logging still works when delivery is disabled. The insights tab adds threshold and rolling-window analysis of thermal/memory pressure, rapid discharge, recurring interruptions and charging power versus earlier comparable measurements. Estimates require four contiguous readings, five minutes, and at least a two-point movement. Charging estimates are withheld near full to avoid extrapolating charge taper.

### Permissions

- Internet for Metro in development and licensed photo lookups.
- Vibration, Wi-Fi state and boot-completed declarations for vibration, radio inspection and persisted deferred jobs.
- Bluetooth Connect on Android 12+ for radio diagnostics. Legacy Bluetooth on older versions.
- Microphone only when a microphone test runs. Precise and approximate location are requested together for GPS diagnostics. A precise grant is needed for the satellite check.
- Notifications on Android 13+ when the user opts in.
- Camera diagnostics use the device’s camera app; SmartGuard requires no direct camera or shared-storage permission. No IMEI/serial permissions.

## Windows installation and physical phone walkthrough

Install Git, Node.js 22 LTS, JDK 17 and Android Studio. In SDK Manager install Android Platform 36, Android Build Tools 35.0.0 and 36.0.0, Platform Tools, NDK (Side by side) 27.1.12297006, and CMake 3.22.1. Select JDK 17 as Android Studio’s Gradle JDK, set `JAVA_HOME` to it and `ANDROID_HOME` to the SDK directory, and add their `bin` and `platform-tools` directories to PATH. Gradle needs Maven Central, Google Maven and the React Native binary host `repo.reactnative.dev`.

Enable USB debugging on the phone, connect it by USB, accept its authorization prompt, and run:

```powershell
git clone --branch vidura-final https://github.com/ushanp02-maker/SmartGuard.git
cd SmartGuard
npm ci
npm run lint
npm run typecheck
npm test -- --runInBand
adb devices
cd android
.\gradlew.bat :app:assembleRelease
cd ..
adb install -r android\app\build\outputs\apk\release\app-release.apk
```

The release artifact uses the local Android debug signing identity for viva use. For an interactive debug session, start `npm start` in one terminal, then run `adb reverse tcp:8081 tcp:8081` and `npm run android -- --no-packager` in another. Android Studio can also launch an API 36 virtual device, but many hardware checks require a physical phone.

## Suggested mid-viva demonstration

1. Use a sample account and open Device information. Show the Android model, commercial identity if catalogued, availability limits and native readings.
2. Open Authenticity Check. Show an individual comparison, the reference source and the overall result. If a reference image is available, enlarge it and compare physical features. Otherwise explain the illustrated fallback.
3. Start a second-hand BuySafe inspection. Touch every grid tile, cycle the display patterns, test a speaker or vibration, and move the phone during a sensor test.
4. Review the report with both completed and untested rows. Save it, reopen it under Saved inspections and open the Android share sheet.
5. Start ChargeLab with a named charger and cable. Show battery-side measurements and save a run. Repeat under similar conditions with a second setup and compare the saved results.
6. Open History and change the time/category filter. Open AI Insights and explain evidence requirements. Show background and notification controls and explain that delayed scheduling is controlled by Android.

## Cloud validation and constraints

Clean npm installation, ESLint, TypeScript, 25 Jest tests, two headless SQLite tests and Metro production bundling passed across the project checks. Debug and standalone Gradle builds stopped before app packaging because Maven Central redirected the React Native 0.81.5 Android AARs to `repo.reactnative.dev`, where the cloud proxy returned HTTP 403. No APK or physical-device test is claimed. Wikimedia and TRCSL were also unreachable through the cloud policy. The photo licence gate was unit tested, but live image resolution was not verified. The SQLite tests exercise SQL schema, migration DDL and basic persistence queries on headless SQLite; end-to-end Android migration and scheduling remain unverified.

Remaining work includes broader model and regional coverage, multi-angle verified photography, hardware-backed authenticity signals, verified local SMS assistance, PDF export, persistent in-progress inspection drafts, continuous background monitoring where justified, and instrumented device and OS-version coverage.

Source layout: Android modules under `android/app/src/main/java/com/smartguardai`; route integration in `src/navigation`; screens in `src/screens`; catalogue, photo lookup and domain rules in `src/services`; native TypeScript access in `src/native`; Jest and SQLite checks in `__tests__` and `tools`.
