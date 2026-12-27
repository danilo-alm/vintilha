import { useEffect, useState } from "react";
import { addMonths } from "../domain/card";

export interface TermsImpactRow {
  cycle: string;
  closing: string;
  due: string;
  newClosing: string;
  newDue: string;
  changes: boolean;
  preserved: boolean;
}
type Preview = { key: string; invoices?: TermsImpactRow[]; failed?: boolean };
type Request = (path: string, init: RequestInit) => Promise<Response>;
const sameOrigin: Request = (path, init) => fetch(path, init);

/** Re-reads the impact whenever the days or the starting invoice change; stale answers are dropped. */
export function useTermsPreview(
  cardId: string,
  next: { closingDay: number; dueDay: number; fromCycle: string } | null,
  /** How the server is reached; it must be the same function on every render. */
  request: Request = sameOrigin,
) {
  const key = next
    ? `${next.closingDay}|${next.dueDay}|${next.fromCycle}`
    : null;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Preview | null>(null);
  useEffect(() => {
    if (!key) return;
    const [closingDay, dueDay, fromCycle] = key.split("|");
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await request(`/api/cards/${cardId}/terms-preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abort.signal,
          body: JSON.stringify({
            closingDay: Number(closingDay),
            dueDay: Number(dueDay),
            fromCycle,
          }),
        });
        if (!response.ok) throw new Error("preview");
        const body = (await response.json()) as { invoices: TermsImpactRow[] };
        setResult({ key, invoices: body.invoices });
      } catch {
        if (!abort.signal.aborted) setResult({ key, failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [cardId, key, attempt, request]);
  const current = result?.key === key ? result : null;
  return {
    invoices: current?.invoices ?? null,
    failed: current?.failed ?? false,
    retry: () => {
      setResult(null);
      setAttempt((value) => value + 1);
    },
  };
}

/** Invoices the new days can start from: the known ones and the next three. */
export const termsCycles = (
  cycles: readonly string[],
  current: string,
  fromCycle: string,
) =>
  [
    ...new Set([
      ...cycles,
      current,
      addMonths(current, 1),
      addMonths(current, 2),
      addMonths(current, 3),
      fromCycle,
    ]),
  ].sort((a, b) => b.localeCompare(a));
