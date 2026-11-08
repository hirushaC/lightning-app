# Real-device test plan for automatic check-in

Background check-in must not be described as reliable until this plan passes. Use development
builds (`eas build --profile development` or `expo run:ios|android`), not Expo Go.

## Setup

1. Deploy the API somewhere the phones can reach and point `EXPO_PUBLIC_API_URL` at it.
2. Create a test event at the real venue (or a test spot outdoors) with:
   `checkinRadiusM = 10`, `maxAccuracyM = 25`, `wakeRadiusM = 150`, status `active`.
3. Register one test participant per device (manual add on the dashboard is fine).
4. Keep the dashboard's **Attendance > Proximity attempts** table open. Every attempt is logged
   there with trigger, distance and accuracy.
5. Between runs, undo the check-in on the Participants tab.

## Device matrix (minimum)

| Platform | Devices |
| --- | --- |
| iOS | Current iOS major on a recent iPhone; previous major on an older iPhone |
| Android | A Pixel (stock Android, current version); a Samsung; one aggressive-battery vendor (Xiaomi, OnePlus, Oppo or Huawei) |

## Scenarios

Walk in from at least 300 m away at normal pace. Repeat each scenario 3 times per device.

| # | App state when walking in | Expected |
| --- | --- | --- |
| 1 | Open on the event screen | Checked in within ~15 s of entering 10 m (trigger `foreground`) |
| 2 | Backgrounded (home button), screen off | Checked in (trigger `geofence` or `background_tracking`), notification shown |
| 3 | Swiped away / terminated | iOS: relaunched by region event, then checked in. Android: standby service keeps running, checked in |
| 4 | Phone rebooted, not unlocked yet / unlocked but app not opened | Record behaviour; geofences must be re-armed on next launch |
| 5 | Low Power Mode (iOS) / Battery Saver (Android) on | Record behaviour |
| 6 | Location "While using" only | No background check-in; app shows the missing permission |
| 7 | Approximate location only | Attempts rejected for accuracy; app shows "Precise location" missing |
| 8 | Arrive 20 minutes before check-in opens and wait | Checked in shortly after opening |
| 9 | No network at arrival, network returns later | Attempt retried while boost is active; record outcome |
| 10 | Same account on two phones arriving together | Exactly one check-in, both phones show the same clan |
| 11 | Indoors, 10 m from the check-in point | Record accuracy values; expect `accuracy_too_low` often |
| 12 | Leave the area and return | Still exactly one check-in |

## What to record per run

Device, OS version, scenario, time entered 150 m, time entered 10 m (from a reference watch),
time of first accepted attempt, rejected attempts (outcome, distance, accuracy), battery drop over
the check-in window, and whether the participant saw a notification.

## Pass criteria (suggested; agree with stakeholders)

* Scenarios 1 and 2: at least 95% success within 2 minutes of entering the radius, outdoors.
* Scenario 3: at least 90% on iOS and on stock Android; vendor results documented.
* Scenario 10 and 12: 100% (no duplicates). The automated tests already cover the server side.
* Indoor results decide the production `checkinRadiusM` and `maxAccuracyM`.
