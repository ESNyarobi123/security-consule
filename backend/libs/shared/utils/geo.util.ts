/** Haversine distance in meters between two GPS points */
export function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** LINDO fallback when a site has no configured radius. */
export const DEFAULT_GEOFENCE_RADIUS_M = 100;

/** Where the coordinates came from — only 'live' counts as a verified fix. */
export type GpsSource = 'live' | 'cached' | 'fallback_demo';

export type GeofenceStatus = 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';

export type GeofenceEvaluation = {
  status: GeofenceStatus;
  /** Distance from the site centre in metres (null when it cannot be computed). */
  distanceM: number | null;
  /** Machine-readable reason when status is UNKNOWN. */
  reason?: 'NO_SITE_COORDS' | 'NO_POINT' | 'NON_LIVE_FIX' | 'LOW_ACCURACY';
};

/**
 * LINDO — is this fix inside the site's protected area?
 *
 * Rules:
 *  - No site coordinates        → UNKNOWN (a site without a pin has no fence).
 *  - Fix that is not 'live'     → UNKNOWN. The guard app's 'cached' and
 *    'fallback_demo' fixes must never be reported as a verified presence —
 *    the demo fallback is literally the warehouse site's coordinates.
 *  - Accuracy worse than half the radius → UNKNOWN: the fix cannot tell
 *    inside from outside with any confidence.
 *  - Otherwise compare the haversine distance with the radius.
 */
export function evaluateGeofence(params: {
  latitude?: number | null;
  longitude?: number | null;
  siteLatitude?: number | null;
  siteLongitude?: number | null;
  radiusM?: number | null;
  accuracyM?: number | null;
  gpsSource?: string | null;
}): GeofenceEvaluation {
  const {
    latitude,
    longitude,
    siteLatitude,
    siteLongitude,
    radiusM,
    accuracyM,
    gpsSource,
  } = params;

  if (siteLatitude == null || siteLongitude == null) {
    return { status: 'UNKNOWN', distanceM: null, reason: 'NO_SITE_COORDS' };
  }
  if (latitude == null || longitude == null) {
    return { status: 'UNKNOWN', distanceM: null, reason: 'NO_POINT' };
  }
  if (gpsSource && gpsSource !== 'live') {
    return { status: 'UNKNOWN', distanceM: null, reason: 'NON_LIVE_FIX' };
  }

  const radius = radiusM && radiusM > 0 ? radiusM : DEFAULT_GEOFENCE_RADIUS_M;
  const distance = Math.round(
    distanceMeters(latitude, longitude, siteLatitude, siteLongitude),
  );

  if (accuracyM != null && accuracyM > radius / 2) {
    return { status: 'UNKNOWN', distanceM: distance, reason: 'LOW_ACCURACY' };
  }

  return {
    status: distance <= radius ? 'INSIDE' : 'OUTSIDE',
    distanceM: distance,
  };
}
