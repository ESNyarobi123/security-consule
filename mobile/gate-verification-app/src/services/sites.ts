import { apiRequest } from '@/services/api';

export type SiteSummary = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
};

export type GateSummary = {
  id: string;
  siteId: string;
  code: string;
  name: string;
  gateType: string;
  isActive: boolean;
};

function toSummary(site: SiteSummary): SiteSummary {
  return {
    id: site.id,
    code: site.code,
    name: site.name,
    isActive: site.isActive,
  };
}

/** Sites this officer is allowed to work, via GET /enterprise/sites. */
export async function listActiveSites(): Promise<SiteSummary[]> {
  const sites = await apiRequest<SiteSummary[]>('/enterprise/sites');
  return (Array.isArray(sites) ? sites : [])
    .filter((site) => site?.id && site.isActive !== false)
    .map(toSummary);
}

/** Resolve gates via GET /enterprise/gates?siteId= */
export async function listGatesForSite(siteId: string): Promise<GateSummary[]> {
  const gates = await apiRequest<GateSummary[]>(
    `/enterprise/gates?siteId=${encodeURIComponent(siteId)}`,
  );
  return Array.isArray(gates) ? gates.filter((g) => g.isActive !== false) : [];
}
