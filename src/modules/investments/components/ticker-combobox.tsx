"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fieldPanel } from "@/components/ui/field-styles";
import { useFloatingPlacement } from "@/components/ui/floating-panel";
import { Input } from "@/components/ui/input";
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

/** The options, over the edge of the dialog and as wide as the field. */
function Suggestions({
  anchor,
  list,
  id,
  label,
  children,
}: {
  anchor: HTMLElement;
  list: RefObject<HTMLUListElement | null>;
  id: string;
  label: string;
  children: ReactNode;
}) {
  useFloatingPlacement(list, anchor, true);
  return createPortal(
    <ul
      ref={list}
      id={id}
      role="listbox"
      aria-label={label}
      className={cn(
        "more-below fixed z-50 overflow-y-auto overscroll-contain p-1",
        fieldPanel,
      )}
    >
      {children}
    </ul>,
    anchor.closest("dialog") ?? document.body,
  );
}

/** Wait for a pause in typing before querying the exchange. */
const debounce = 350;
const searchable = (text: string) => text.trim().length >= 2;

/**
 * The ticker field, which also searches the exchange listing by ticker or company name. It stays
 * a plain text field: what the person types is the ticker unless they choose a suggestion.
 * Follows the ARIA combobox pattern. List and search status float over the fields below, so the
 * dialog around them keeps its size while suggestions come and go; the list may leave the dialog,
 * whose edge would cut it.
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
  const listId = useId();
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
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
  const optionId = (index: number) => `${listId}-option-${index}`;
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (showList && active >= 0)
      list.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [active, showList]);
  function choose(index: number) {
    const suggestion = tickers[index];
    if (!suggestion) return;
    onChoose(suggestion);
    setOpen(false);
    setActive(-1);
    setQuery(null);
    setSearch({ status: "idle" });
  }

  return (
    <div ref={setAnchor} className="relative min-w-0">
      <Input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={
          showList && active >= 0 ? optionId(active) : undefined
        }
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={40}
        placeholder={t("tickerPlaceholder")}
        leading={<Search aria-hidden="true" />}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          onValueChange(next);
          setQuery(next);
          setActive(-1);
          setOpen(true);
          setSearch({ status: searchable(next) ? "loading" : "idle" });
        }}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (!tickers.length) return;
            event.preventDefault();
            setOpen(true);
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((current) =>
              current < 0
                ? step > 0
                  ? 0
                  : tickers.length - 1
                : (current + step + tickers.length) % tickers.length,
            );
          } else if (event.key === "Enter" && showList && active >= 0) {
            event.preventDefault();
            choose(active);
          } else if (event.key === "Escape" && showList) {
            // Closing the list must not also close the dialog around it.
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            setActive(-1);
          }
        }}
      />
      {showList && anchor && (
        <Suggestions
          // Another answer has another height, so it is placed again.
          key={tickers.map(({ symbol }) => symbol).join()}
          anchor={anchor}
          list={list}
          id={listId}
          label={t("tickerSuggestions")}
        >
          {tickers.map((ticker, index) => (
            <li
              key={ticker.symbol}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              // Pressing must not blur the field first, or the list closes before the choice lands.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse") setActive(index);
              }}
              className={cn(
                "flex min-h-11 cursor-pointer flex-col justify-center rounded-md px-2.5 py-1.5 pointer-fine:min-h-9",
                index === active &&
                  "bg-subtle forced-colors:outline-2 forced-colors:-outline-offset-2 forced-colors:outline-[Highlight]",
              )}
            >
              <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="text-[13px] font-semibold">
                  {ticker.symbol}
                </span>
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
            </li>
          ))}
        </Suggestions>
      )}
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
    </div>
  );
}
