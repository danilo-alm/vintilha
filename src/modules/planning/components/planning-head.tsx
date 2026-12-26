"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AreaHead } from "@/components/ui/area-nav";
import { Notice } from "@/components/ui/notice";

const tabs = [
  ["", "tab_overview"],
  ["agenda", "nav_agenda"],
  ["budgets", "tab_budgets"],
  ["goals", "nav_goals"],
  ["projection", "nav_projection"],
] as const;

/** Where the page puts its tools: on the line of the strip, which belongs to the layout. */
const ToolsPlace = createContext<HTMLElement | null>(null);

/**
 * The top of the planning pages: one title and the strip, which stay while the pages change under
 * them, so that the mark travels from one name to the next.
 */
export function PlanningArea({ children }: { children: ReactNode }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const [place, setPlace] = useState<HTMLElement | null>(null);
  // The envelopes are inside the budgets: the second part of the address says which page it is.
  const current = usePathname().split("/")[3] ?? "";
  return (
    <ToolsPlace.Provider value={place}>
      <AreaHead
        title={t("title")}
        label={t("sections")}
        items={tabs.map(([tab, name]) => ({
          href: `/app/planning${tab ? `/${tab}` : ""}`,
          label: t(name),
          short: tab === "budgets" ? p("limitsTab") : undefined,
          current: current === tab,
        }))}
        period={
          <div
            ref={setPlace}
            className="flex items-center gap-3 pb-1.5 empty:hidden max-lg:hidden"
          />
        }
      />
      {children}
    </ToolsPlace.Provider>
  );
}

/**
 * The tools of a planning page, on the line of the strip. Below `lg` they have a row of their own,
 * in the shorter form of `compact`.
 */
export function PlanningTools({
  tools,
  compact,
}: {
  tools: ReactNode;
  compact: ReactNode;
}) {
  const place = useContext(ToolsPlace);
  return (
    <>
      {place && createPortal(tools, place)}
      <div className="mb-3 sm:mb-4 lg:hidden">{compact}</div>
    </>
  );
}

/** A planning page that could not be read. */
export function PlanningFailure({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("Planning");
  return (
    <Notice tone="danger" role="alert">
      {t("loadError")}{" "}
      <button
        type="button"
        className="font-medium underline underline-offset-2"
        onClick={onRetry}
      >
        {t("retry")}
      </button>
    </Notice>
  );
}
