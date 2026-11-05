import type { AuditCategory } from "../domain/audit";

export interface AuditFilterValues {
  category?: AuditCategory;
  action?: string;
  account?: string;
  from?: string;
  to?: string;
}
/** Filters only: a page position never survives a change of what is being listed. */
export function auditHref(
  values: AuditFilterValues,
  base = "/admin/audit",
  extra: Record<string, string> = {},
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...values, ...extra }))
    if (value) params.set(key, value);
  const search = params.toString();
  return search ? `${base}?${search}` : base;
}
