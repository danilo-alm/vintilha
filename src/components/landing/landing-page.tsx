import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  publicBar,
  publicEdges,
  publicLogo,
} from "@/components/layout/public-edges";
import { LanguageMenu, ThemeMenu } from "@/components/layout/app-shell";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { EntryActions } from "./entry-actions";
import { HeroTrail } from "./hero-trail";
import { captured, ProductImage, type ProductScreen } from "./product-image";
import { besideTrail, Stop } from "./stop";
import styles from "./landing.module.css";

const doubts = [
  "bank",
  "entry",
  "start",
  "safety",
  "leaving",
  "price",
] as const;

const heading =
  "text-[2rem] leading-[1.06] font-semibold tracking-[-0.026em] text-balance sm:text-[2.5rem] lg:text-[3.5rem]";
const question =
  "text-[1.375rem] leading-[1.2] font-semibold tracking-[-0.012em] text-balance lg:text-[1.625rem]";
const focus =
  "rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** A link beside a button, in the size of the button. */
const beside = cn(
  "flex min-h-12 items-center text-base font-semibold underline-offset-[5px] hover:underline",
  focus,
);
/** Two pictures side by side, the wider one first or last. */
const pair = "grid gap-x-10 gap-y-16 lg:grid-cols-12";

/** A phone's screen inside the drawing of a phone. */
function Phone({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "night border border-data-4 bg-card",
        styles.phone,
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The public page: the application itself, screen by screen, and the way in. Reads nothing private. */
export function LandingPage({ actions }: { actions: EntryActions }) {
  const t = useTranslations("Landing");
  const common = useTranslations("Common");
  const access = useTranslations("IdentityFlow");
  const locale = useLocale();
  const primary = (className: string) => (
    <Button asChild className={cn("font-semibold", className)}>
      <Link href={actions.primary.href} prefetch={false}>
        {t(actions.primary.label)}
      </Link>
    </Button>
  );
  const cta = primary("min-h-12 px-6 text-base pointer-fine:min-h-12");
  const picture = (
    screen: ProductScreen,
    size: "wide" | "phone",
    priority = false,
  ) => (
    <ProductImage
      screen={screen}
      size={size}
      locale={locale}
      alt={t(`screens.${screen}`)}
      priority={priority}
    />
  );
  /** A question and the screen that answers it: below it or, `beside`, at its right. */
  const answer = (
    key: "over" | "growing" | "due" | "owed" | "trip" | "left",
    screen: ProductScreen,
    className: string,
    beside = false,
  ) => (
    <article
      className={cn(
        beside && "lg:grid lg:grid-cols-12 lg:items-center lg:gap-x-10",
        className,
      )}
    >
      <h3
        className={cn(
          question,
          besideTrail,
          beside ? "max-lg:mb-5 lg:col-span-5 lg:text-[2rem]" : "mb-5 lg:mb-6",
        )}
      >
        {t(`questions.${key}`)}
      </h3>
      <div className={cn(beside && "lg:col-span-7")}>{responsive(screen)}</div>
    </article>
  );
  /** The layout of the desktop where its text keeps a size to read, and the phone's otherwise. */
  const responsive = (screen: ProductScreen) =>
    captured(screen, "wide") ? (
      <>
        <div className="hidden xl:block">{picture(screen, "wide")}</div>
        <div className="max-w-[26rem] max-lg:mx-auto xl:hidden">
          {picture(screen, "phone")}
        </div>
      </>
    ) : (
      <div className="max-w-[28rem] max-lg:mx-auto max-lg:max-w-[26rem]">
        {picture(screen, "phone")}
      </div>
    );
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-card px-4 py-3 font-medium text-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {common("skip")}
      </a>
      <header className="night bg-band">
        <div
          className={cn(publicEdges, publicBar, "flex-wrap gap-x-3 lg:gap-x-5")}
        >
          <Link
            href="/"
            aria-label={common("brand")}
            className={cn("flex min-h-11 items-center", focus)}
          >
            <BrandLogo night className={publicLogo} />
          </Link>
          <nav
            aria-label={t("navigation")}
            className="ml-auto hidden items-center gap-7 lg:flex"
          >
            {(
              [
                ["screens", "#telas"],
                ["doubts", "#duvidas"],
              ] as const
            ).map(([key, href]) => (
              <a
                key={key}
                href={href}
                className={cn(
                  "flex min-h-11 items-center text-[0.9375rem] text-foreground/88 underline-offset-[5px] hover:text-foreground hover:underline",
                  focus,
                )}
              >
                {t(`links.${key}`)}
              </a>
            ))}
          </nav>
          {/* On a phone these two are at the end of the page. */}
          <div className="hidden items-center md:flex md:max-lg:ml-auto">
            <LanguageMenu compact />
            <ThemeMenu />
          </div>
          <div className="flex items-center gap-5 max-md:ml-auto">
            {actions.signIn && (
              <Link
                href="/login"
                prefetch={false}
                className={cn(
                  "flex min-h-11 items-center px-1 text-[0.9375rem] font-semibold whitespace-nowrap underline-offset-[5px] hover:underline",
                  focus,
                )}
              >
                {t("signIn")}
              </Link>
            )}
            {/* On a phone the opening asks for this one, right below. */}
            {primary(
              cn(
                "px-5 text-[0.9375rem] pointer-fine:min-h-11",
                actions.signIn && "max-sm:hidden",
              ),
            )}
          </div>
        </div>
      </header>
      <main id="main" className="[overflow-x:clip]">
        <section
          aria-labelledby="hero-title"
          className="night overflow-clip bg-band"
        >
          <div
            className={cn(
              publicEdges,
              "grid lg:h-[46rem] lg:grid-cols-[minmax(0,1fr)_21rem_4rem] lg:gap-x-8 xl:grid-cols-[minmax(0,1fr)_23rem_12rem] xl:gap-x-12",
            )}
          >
            <div className="flex flex-col items-start pt-9 lg:pt-10">
              <h1
                id="hero-title"
                className="text-[2.5rem] leading-[1.02] font-semibold tracking-[-0.032em] text-balance sm:text-[3.25rem] lg:text-[2.875rem] xl:text-[4.25rem]"
              >
                {t("heroTitle")}
              </h1>
              <p className="mt-5 max-w-[34em] text-lg leading-[1.5] text-foreground/88 lg:mt-6">
                {t("heroDescription")}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 lg:mt-7">
                {cta}
                <a href="#telas" className={beside}>
                  {t("seeScreens")}
                </a>
              </div>
              {actions.closed && (
                <p className="mt-4 text-base leading-6 text-foreground/88">
                  {access("closedRegistration")}
                </p>
              )}
            </div>
            {/* The screen goes past the end of the band, which cuts it. */}
            <div className="mx-auto mt-10 -mb-24 w-full max-w-[17.5rem] sm:max-w-[21rem] lg:mt-56 lg:mb-0 xl:mt-50 lg:max-w-none">
              <HeroTrail
                locale={locale}
                names={{
                  groceries: t("events.groceries"),
                  salary: t("events.salary"),
                  invoice: t("events.invoice"),
                  rent: t("events.rent"),
                }}
              >
                <Phone>{picture("home", "phone", true)}</Phone>
              </HeroTrail>
            </div>
          </div>
        </section>

        <Stop id="telas" labelledBy="past-title" line="done" mark="done">
          <h2 id="past-title" className={cn(heading, besideTrail)}>
            {t("past.title")}
          </h2>
          <div className={cn(pair, "mt-10 lg:mt-14")}>
            {answer("over", "budgets", "lg:col-span-7")}
            <article className="lg:col-span-5">
              <div className={cn(besideTrail, "mb-5 lg:mb-6")}>
                <h3 className={question}>{t("review.title")}</h3>
                <p className="mt-3 max-w-[30em] text-base leading-6 text-muted-foreground">
                  {t("review.body")}
                </p>
              </div>
              {/* This one starts with a title, not a card: no corner to round, and room above it. */}
              <div className="max-w-[26rem] bg-background max-lg:mx-auto max-lg:pt-3 [&_img]:rounded-none">
                {picture("review", "phone")}
              </div>
            </article>
            {answer("growing", "portfolio", "lg:col-span-12", true)}
          </div>
        </Stop>

        <Stop
          labelledBy="today-title"
          line="plan"
          mark="today"
          className="bg-data-soft"
        >
          <div className={besideTrail}>
            <h2 id="today-title" className={heading}>
              {t("today.title")}
            </h2>
            <p className="mt-4 max-w-[34em] text-lg leading-[1.5] text-muted-foreground lg:mt-5">
              {t("today.body")}
            </p>
          </div>
          <div className="mt-12 hidden overflow-hidden rounded-xl lg:block">
            {picture("overview", "wide")}
          </div>
          <Phone className="mx-auto mt-9 max-w-[21rem] lg:hidden">
            {picture("next", "phone")}
          </Phone>
        </Stop>

        <Stop labelledBy="ahead-title" line="plan" mark="plan">
          <h2 id="ahead-title" className={cn(heading, besideTrail)}>
            {t("ahead.title")}
          </h2>
          <div className={cn(pair, "mt-10 lg:mt-14 lg:gap-y-20")}>
            {answer("due", "calendar", "lg:col-span-7")}
            <div className="flex flex-col gap-16 lg:col-span-5 lg:gap-12">
              {answer("owed", "cards", "")}
              {answer("trip", "goals", "")}
            </div>
            {answer("left", "projection", "lg:col-span-12", true)}
          </div>
        </Stop>

        <Stop id="duvidas" labelledBy="doubts-title" line="plan">
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-10">
            <div className={besideTrail}>
              <h2 id="doubts-title" className={cn(heading, "mb-7")}>
                {t("doubtsTitle")}
              </h2>
              <p className="flex max-w-[22em] items-start gap-3 text-[0.9375rem] leading-[1.5] text-muted-foreground">
                <Lock
                  aria-hidden="true"
                  className="mt-px size-5 shrink-0 text-data"
                />
                {t("safety")}
              </p>
            </div>
            <div className={cn(besideTrail, "flex flex-col gap-2")}>
              {doubts.map((key) => (
                <details
                  key={key}
                  className="group rounded-xl bg-card outline outline-outline"
                >
                  <summary className="flex min-h-15 cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-3.5 text-lg leading-[1.5] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                    {t(`doubts.${key}.question`)}
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-primary transition-transform group-open:rotate-90 motion-reduce:transition-none"
                    />
                  </summary>
                  <p className="max-w-[44.5em] px-5 pb-5 text-base leading-6 text-muted-foreground">
                    {t(`doubts.${key}.answer`)}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </Stop>

        {/* Where the line was going. */}
        <Stop
          labelledBy="closing-title"
          line="end"
          mark="goal"
          className="night bg-card"
          bodyClassName="pb-0 lg:pb-0"
        >
          <div
            className={cn(
              besideTrail,
              "grid gap-8 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] lg:items-end lg:gap-10",
            )}
          >
            <h2 id="closing-title" className={heading}>
              {t("closingTitle")}
            </h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {cta}
              {actions.signIn && (
                <Link href="/login" prefetch={false} className={beside}>
                  {t("haveAccount")}
                </Link>
              )}
            </div>
          </div>
        </Stop>
      </main>
      <footer className="night bg-card">
        <div
          className={cn(
            publicEdges,
            "flex flex-wrap items-center justify-between gap-x-8 gap-y-4 pt-22 pb-9",
          )}
        >
          <BrandLogo night className={publicLogo} />
          <p className="text-sm leading-[1.5] text-muted-foreground">
            {t("closingNote")}
          </p>
          {/* The last thing on the page: its menus open upwards, from the left edge they sit on. */}
          <div className="-mx-2.5 flex w-full items-center md:hidden [&_[role=menu]]:right-auto [&_[role=menu]]:bottom-full [&_[role=menu]]:left-0 [&_[role=menu]]:mb-1.5">
            <LanguageMenu />
            <ThemeMenu />
          </div>
        </div>
      </footer>
    </>
  );
}
