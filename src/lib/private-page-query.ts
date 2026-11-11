"use client";

import { useQuery, type QueryKey } from "@tanstack/react-query";

export class PrivatePageQueryError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | null,
  ) {
    super(`Private page query failed: ${status}`);
  }
}

async function privateJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new PrivatePageQueryError(
      response.status,
      typeof body?.error === "string" ? body.error : null,
    );
  }
  return response.json() as Promise<T>;
}

/** Detail routes use the same private, memory-only query client as collections. */
export function usePrivatePageQuery<T>(queryKey: QueryKey, url: string) {
  return useQuery({ queryKey, queryFn: () => privateJson<T>(url) });
}
