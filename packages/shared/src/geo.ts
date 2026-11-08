const EARTH_RADIUS_M = 6_371_008.8;

export interface LatLng {
  latitude: number;
  longitude: number;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in meters (haversine). Accurate to well under 1 m at venue scale. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Smallest geofence radius we register with the OS. Android documents 100 to 150 m as the
 * minimum for reliable geofences, and iOS region monitoring is coarse in practice, so the
 * OS-level geofence is only a wake-up trigger. The precise check-in radius is enforced by the
 * backend against a fresh high-accuracy fix.
 */
export const MIN_OS_GEOFENCE_RADIUS_M = 100;

export function osGeofenceRadius(wakeRadiusM: number): number {
  return Math.max(MIN_OS_GEOFENCE_RADIUS_M, wakeRadiusM);
}
