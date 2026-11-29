import * as Location from 'expo-location';

export type FieldGps = {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  /** Only a live fix counts as a verified presence in the geofence. */
  source: 'live';
  capturedAt: string;
};

/**
 * Marekebisho #2 — one foreground fix for an inspection / handover note.
 * Returns null when permission is denied or no fix is available; the caller
 * files the note without a position and the server records UNKNOWN.
 */
export async function getInspectionGps(): Promise<FieldGps | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracyMeters:
        typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : null,
      source: 'live',
      capturedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function formatGpsLabel(gps: FieldGps | null): string {
  if (!gps) return 'No GPS fix';
  const acc =
    gps.accuracyMeters != null ? ` ±${Math.round(gps.accuracyMeters)}m` : '';
  return `GPS ${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}${acc}`;
}
