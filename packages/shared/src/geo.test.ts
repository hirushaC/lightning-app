import { describe, expect, it } from 'vitest';
import { distanceMeters, osGeofenceRadius } from './geo';

describe('distanceMeters', () => {
  it('is zero for identical points', () => {
    expect(distanceMeters({ latitude: 6.9, longitude: 79.86 }, { latitude: 6.9, longitude: 79.86 })).toBe(0);
  });

  it('measures ~11.1 m for 0.0001 degrees of latitude', () => {
    const d = distanceMeters({ latitude: 6.9, longitude: 79.86 }, { latitude: 6.9001, longitude: 79.86 });
    expect(d).toBeGreaterThan(11.0);
    expect(d).toBeLessThan(11.2);
  });

  it('is symmetric', () => {
    const a = { latitude: 51.5, longitude: -0.12 };
    const b = { latitude: 48.85, longitude: 2.35 };
    expect(distanceMeters(a, b)).toBeCloseTo(distanceMeters(b, a), 6);
  });
});

describe('osGeofenceRadius', () => {
  it('never registers an OS geofence smaller than 100 m', () => {
    expect(osGeofenceRadius(10)).toBe(100);
    expect(osGeofenceRadius(150)).toBe(150);
  });
});
