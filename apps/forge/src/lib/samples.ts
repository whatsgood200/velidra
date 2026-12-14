// The sample reports a judge can load into a project. Their requests are
// written for the demo app; the loader swaps in the site's own demo tenant.

import fixtures from "../fixtures/samples.json";

export interface Sample {
  id: string;
  summary: string;
  description: string;
}

const data = fixtures as { host: string; tenant: string; samples: Sample[] };

export const SAMPLES: Sample[] = data.samples.map(({ id, summary, description }) => ({ id, summary, description }));

/** Rewrites a sample's requests for one site's demo tenant. */
export function forTenant(text: string, tenant: string): string {
  return text.replaceAll(`/t/${data.tenant}/`, `/t/${tenant}/`);
}

/** The tenant inside a demo target's smoke path, e.g. "/t/s1a2b3/api/me". */
export function tenantOf(smokePath: string): string | null {
  return /^\/t\/([a-z0-9]{8,40})\//.exec(smokePath)?.[1] ?? null;
}
