"use client";
import { Suspense, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

function Progress() {
  const t = useTranslations("TopBar");
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [active, setActive] = useState(false);
  // The route (or its filters) changed: the destination has arrived.
  const where = `${pathname}?${search}`;
  const [lastWhere, setLastWhere] = useState(where);
  if (lastWhere !== where) {
    setLastWhere(where);
    setActive(false);
  }
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (
        !anchor ||
        (anchor.target && anchor.target !== "_self") ||
        anchor.hasAttribute("download")
      )
        return;
      const url = new URL(anchor.href, window.location.href);
      if (
        url.origin !== window.location.origin ||
        url.hash ||
        url.pathname + url.search ===
          window.location.pathname + window.location.search
      )
        return;
      setActive(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-navigating", active);
    if (!active) return;
    // Safety net: never leave the indicator on if the navigation is abandoned.
    const timer = setTimeout(() => setActive(false), 30_000);
    return () => clearTimeout(timer);
  }, [active]);
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-1 overflow-hidden transition-opacity duration-200"
        style={{ opacity: active ? 1 : 0 }}
      >
        <div className="nav-progress h-full w-2/5 rounded-full bg-primary" />
      </div>
      <p role="status" className="sr-only">
        {active ? t("loadingPage") : ""}
      </p>
    </>
  );
}
/** Instant feedback for any internal link while the server prepares the next page. */
export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <Progress />
    </Suspense>
  );
}
