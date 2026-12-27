"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { flushSync } from "react-dom";
import {
  contrastChoices,
  contrastIcons,
  contrastLabels,
  setContrast,
  useContrast,
} from "@/lib/contrast";
import {
  Globe,
  LoaderCircle,
  LogOut,
  Monitor,
  Moon,
  MoreHorizontal,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { NotificationsIcon, type IconComponent } from "@/components/icons";
import { saveLocale } from "@/app/actions";
import { Toaster } from "@/components/ui/toaster";
import { EyeIcon } from "@/components/ui/eye-icon";
import { SelectionSlide } from "@/components/ui/selection-slide";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import {
  Dropdown,
  MenuItem,
  MenuLabel,
  MenuLink,
  MenuSeparator,
} from "@/components/ui/dropdown";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { crossfade } from "@/lib/motion";
import { useChangeMotion } from "@/lib/use-change-motion";
import { useHydrated } from "@/lib/use-hydrated";
import { clearPrivateQueryCache } from "@/lib/private-query-client";
import { cn } from "@/lib/utils";
import { NotificationUnreadCountContext } from "@/modules/notifications/components/unread-count-context";

export interface NavigationItem {
  href: string;
  label: string;
  icon: IconComponent;
  matchPrefix?: boolean;
  /** The address over every page of the area, when `href` is only the first of them. */
  area?: string;
  /**
   * Short name in the bottom bar of a narrow screen. The main destinations stay in sight there and
   * the drawer keeps the rest; an area that marks none has only the drawer.
   */
  tab?: string;
  /** Sidebar heading. Consecutive items that share it form one group. */
  section?: string;
}

function sectionsOf(items: readonly NavigationItem[]) {
  const sections: { title?: string; items: NavigationItem[] }[] = [];
  for (const item of items) {
    const last = sections.at(-1);
    if (last && last.title === item.section) last.items.push(item);
    else sections.push({ title: item.section, items: [item] });
  }
  return sections;
}

const iconButton =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-muted-foreground transition-colors pointer-fine:min-h-9 pointer-fine:min-w-9 hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** One destination of the bottom bar: the whole cell is the target. */
const barItem =
  "relative flex h-14 flex-col items-center min-w-11 justify-center gap-0.5 px-1 text-xs max-[22.5rem]:px-0 leading-4 font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-[linear-gradient(var(--primary),var(--primary))] aria-[current=page]:bg-[length:calc(100%-0.5rem)_2px] aria-[current=page]:bg-top aria-[current=page]:bg-no-repeat aria-[current=page]:text-primary";

/** The same mark for the button that holds the current page inside. */
const barCurrent =
  "bg-[linear-gradient(var(--primary),var(--primary))] bg-[length:calc(100%-0.5rem)_2px] bg-top bg-no-repeat text-primary";

/** Child of a Link: swaps its icon for a spinner while that navigation is pending. */
function NavIcon({
  icon: Icon,
  size = "size-[18px] shrink-0",
}: {
  icon: IconComponent;
  size?: string;
}) {
  const { pending } = useLinkStatus();
  return pending ? (
    <LoaderCircle
      aria-hidden="true"
      data-asked=""
      className={cn(size, "animate-spin motion-reduce:animate-none")}
    />
  ) : (
    <Icon aria-hidden="true" className={size} />
  );
}

export function PrivacyToggle() {
  const t = useTranslations("Common");
  const { hidden, setHidden } = useFinancialPrivacy();
  const ready = useHydrated();
  return (
    <button
      type="button"
      aria-pressed={ready ? hidden : false}
      aria-label={t("hideValues")}
      title={t(hidden ? "showValues" : "hideValues")}
      disabled={!ready}
      onClick={() => setHidden((value) => !value)}
      className={cn(iconButton, hidden && "bg-primary-soft text-primary")}
    >
      <EyeIcon crossed={hidden} className="size-[18px]" />
    </button>
  );
}

export function LanguageMenu({ compact = false }: { compact?: boolean } = {}) {
  const t = useTranslations("Common");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const choose = (value: string, close: () => void) => {
    close();
    startTransition(async () => {
      await saveLocale(value);
    });
  };
  return (
    <Dropdown
      label={`${t("language")}: ${locale === "pt-BR" ? "PT" : "EN"}`}
      disabled={pending}
      trigger={
        <>
          {pending ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-[18px] animate-spin motion-reduce:animate-none"
            />
          ) : (
            <Globe aria-hidden="true" className="size-[18px]" />
          )}
          <span
            aria-hidden="true"
            className={cn(
              "hidden text-xs font-medium",
              !compact && "sm:inline",
            )}
          >
            {locale === "pt-BR" ? "PT" : "EN"}
          </span>
        </>
      }
    >
      {(close) => (
        <>
          <MenuLabel>{t("language")}</MenuLabel>
          <MenuItem
            checked={locale === "pt-BR"}
            onSelect={() => choose("pt-BR", close)}
          >
            {t("portuguese")}
          </MenuItem>
          <MenuItem
            checked={locale === "en"}
            onSelect={() => choose("en", close)}
          >
            {t("english")}
          </MenuItem>
        </>
      )}
    </Dropdown>
  );
}

/** What the colors look like on this device. It works signed out too, beside the language. */
export function ThemeMenu() {
  const t = useTranslations("Common");
  const { theme, setTheme } = useTheme();
  const contrast = useContrast();
  const ready = useHydrated();
  const current = ready ? (theme ?? "system") : "system";
  const Icon = current === "dark" ? Moon : current === "light" ? Sun : Monitor;
  const options = [
    { value: "system", label: t("system"), icon: Monitor },
    { value: "light", label: t("light"), icon: Sun },
    { value: "dark", label: t("dark"), icon: Moon },
  ] as const;
  return (
    <Dropdown
      label={t("themeAndContrast")}
      disabled={!ready}
      trigger={<Icon aria-hidden="true" className="size-[18px]" />}
    >
      {(close) => (
        <>
          <div role="group" aria-label={t("theme")}>
            <MenuLabel>{t("theme")}</MenuLabel>
            {options.map(({ value, label, icon: Option }) => (
              <MenuItem
                key={value}
                checked={current === value}
                icon={<Option className="size-4" />}
                onSelect={() => {
                  close();
                  crossfade(() => flushSync(() => setTheme(value)));
                }}
              >
                {label}
              </MenuItem>
            ))}
          </div>
          <MenuSeparator />
          <div role="group" aria-label={t("contrast")}>
            <MenuLabel>{t("contrast")}</MenuLabel>
            {contrastChoices.map((value) => {
              const Option = contrastIcons[value];
              return (
                <MenuItem
                  key={value}
                  checked={contrast === value}
                  icon={<Option className="size-4" />}
                  onSelect={() => {
                    close();
                    crossfade(() => setContrast(value));
                  }}
                >
                  {t(contrastLabels[value])}
                </MenuItem>
              );
            })}
          </div>
        </>
      )}
    </Dropdown>
  );
}

/** What the account menu says. The administrator has no workspace, or settings. */
export interface AccountMenuContent {
  title: string;
  description: string;
  links: boolean;
}

function AccountMenu({ content }: { content?: AccountMenuContent }) {
  const t = useTranslations("IdentityFlow");
  const bar = useTranslations("TopBar");
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  return (
    <Dropdown
      label={bar("accountMenu")}
      triggerClassName="rounded-full bg-subtle text-foreground"
      trigger={<UserRound aria-hidden="true" className="size-[18px]" />}
    >
      {(close) => (
        <>
          <div className="px-3 pt-2 pb-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
              {content?.title ?? t("workspace")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {content?.description ?? t("scope")}
            </p>
          </div>
          <MenuSeparator />
          {(content?.links ?? true) && (
            <>
              <MenuLink
                href="/app/settings"
                icon={<Settings className="size-4" />}
                onSelect={close}
              >
                {bar("settings")}
              </MenuLink>
              <MenuSeparator />
            </>
          )}
          <MenuItem
            danger
            disabled={state === "pending"}
            icon={
              state === "pending" ? (
                <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <LogOut className="size-4" />
              )
            }
            onSelect={async () => {
              setState("pending");
              try {
                const response = await fetch("/api/auth/sign-out", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: "{}",
                });
                if (!response.ok) throw new Error();
                clearPrivateQueryCache();
                // Full navigation discards the previous identity's client state.
                window.location.assign(
                  new URL("/login", window.location.origin).href,
                );
              } catch {
                setState("failed");
              }
            }}
          >
            {state === "pending" ? bar("signingOut") : t("logout")}
          </MenuItem>
          {state === "failed" && (
            <p role="alert" className="px-3 pb-2 text-xs text-danger">
              {t("failure")}
            </p>
          )}
        </>
      )}
    </Dropdown>
  );
}

function isActive(pathname: string, item: NavigationItem) {
  const area = item.area ?? item.href;
  return (
    pathname === area || (!!item.matchPrefix && pathname.startsWith(`${area}/`))
  );
}

/** The number is optional: when the count could not be read the bell still leads to the center. */
function NotificationsBell({
  href,
  count,
  active,
}: {
  href: string;
  count: number | null;
  active: boolean;
}) {
  const t = useTranslations("TopBar");
  const label =
    count === null ? t("notifications") : t("notificationsUnread", { count });
  const badge = useChangeMotion<HTMLSpanElement, number | null>(
    count,
    (previous) =>
      (count ?? 0) > (previous ?? 0)
        ? [{ transform: "scale(0.5)" }, { transform: "none" }]
        : null,
    "enter",
  );
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      aria-current={active ? "page" : undefined}
      className={cn(
        iconButton,
        "relative",
        active && "bg-primary-soft text-primary",
      )}
    >
      <NotificationsIcon aria-hidden="true" className="size-5" />
      {count !== null && count > 0 && (
        <span
          ref={badge}
          aria-hidden="true"
          className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.6875rem] leading-none font-semibold text-card tabular-nums pointer-fine:end-0 pointer-fine:top-0"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

/** A modal drawer keeps every module and group reachable on mobile and tablet. Its button sits in
    the top bar, or ends the bottom bar as "More" when the area has main destinations there. */
function MobileNavigation({
  items,
  pathname,
  label,
  brand,
  inBar = false,
}: {
  items: readonly NavigationItem[];
  pathname: string;
  label: string;
  brand: ReactNode;
  inBar?: boolean;
}) {
  const t = useTranslations("Areas");
  // A tap before hydration would be lost; the button stays disabled until then.
  const ready = useHydrated();
  const id = useId();
  // The bar shows where one is; when that place is only in the drawer, "More" stands for it.
  const inside =
    inBar && items.some((item) => !item.tab && isActive(pathname, item));
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  if (open && !rendered) setRendered(true);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocusWithRing = useRef(false);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useExitAnimation(dialog, rendered && !open, () => setRendered(false));

  useEffect(() => {
    if (!rendered || !dialog) return;

    const triggerElement = trigger.current;
    const previousOverflow = document.body.style.overflow;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    dialog.showModal();
    document.body.style.overflow = "hidden";
    dialog.focus({ preventScroll: true });

    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      const visibleTrigger = triggerElement?.getClientRects().length
        ? triggerElement
        : null;
      const desktopCurrentLink = document.querySelector<HTMLElement>(
        'aside nav a[aria-current="page"]',
      );
      if (visibleTrigger) {
        visibleTrigger.toggleAttribute(
          "data-suppress-focus-ring",
          !restoreFocusWithRing.current,
        );
        visibleTrigger.focus({ preventScroll: true });
      } else {
        triggerElement?.removeAttribute("data-suppress-focus-ring");
        desktopCurrentLink?.focus({ preventScroll: true });
      }
    };
  }, [dialog, rendered]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={
          inBar ? `${t("more")}: ${t("openNavigation")}` : t("openNavigation")
        }
        aria-controls={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={!ready}
        onPointerDown={() => {
          restoreFocusWithRing.current = false;
        }}
        onKeyDown={() => {
          restoreFocusWithRing.current = true;
          trigger.current?.removeAttribute("data-suppress-focus-ring");
        }}
        onBlur={(event) =>
          event.currentTarget.removeAttribute("data-suppress-focus-ring")
        }
        onClick={() => setOpen(true)}
        className={cn(
          inBar
            ? cn(barItem, "w-full", inside && barCurrent)
            : cn(iconButton, "shrink-0 text-foreground"),
          "data-[suppress-focus-ring]:focus-visible:outline-none",
        )}
      >
        <MoreHorizontal aria-hidden="true" className="size-[22px]" />
        {inBar && <span>{t("more")}</span>}
      </button>
      <dialog
        ref={setDialog}
        id={id}
        data-state={open ? "open" : "closing"}
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        data-dialog-initial-focus=""
        className="night modal-backdrop motion-drawer fixed inset-y-0 start-0 m-0 h-dvh max-h-dvh w-[84vw] max-w-[22rem] overflow-hidden border-e border-divider bg-background p-0 text-foreground lg:hidden"
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onPointerDown={() => {
          restoreFocusWithRing.current = false;
        }}
        onKeyDown={() => {
          restoreFocusWithRing.current = true;
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
      >
        <div className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          <header className="grid min-h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-divider px-4">
            <div className="col-start-2" onClick={() => setOpen(false)}>
              {brand}
            </div>
            <button
              type="button"
              aria-label={t("closeNavigation")}
              onClick={() => setOpen(false)}
              className={cn(iconButton, "col-start-3 justify-self-end")}
            >
              <X aria-hidden="true" className="size-[18px]" />
            </button>
          </header>
          <div className="px-4 pt-4 pb-2">
            <h2 id={`${id}-title`} className="text-base font-semibold">
              {t("areas")}
            </h2>
          </div>
          <nav
            aria-label={label}
            className="module-navigation-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-4"
          >
            <div className="space-y-4">
              {sectionsOf(items).map((section, index) => (
                <div key={section.title ?? index}>
                  {section.title && (
                    <p
                      id={`${id}-section-${index}`}
                      className="px-2.5 pb-1 text-xs text-muted-foreground"
                    >
                      {section.title}
                    </p>
                  )}
                  <ul
                    aria-labelledby={
                      section.title ? `${id}-section-${index}` : undefined
                    }
                    className="space-y-0.5"
                  >
                    {section.items.map((item) => {
                      const active = isActive(pathname, item);
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            onClick={() => setOpen(false)}
                            className={cn(
                              "flex min-h-11 items-center gap-3 rounded-control px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                              active
                                ? "bg-primary-soft text-primary"
                                : "text-muted-foreground hover:bg-subtle hover:text-foreground",
                            )}
                          >
                            <NavIcon icon={item.icon} />
                            <span className="min-w-0 flex-1 truncate">
                              {item.label}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
        </div>
      </dialog>
    </>
  );
}

export function AppShell({
  navigation,
  account,
  homeHref,
  notifications,
  accountMenu,
  privacyToggle = true,
  languageMenu = false,
  children,
}: {
  navigation: readonly NavigationItem[];
  /** Signed-in areas show the account menu with sign-out. */
  account: boolean;
  homeHref: string;
  /** Shows the bell. `count` is null when it could not be read: the bell then has no number. */
  notifications?: { href: string; count: number | null };
  accountMenu?: AccountMenuContent;
  /** An area without financial values has nothing for this control to hide. */
  privacyToggle?: boolean;
  /** For areas without a settings page, where the language would otherwise be out of reach. */
  languageMenu?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("TopBar");
  const common = useTranslations("Common");
  const pathname = usePathname();
  const serverUnread = notifications?.count ?? null;
  const [notificationCountState, setNotificationCountState] = useState({
    source: serverUnread,
    count: serverUnread,
  });
  const unreadCount =
    notificationCountState.source === serverUnread
      ? notificationCountState.count
      : serverUnread;
  const notificationRequest = useRef<AbortController | null>(null);
  const setUnreadCount = (count: number | null) => {
    notificationRequest.current?.abort();
    setNotificationCountState({ source: serverUnread, count });
  };
  const notificationHref = notifications?.href;
  useEffect(() => {
    if (!notificationHref) return;
    const refresh = async () => {
      if (document.hidden || notificationRequest.current) return;
      const request = new AbortController();
      notificationRequest.current = request;
      try {
        const response = await fetch("/api/notifications/count", {
          cache: "no-store",
          signal: request.signal,
        });
        if (!response.ok) return;
        const { unread } = await response.json();
        if (
          !request.signal.aborted &&
          Number.isSafeInteger(unread) &&
          unread >= 0
        )
          setNotificationCountState({ source: serverUnread, count: unread });
      } catch {
        // Keep the last known count if an update fails.
      } finally {
        if (notificationRequest.current === request)
          notificationRequest.current = null;
      }
    };
    const interval = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      notificationRequest.current?.abort();
      notificationRequest.current = null;
    };
  }, [notificationHref, serverUnread]);
  const brand = (
    <Link
      href={homeHref}
      className="flex min-h-11 items-center gap-2 rounded-lg px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-9"
    >
      <BrandLogo night />
    </Link>
  );
  const tabs = navigation.filter((item) => item.tab);
  const drawer = (
    <MobileNavigation
      items={navigation}
      pathname={pathname}
      label={t("navigation")}
      brand={brand}
      inBar={tabs.length > 0}
    />
  );
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <a
        href="#main"
        className="fixed start-4 top-4 z-[80] -translate-y-32 rounded-control bg-primary p-3 text-primary-foreground underline focus:translate-y-0"
      >
        {common("skip")}
      </a>
      {/* Left menu: every area, grouped. */}
      <aside className="night hidden bg-background lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex h-14 items-center px-3.5">{brand}</div>
        <nav
          aria-label={t("navigation")}
          className="module-navigation-scroll flex-1 overflow-y-auto px-3 pt-1 pb-4"
        >
          <div data-sections="" className="relative isolate space-y-4">
            {sectionsOf(navigation).map((section, index) => (
              <div key={section.title ?? index}>
                {section.title && (
                  <p
                    id={`nav-section-${index}`}
                    className="px-2.5 pb-1 text-xs text-muted-foreground"
                  >
                    {section.title}
                  </p>
                )}
                <ul
                  aria-labelledby={
                    section.title ? `nav-section-${index}` : undefined
                  }
                  className="space-y-0.5"
                >
                  {section.items.map((item) => {
                    const active = isActive(pathname, item);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-label={item.label}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex min-h-11 items-center gap-2.5 rounded-control px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-8",
                            active
                              ? "bg-primary-soft text-primary"
                              : "text-muted-foreground hover:bg-subtle hover:text-foreground",
                          )}
                        >
                          <NavIcon icon={item.icon} />
                          <span className="min-w-0 truncate">{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          <SelectionSlide selector="[data-sections]" />
        </nav>
      </aside>
      <div className="min-w-0">
        {/* Top bar: icon controls only. */}
        <header className="night-narrow sticky top-0 z-30 border-b border-divider bg-background pt-[env(safe-area-inset-top)]">
          <div className="flex h-12 items-center gap-2 px-3 sm:px-5 lg:px-6">
            <div className="flex min-w-0 items-center gap-1 sm:gap-2 lg:hidden">
              {!tabs.length && drawer}
              {brand}
            </div>
            <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
              {languageMenu && <LanguageMenu />}
              <ThemeMenu />
              {privacyToggle && <PrivacyToggle />}
              {notifications && (
                <NotificationsBell
                  href={notifications.href}
                  count={unreadCount}
                  active={pathname.startsWith(notifications.href)}
                />
              )}
              {account && (
                <>
                  <span
                    aria-hidden="true"
                    className="mx-1 hidden h-5 w-px bg-divider sm:block"
                  />
                  <AccountMenu content={accountMenu} />
                </>
              )}
            </div>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="page-stage mx-auto max-w-[1280px] px-4 pt-4 pb-[calc(var(--bottom-bar)+1.5rem)] sm:px-5 lg:px-6 lg:pt-5 lg:pb-8"
        >
          <NotificationUnreadCountContext.Provider value={setUnreadCount}>
            {children}
          </NotificationUnreadCountContext.Provider>
        </main>
        {tabs.length > 0 && (
          <nav
            aria-label={t("mainAreas")}
            data-bottom-navigation=""
            className="night fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-background px-[env(safe-area-inset-left)] pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
          >
            <ul className="relative isolate mx-auto -mt-px flex h-14 max-w-xl">
              {tabs.map((item) => (
                <li key={item.href} className="min-w-0 grow">
                  <Link
                    href={item.href}
                    aria-current={isActive(pathname, item) ? "page" : undefined}
                    className={barItem}
                  >
                    <NavIcon icon={item.icon} size="size-[22px] shrink-0" />
                    <span className="max-w-full truncate">{item.tab}</span>
                  </Link>
                </li>
              ))}
              <li className="min-w-0 grow">{drawer}</li>
            </ul>
            <SelectionSlide selector="ul" />
          </nav>
        )}
        <Toaster />
      </div>
    </div>
  );
}
