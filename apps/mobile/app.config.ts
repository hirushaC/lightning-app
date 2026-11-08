import type { ExpoConfig } from 'expo/config';

const LOCATION_ALWAYS =
  'Lightning uses your location in the background to check you in automatically when you arrive at an event you registered for. Location is only sent to the event server while check-in is open.';
const LOCATION_WHEN_IN_USE = 'Lightning uses your location to check you in when you arrive at the event venue.';

const config: ExpoConfig = {
  name: 'Lightning',
  slug: 'lightning-checkin',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#C62E2E',
  ios: {
    bundleIdentifier: process.env.IOS_BUNDLE_ID ?? 'com.example.lightning',
    supportsTablet: false,
    infoPlist: {
      // Required for region monitoring relaunches and for continued updates after a geofence wake.
      UIBackgroundModes: ['location'],
      NSLocationAlwaysAndWhenInUseUsageDescription: LOCATION_ALWAYS,
      NSLocationWhenInUseUsageDescription: LOCATION_WHEN_IN_USE,
    },
  },
  android: {
    package: process.env.ANDROID_PACKAGE ?? 'com.example.lightning',
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
      'RECEIVE_BOOT_COMPLETED',
    ],
    blockedPermissions: ['android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'],
  },
  plugins: [
    'expo-dev-client',
    'expo-secure-store',
    'expo-notifications',
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: LOCATION_ALWAYS,
        locationWhenInUsePermission: LOCATION_WHEN_IN_USE,
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000',
  },
};

export default config;
