import type { Page } from "@playwright/test";

/** Routes that answered whole screens before entity sync; the browser must not read them. */
export const projectionRoutes = [
  /^\/api\/accounts$/u,
  /^\/api\/accounts\/balances$/u,
  /^\/api\/ledger\/entries$/u,
  /^\/api\/cards\/collection$/u,
  /^\/api\/overview\/page$/u,
  /^\/api\/planning\/summary$/u,
  /^\/api\/planning\/pages\/[a-z]+$/u,
  /^\/api\/investments\/home$/u,
  /^\/api\/investments\/net-worth\/page$/u,
  /^\/api\/investments\/assets\/[^/]+\/page$/u,
  /^\/api\/imports$/u,
  /^\/api\/sharing\/[^/]+\/page$/u,
  /^\/api\/reconciliations\/[^/]+\/page$/u,
  /^\/api\/imports\/[^/]+\/page$/u,
  /^\/api\/accounts\/[^/]+\/page$/u,
  /^\/api\/cards\/[^/]+\/page$/u,
];

/** Counts the snapshot reads (and the collections each asks) and any projection read. */
export function watchEntityReads(page: Page) {
  const reads = {
    projection: [] as string[],
    snapshots: 0,
    asked: [] as string[],
  };
  page.on("request", (request) => {
    if (request.method() !== "GET") return;
    const url = new URL(request.url());
    if (url.pathname === "/api/sync/snapshot") {
      reads.snapshots += 1;
      reads.asked.push(url.searchParams.get("collections") ?? "");
    }
    if (projectionRoutes.some((route) => route.test(url.pathname)))
      reads.projection.push(url.pathname);
  });
  return reads;
}
