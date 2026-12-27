import { useCallback, useEffect, useState } from "react";
import { useLocale } from "use-intl";
import { withMinusSign } from "@/lib/format-money";
import type { InvestmentMarket } from "@/modules/investments/application/market";
import { api } from "~/session/api";

export type AssetMarketView = Awaited<ReturnType<InvestmentMarket["asset"]>>;
export type EligibleMarket = Extract<AssetMarketView, { eligible: true }>;
export type MarketState =
  | { status: "off" | "loading" | "failed" }
  | { status: "ready"; view: AssetMarketView };

/** The delayed public price of an asset, asked after the page is on screen. */
export function useAssetMarket(assetId: string, enabled: boolean) {
  const [state, setState] = useState<MarketState>({
    status: enabled ? "loading" : "off",
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await api(
          `/api/investments/assets/${assetId}/market`,
          {
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new Error("market");
        const view = (await response.json()) as AssetMarketView;
        if (!controller.signal.aborted) setState({ status: "ready", view });
      } catch {
        if (!controller.signal.aborted) setState({ status: "failed" });
      }
    })();
    return () => controller.abort();
  }, [assetId, enabled, attempt]);
  const read = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, read };
}

/** Dates and rates of the market, read in the exchange's clock. */
export function useMarketFormat() {
  const locale = useLocale();
  const civil = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(
      new Date(`${date}T12:00:00Z`),
    );
  return {
    day: (date: string) =>
      civil(date, { day: "2-digit", month: "2-digit", year: "numeric" }),
    dayShort: (date: string) =>
      civil(date, { day: "2-digit", month: "2-digit" }),
    instant: (iso: string) =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(iso)),
    percent: (points: string) =>
      withMinusSign(
        new Intl.NumberFormat(locale, {
          style: "percent",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
          signDisplay: "exceptZero",
        }).format(Number(points) / 100),
      ),
  };
}
