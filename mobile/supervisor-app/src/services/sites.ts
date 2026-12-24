import AsyncStorage from '@react-native-async-storage/async-storage';
import { SELECTED_SITE_KEY } from '@/constants/config';
import { apiRequest } from '@/services/api';

export type SiteSummary = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
};

export async function listSites(): Promise<SiteSummary[]> {
  const rows = await apiRequest<SiteSummary[]>('/enterprise/sites');
  const list = Array.isArray(rows) ? rows : [];
  return list.filter((s) => s.isActive !== false);
}

/**
 * LINDO — update a site's geofence. The pin needs BOTH coordinates (the
 * backend rejects one without the other); the radius is independent and must
 * be a whole number between 30 and 5000 metres.
 */
export type SiteGeofenceUpdate = {
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusM?: number;
};

export async function updateSiteGeofence(
  id: string,
  body: SiteGeofenceUpdate,
): Promise<SiteSummary> {
  return apiRequest<SiteSummary>(
    `/enterprise/sites/${encodeURIComponent(id)}`,
    { method: 'PATCH', body },
  );
}

/** Anything with the site identity fields (supervisor sites, site summaries). */
export type SiteLabelSource = { id: string; code: string; name: string };

export function siteLabel(
  site: SiteLabelSource | undefined,
  fallbackId?: string,
): string {
  if (site) return `${site.code} — ${site.name}`;
  if (fallbackId) return `Site ${fallbackId.slice(0, 8)}`;
  return 'Unknown site';
}

/** Site id → "CODE — Name" for rows that only carry a siteId. */
export function siteLabelMap(
  sites: SiteLabelSource[],
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const s of sites) map[s.id] = siteLabel(s);
  return map;
}

export async function getSelectedSiteId(): Promise<string | null> {
  return AsyncStorage.getItem(SELECTED_SITE_KEY);
}

export async function setSelectedSiteId(id: string): Promise<void> {
  await AsyncStorage.setItem(SELECTED_SITE_KEY, id);
}
