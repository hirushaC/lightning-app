import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { GEOFENCE_TASK, LOCATION_TASK } from '../config';
import { handleGeofenceEvent, handleLocationUpdates } from '../proximity/engine';

/**
 * These run without UI when the OS wakes the app. Keep them short: iOS grants roughly ten seconds
 * of execution after a region event unless location updates are running.
 */
TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(
  GEOFENCE_TASK,
  async ({ data, error }) => {
    if (error || !data?.region.identifier) return;
    await handleGeofenceEvent(data.eventType, data.region.identifier);
  },
);

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await handleLocationUpdates(data.locations);
});
