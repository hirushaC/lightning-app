import Constants from 'expo-constants';

export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? 'http://localhost:4000';

export const API_BASE = `${API_URL.replace(/\/$/, '')}/api/v1`;

export const GEOFENCE_TASK = 'lightning-geofence';
export const LOCATION_TASK = 'lightning-location';
