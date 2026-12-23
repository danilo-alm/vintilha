"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fieldPanel } from "@/components/ui/field-styles";
import { SuggestionInput } from "@/components/ui/suggestion-input";
import { cn } from "@/lib/utils";
import { assetDetailsOfKind, type AssetKind } from "../domain/portfolio";

export interface TickerSuggestion {
  symbol: string;
  name: string | null;
  kind: AssetKind;
  /** The person's asset with this ticker, when they already registered it. */
  assetId: string | null;
}
type Search =
  | { status: "idle" | "loading" }
  | { status: "found"; tickers: TickerSuggestion[] }
  | { status: "unavailable" };

/** Wait for a pause in typing before querying the exchange. */
const debounce = 350;
const searchable = (text: string) => text.trim().length >= 2;

/**
 * The ticker field, which also searches the exchange listing by ticker or company name. It stays
 * a plain text field: what the person types is the ticker unless they choose a suggestion.
 * The search status floats over the fields below, like the list.
 */
export function TickerCombobox({
  id,
  value,
  onValueChange,
  onChoose,
  onAvailability,
}: {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  onChoose: (suggestion: TickerSuggestion) => void;
  /** Called with false when the search cannot answer, so the form can say so beside its fields. */
  onAvailability?: (available: boolean) => void;
}) {
  const t = useTranslations("Investments");
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const cache = useRef(new Map<string, TickerSuggestion[]>());
  const availability = useRef(onAvailability);
  useEffect(() => {
    availability.current = onAvailability;
  });

  useEffect(() => {
    if (query === null || !searchable(query)) return;
    const text = query.trim();
    const cached = cache.current.get(text.toUpperCase());
    const controller = new AbortController();
    const timer = window.setTimeout(
      async () => {
        if (cached) {
          setSearch({ status: "found", tickers: cached });
          availability.current?.(true);
          return;
        }
        try {
          const response = await fetch(
            `/api/investments/tickers?q=${encodeURIComponent(text)}`,
            { signal: controller.signal },
          );
          const body = response.ok ? await response.json() : null;
          if (controller.signal.aborted) return;
          if (body?.status !== "found" || !Array.isArray(body.tickers)) {
            setSearch({ status: "unavailable" });
            availability.current?.(false);
            return;
          }
          cache.current.set(text.toUpperCase(), body.tickers);
          setSearch({ status: "found", tickers: body.tickers });
          availability.current?.(true);
        } catch {
          if (controller.signal.aborted) return;
          setSearch({ status: "unavailable" });
          availability.current?.(false);
        }
      },
      cached ? 0 : debounce,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const tickers = search.status === "found" ? search.tickers : [];
  const expanded = open && query !== null && searchable(query);
  const showList = expanded && tickers.length > 0;

  return (
    <SuggestionInput
      id={id}
      autoCapitalize="characters"
      spellCheck={false}
      maxLength={40}
      placeholder={t("tickerPlaceholder")}
      leading={<Search aria-hidden="true" />}
      value={value}
      onValueChange={(next) => {
        onValueChange(next);
        setQuery(next);
        setSearch({ status: searchable(next) ? "loading" : "idle" });
      }}
      options={tickers}
      open={expanded}
      onOpenChange={setOpen}
      optionKey={({ symbol }) => symbol}
      onChoose={(suggestion) => {
        onChoose(suggestion);
        setQuery(null);
        setSearch({ status: "idle" });
      }}
      listLabel={t("tickerSuggestions")}
      renderOption={(ticker) => (
        <>
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="text-[13px] font-semibold">{ticker.symbol}</span>
            <Badge>
              {t(`class_${assetDetailsOfKind(ticker.kind).assetClass}`)}
            </Badge>
            {ticker.assetId && (
              <Badge tone="warning">{t("tickerRegistered")}</Badge>
            )}
          </span>
          {ticker.name && (
            <span className="truncate text-xs text-muted-foreground">
              {ticker.name}
            </span>
          )}
        </>
      )}
    >
      <p
        role="status"
        className={
          expanded && !showList && search.status !== "unavailable"
            ? cn(
                "absolute inset-x-0 top-full z-20 mt-1 px-3 py-2 text-xs",
                fieldPanel,
              )
            : "sr-only"
        }
      >
        {!expanded ? (
          ""
        ) : search.status === "loading" ? (
          t("tickerSearching")
        ) : search.status === "found" ? (
          tickers.length ? (
            <span className="sr-only">
              {t("tickerResults", { count: tickers.length })}
            </span>
          ) : (
            <span className="text-muted-foreground">{t("tickerNoMatch")}</span>
          )
        ) : (
          <span className="sr-only">{t("tickerSearchUnavailable")}</span>
        )}
      </p>
    </SuggestionInput>
  );
}
