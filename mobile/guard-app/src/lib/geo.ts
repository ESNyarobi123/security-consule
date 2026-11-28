/**
 * LINDO — client-side mirror of the server geofence rules
 * (backend/libs/shared/utils/geo.util.ts). The server is the source of truth;
 * this copy only drives the pre-submit feedback in the app.
 */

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

export const DEFAULT_GEOFENCE_RADIUS_M = 100;

export type GeofenceStatus = 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';

export type GeofenceEvaluation = {
  status: GeofenceStatus;
  distanceM: number | null;
  reason?: 'NO_SITE_COORDS' | 'NO_POINT' | 'NON_LIVE_FIX' | 'LOW_ACCURACY';
};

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

/** Short Swahili copy for the pre-submit banner. */
export function geofenceCopy(
  fence: GeofenceEvaluation,
  siteName?: string | null,
): { text: string; tone: 'ok' | 'warn' | 'info' } {
  switch (fence.status) {
    case 'INSIDE':
      return {
        text: `Uko ndani ya lindo${siteName ? ` (${siteName})` : ''} — ${fence.distanceM}m kutoka kituo.`,
        tone: 'ok',
      };
    case 'OUTSIDE':
      return {
        text: `⚠ Uko nje ya lindo${siteName ? ` (${siteName})` : ''} — ${fence.distanceM}m kutoka kituo. Itarekodiwa kama OUTSIDE.`,
        tone: 'warn',
      };
    default: {
      const why =
        fence.reason === 'NON_LIVE_FIX'
          ? 'GPS si live (cached/fallback)'
          : fence.reason === 'LOW_ACCURACY'
            ? 'GPS haina usahihi wa kutosha'
            : fence.reason === 'NO_SITE_COORDS'
              ? 'site haina eneo lililowekwa'
              : 'hakuna GPS';
      return {
        text: `Hali ya lindo haijulikani — ${why}. Itarekodiwa kama UNKNOWN.`,
        tone: 'info',
      };
    }
  }
}
