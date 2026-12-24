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
import { ProductImage, type ProductScreen } from "./product-image";
import { QuestionList } from "./question-list";
import styles from "./landing.module.css";

const questions = [
  { key: "left", screen: "projection" },
  { key: "owed", screen: "cards" },
  { key: "over", screen: "budgets" },
  { key: "trip", screen: "goals" },
  { key: "growing", screen: "portfolio" },
] as const;
const doubts = [
  "bank",
  "entry",
  "start",
  "safety",
  "leaving",
  "price",
] as const;

const chapter = cn(publicEdges, "py-18 sm:py-28");
const heading =
  "text-[1.875rem] leading-[1.1] font-semibold tracking-[-0.022em] text-balance sm:text-[2.125rem] lg:text-[2.75rem]";
const focus =
  "rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** A link beside a button, in the size of the button. */
const beside = cn(
  "flex min-h-12 items-center text-base font-semibold underline-offset-[5px] hover:underline",
  focus,
);
const frame = "overflow-hidden rounded-xl border border-data-4/60";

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
          className="night overflow-hidden bg-band"
        >
          <div className={cn(publicEdges, "pt-11 pb-22")}>
            <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
              <h1
                id="hero-title"
                className="text-[2.375rem] leading-[1.04] font-semibold tracking-[-0.028em] text-balance sm:text-[2.75rem] lg:text-[4rem]"
              >
                {t("heroTitle")}
              </h1>
              <div className="flex flex-col items-start gap-[22px]">
                <p className="max-w-[30em] text-lg leading-[1.5] text-foreground/88">
                  {t("heroDescription")}
                </p>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  {cta}
                  <a href="#telas" className={beside}>
                    {t("seeScreens")}
                  </a>
                </div>
                {actions.closed && (
                  <p className="text-base leading-6 text-foreground/88">
                    {access("closedRegistration")}
                  </p>
                )}
              </div>
            </div>
            <div
              className={cn(
                styles.rise,
                "mt-11 hidden overflow-hidden rounded-xl border border-data-4 shadow-[0_30px_70px] shadow-overlay/45 lg:block",
              )}
            >
              {picture("overview", "wide", true)}
            </div>
            {/* Scrolls by touch and, focused, by the arrow keys. */}
            <div
              tabIndex={0}
              role="group"
              aria-label={t("phoneScreens")}
              className={cn(
                styles.rise,
                styles.row,
                "-mx-5 mt-8 scroll-px-5 px-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:hidden",
              )}
            >
              <div className="flex w-max gap-3.5">
                {(["home", "charts", "transactions"] as const).map(
                  (screen, index) => (
                    <Phone key={screen} className="w-[17.625rem] snap-start">
                      {picture(screen, "phone", index === 0)}
                    </Phone>
                  ),
                )}
              </div>
            </div>
          </div>
        </section>

        <section
          id="telas"
          aria-labelledby="questions-title"
          className={chapter}
        >
          <h2 id="questions-title" className={cn(heading, "mb-10")}>
            {t("questionsTitle")}
          </h2>
          <QuestionList
            questions={questions.map(({ key, screen }) => ({
              key,
              question: t(`questions.${key}`),
              wide: picture(screen, "wide"),
              phone: picture(screen, "phone"),
            }))}
          />
        </section>

        <section aria-labelledby="review-title" className="bg-data-soft">
          <div
            className={cn(
              chapter,
              "grid items-center gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-18",
            )}
          >
            <div className="lg:order-last">
              <h2
                id="review-title"
                className={cn(heading, "mb-[18px] whitespace-pre-line")}
              >
                {t("review.title")}
              </h2>
              <p className="max-w-[32em] text-lg leading-[1.5] text-muted-foreground">
                {t("review.body")}
              </p>
            </div>
            <div className="hidden rounded-2xl bg-background p-6 lg:block">
              {picture("review", "wide")}
            </div>
            <Phone className="mx-auto w-full max-w-80 lg:hidden">
              {picture("inbox", "phone")}
            </Phone>
          </div>
        </section>

        <section aria-labelledby="due-title" className={chapter}>
          <div className="mb-10 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
            <h2 id="due-title" className={heading}>
              {t("due.title")}
            </h2>
            <p className="text-lg leading-[1.5] text-muted-foreground">
              {t("due.body")}
            </p>
          </div>
          {/* The columns follow the proportions of the images, so both end on the same line. */}
          <div className="hidden items-start gap-6 lg:grid lg:grid-cols-[minmax(0,674fr)_minmax(0,614fr)]">
            <div className={frame}>{picture("calendar", "wide")}</div>
            <div className="flex flex-col gap-6">
              <div className={frame}>{picture("days", "wide")}</div>
              <div className={frame}>{picture("invoices", "wide")}</div>
            </div>
          </div>
          <div className="mx-auto flex max-w-[26.25rem] flex-col gap-4 lg:hidden">
            <div className={frame}>{picture("month", "phone")}</div>
            <div className={frame}>{picture("days", "phone")}</div>
          </div>
        </section>

        {/* Smaller screens already opened with the phones. */}
        <section
          aria-labelledby="phone-title"
          className="night hidden bg-band lg:block"
        >
          <div
            className={cn(
              publicEdges,
              "grid min-h-[47.5rem] grid-cols-[minmax(0,4fr)_minmax(0,8fr)] items-center gap-14",
            )}
          >
            <div>
              <h2 id="phone-title" className={cn(heading, "mb-[18px]")}>
                {t("phone.title")}
              </h2>
              <p className="text-lg leading-[1.5] text-foreground/88">
                {t("phone.body")}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-6">
              {(["transactions", "charts", "savings"] as const).map(
                (screen) => (
                  <Phone key={screen}>{picture(screen, "phone")}</Phone>
                ),
              )}
            </div>
          </div>
        </section>

        <section
          id="duvidas"
          aria-labelledby="doubts-title"
          className={chapter}
        >
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-10">
            <div>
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
            <div className="flex flex-col gap-2">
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
        </section>

        <section aria-labelledby="closing-title" className="night bg-card">
          <div
            className={cn(
              publicEdges,
              "grid gap-8 pt-24 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] lg:items-end lg:gap-10",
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
        </section>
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
