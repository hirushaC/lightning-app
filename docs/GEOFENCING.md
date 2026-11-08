# Background proximity check-in: feasibility and design

**Status: not validated on real devices.** The code compiles and the server rules are covered by
automated tests, but no part of the background behaviour has run on a physical iPhone or Android
phone yet. Do not tell participants or stakeholders that automatic check-in is guaranteed until the
[device test plan](DEVICE_TEST_PLAN.md) has passed on the target devices.

## The requirement

Check in a previously registered participant automatically when they are within **10 metres** of
the venue, including when the app is in the background or closed.

## What the platforms provide

| Topic | Android | iOS |
| --- | --- | --- |
| OS geofence minimum radius | Official guidance: "the minimum radius of the geofence should be set between 100 - 150 meters" [1] | Apple publishes no minimum. Region events fire only after the device moves some distance past the boundary and stays there briefly (secondary sources mention ~20 s) [3][4] |
| Background latency | "every couple of minutes", about 2 to 3 minutes on average with Background Location Limits, up to 6 minutes when stationary [1] | Not specified; events "may not happen immediately" [4] |
| Max geofences | 100 per app per device user [1] | 20 regions per app [2] |
| App terminated (swiped away) | Expo docs: a terminated app is **not** restarted for location or geofencing events; some vendors treat swiping from recents as killing the app [2] | The system **relaunches** a terminated app into the background when a monitored region boundary is crossed [3] |
| Reboot / data clear | Geofences are removed; the app must re-register [1] | Registered regions persist across relaunch [3]. Behaviour before first unlock after reboot needs testing [5] |
| Starting a location foreground service from the background | Allowed after a geofencing transition event [6]. Accessing location from it requires `ACCESS_BACKGROUND_LOCATION` [6] | Continuous updates need "Always" permission and the `location` background mode [2] |
| Expo specifics | Background location and geofencing need a development build, not Expo Go [2] | Same [2] |

GPS accuracy is the second constraint. From general knowledge (not re-verified in this session),
phone GPS is typically within about 5 m under open sky and much worse indoors or between buildings,
often 10 to 50 m or more. A 10 m radius is therefore at or below the measurement error in many real
venues, even with the app open.

## Verdict

* **A 10 m OS geofence is not feasible** on either platform. Android recommends 100 to 150 m and iOS
  region monitoring is coarse. We never register an OS geofence below 100 m.
* **A 10 m check-in while the app is closed is possible only as a two-stage process, and it is not
  guaranteed.** It depends on the OS waking the app, on GPS quality at the venue, and on vendor
  battery policies.
* **Android with the app swiped away is the weakest case.** Expo's own documentation says a
  terminated Android app is not restarted for geofence events. The implementation therefore keeps a
  location foreground service running while check-in is open (visible notification), which is the
  standard Android pattern for this.
* **Indoors, 10 m will often fail** because reported accuracy exceeds the threshold. Plan for a
  fallback.

## What is implemented

1. **Wake-up geofence (OS, at least 100 m).** `wakeRadiusM` per event (default 150 m). Registered for
   events that are open or open within 2 hours, re-registered on every app launch and foreground.
2. **High-accuracy "boost" tracking after wake-up.** On geofence entry the app starts
   `BestForNavigation` location updates for up to 20 minutes (Android: foreground service with a
   notification; iOS: background location updates with the blue indicator), and attempts a check-in
   whenever a fix looks plausible.
3. **Android standby.** While check-in is open and automatic check-in is enabled, Android runs a
   low-power location foreground service, escalating to boost inside the wake radius. This covers the
   "app swiped away" gap on stock Android, subject to vendor battery policies.
4. **Server-side decision.** The phone only sends a fix. The backend checks registration, the event
   window, fix age (default 120 s), the mock-location flag, reported accuracy (`maxAccuracyM`,
   default 25 m) and distance (`checkinRadiusM`, default 10 m). It then creates the check-in and
   assigns a clan in one transaction.
5. **Duplicate prevention.** Partial unique index (one active check-in per participant per event),
   a per-event advisory lock around check-in and clan assignment, and on-device guards (one request
   in flight per event, no more attempts after success).
6. **Diagnostics.** Every attempt, accepted or rejected, is stored with distance, accuracy, trigger
   and platform, and shown on the dashboard. This is how the device tests are measured.
7. **Fallbacks.** A foreground "Check in now" button (same server rules), and organizer manual
   check-in on the dashboard.

The location code sits behind a small engine (`apps/mobile/src/proximity`). If device testing shows
expo-location is not reliable enough, the engine can be pointed at a dedicated native module (for
example a commercial background-geolocation SDK, or a custom module) without changing the backend.

## Recommendations

* Treat 10 m as a target to validate, not a promise. Measure with the attempts table at the real
  venue, then set `checkinRadiusM` and `maxAccuracyM` from the data. Outdoors 15 to 25 m is a more
  realistic default, and indoors 30 to 50 m.
* If true 10 m precision indoors is a hard requirement, evaluate **BLE beacons** at the entrance
  (iOS can relaunch an app for beacon regions; Android needs a scanning foreground service) or a
  **QR code** at the door. Both need native or camera work not included here.
* Communicate to participants that automatic check-in is best-effort, and staff the door with the
  organizer dashboard for manual check-in.

## Sources

1. Android Developers, *Create and monitor geofences*: https://developer.android.com/training/location/geofencing
2. Expo documentation, *Location* (SDK reference): https://docs.expo.dev/versions/latest/sdk/location/ (read through search
   results; the page itself could not be fetched from this environment)
3. Apple Developer, `CLLocationManager.monitoredRegions` and `startMonitoring(for:)`:
   https://developer.apple.com/documentation/corelocation/cllocationmanager/monitoredregions
4. Community notes on iOS region monitoring delays and thresholds (secondary sources):
   https://github.com/sjitech/iOS_Monitor_Location_Region_In_Background
5. Report on region monitoring after reboot (old, needs re-testing): https://twocanoes.com/ios-region-monitoring-after-iphone-restart
6. Android Developers, *Restrictions on starting a foreground service from the background*:
   https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start
