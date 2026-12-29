# SmartGuard AI — final development branch

This branch preserves the complete mid-viva app and adds the final-project prediction, reporting and optional cloud-account foundation. It does not claim certification of phone authenticity or prediction of a component's exact physical failure date.

## Run the Android app on Windows

Clone the new branch (or fetch and switch in the existing repo):

```powershell
git fetch origin
git switch vidura-final
git pull --ff-only origin vidura-final
npm ci
cd android
.\gradlew.bat :app:assembleRelease --no-daemon --max-workers=2
cd ..
adb install -r android\app\build\outputs\apk\release\app-release.apk
```

Use JDK 17 and the SDK components in README. If the installed APK was signed with a different key, do not uninstall until you have preserved needed local records. Build signing in this research project is debug signing; generate a production signing key before distribution. No Node/Metro server is required for the standalone release APK. On a 7–8 GB RAM computer, close the emulator and unnecessary applications before building; test on a physical phone.

Offline guest access requires no account or server. For synced accounts, configure the HTTPS server below on the login screen. The A16 reference JPEGs were moved to the correct Android assets path; check their origin/rights before public distribution. They are the existing contributor-provided files, not newly verified manufacturer photographs.

## How the predictor works

1. The native Java collector reads Android battery status, temperature, voltage, current, remaining-charge counter, battery health category, thermal status, RAM, storage, device information. Missing metrics stay missing.
2. SQLite persists timestamps; foreground refresh is 15 seconds with stored observations usually every 30 seconds (charging transitions are recorded immediately). Opt-in Android JobScheduler requests a 15-minute interval, not a guaranteed schedule. Background restrictions/force-stop can prevent collection.
3. The app fits a personalized Theil–Sen regression (median pairwise slope) to time-ordered data. The first 75% of chronologically ordered points fit an initial model; the last 25% are held out for mean absolute error. It rejects unstable trends, stale values, large gaps, changing charge conditions, weak movement and extrapolation beyond supported horizons.
4. Estimated crossing time = distance to an advisory threshold / learned rate. The sensitivity window varies rate and starting measurement using validation error and training-vs-full slope differences. It is **not a calibrated probability or confidence interval**.
5. Forecasts refresh when the prediction tab is focused, on user refresh and periodically while focused. Foreground forecasts can log alerts; deferred Android jobs can independently assess long-term storage pressure using daily medians. Alert delivery remains opt-in and cooldown-protected.
6. The battery-capacity proxy and charging-performance model use daily medians of comparable mid-charge observations, temperature bounds and (for charging) the same reported charging source. At least 10 comparable days and a personal initial baseline are required. A 20% decline from that baseline is advisory and is **not** manufacturer battery state of health, a verified charger defect, or a prediction of imminent hardware failure.

| Output | Advisory threshold | Forecast horizon cap |
| --- | --- | --- |
| Battery temperature | 43 °C | 2 hours |
| Battery depletion | 10% charge | 12 hours |
| Charging target | 85% charge | 4 hours; not a time-to-full claim |
| Free internal storage | 1 GiB | 30 days |
| Memory pressure | 90% utilization | 30 minutes |
| Capacity proxy | 80% of initial observed baseline | 30 days |
| Charging performance | 80% of initial observed baseline | 30 days |

A threshold already crossed is shown as observed, not a forecast. Insufficient data yields Collecting data, and weak/unstable trends yield No reliable crossing. Actual hardware failures require independently labelled longitudinal data and calibration for a supervised failure-probability or remaining-useful-life model. These are not available in this project yet; do not invent training data or claim a physical failure date. The synthetic test fixtures verify algorithm behavior, not real-world predictive accuracy.

## Cloud account and backup

The optional server is a small Node.js 24+ HTTP service with built-in SQLite. It is a runnable source implementation, **not deployed**. Passwords are salted and scrypt-hashed. Random bearer sessions expire after 24 hours, are hashed in the server database, and remain in app memory. Login attempts are rate limited by connection IP. The service binds loopback by default; use an HTTPS reverse proxy with suitable request limits, monitoring, protected disk access and backups. Do not expose plain HTTP to the internet. There is no email verification, password reset or production identity-provider integration.

```powershell
node server/server.mjs
```

Environment settings: `PORT` (default 8787), `HOST` (default 127.0.0.1), `SMARTGUARD_DB` (default smartguard-server.sqlite). Route the HTTPS base URL to this service. Enter the base URL when creating an account or logging in on Android.

Settings > Account and device backup: explicitly consent to sync a bounded selection of up to 30 days of local health samples. The server maintains separate records per account and per random installation UUID. It deduplicates timestamped samples; each account can list its own devices, view backups and delete them. Stored server samples expire after 90 days on subsequent sync. Server sync does not restore local SQLite, does not run automatically, and does not upload inspection reports, media, IMEI or location. Local health history is installation-wide rather than per account; do not upload readings from a shared device without consent. Sign-out clears the app session; if offline, the server session expires automatically. A remembered offline guest profile is not a cloud account.

## Verification checklist

```powershell
npm ci
npm run typecheck
npm run lint
npm test -- --runInBand
node --test server/server.test.mjs
python tools/test_sqlite_schema.py
```

Physical phone checks still required: grant/deny diagnostics and notification permissions; observe sufficient continuous data; compare plotted trends against actual readings; verify 15-minute deferred sampling subject to Android restrictions; verify charging session partial markers; finish and resume inspection; print and choose Save as PDF; compare A16 image views; run release APK on multiple models and Android versions; host the backend and verify HTTPS connectivity and access control from two accounts. No Android SDK was available in this development executor, so no APK or native-device test is claimed.

Remaining research and production work: prospective failure-labelled dataset and model validation; broader manufacturer/region/reference photos including rights/attribution verification; hardware-backed authenticity attestation integration (requires appropriate service credentials and supported hardware); verified TRCSL procedures; automatic cloud sync/restore if desired; production security, backend deployment and APK signing. No real manufacturer certification or unrestricted IMEI access is promised.
