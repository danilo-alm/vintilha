import type { ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ExampleSum } from "@/components/financial/example-sum";
import { LanguageMenu, ThemeMenu } from "@/components/layout/app-shell";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { EntryActions } from "./entry-actions";
import { OriginTrail } from "./origin-trail";
import { ProductCrop } from "./product-crop";
import { QuestionList } from "./question-list";
import { RuleSums } from "./rule-sums";
import styles from "./landing.module.css";

const questions = [
  { key: "committed", screen: "invoices" },
  { key: "usual", screen: "month" },
  { key: "budget", screen: "budgets" },
  { key: "goal", screen: "goals" },
  { key: "growing", screen: "net-worth" },
] as const;
const protections = ["cipher", "access", "control"] as const;
const doubts = [
  "bank",
  "connection",
  "start",
  "quotes",
  "app",
  "leaving",
  "price",
] as const;

const container = "mx-auto w-full max-w-7xl px-5 md:px-10";
const heading =
  "text-[1.875rem] leading-[2.25rem] font-semibold tracking-[-0.022em] md:text-[2.5rem] md:leading-[2.875rem]";
const body = "text-balance text-lg leading-7 text-muted-foreground";
const focus =
  "rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const cta = "min-h-12 px-5 text-base pointer-fine:min-h-12";

/**
 * Where the account is worked out: the opening, the rules and the closing. The `night`
 * surface carries its own tokens, whatever the theme of the page.
 */
function Night({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={label} className="night bg-card">
      <div className={cn(container, className)}>{children}</div>
    </section>
  );
}

/** A chapter on paper, for the product's screens and for reading. An ink hairline parts neighbours. */
function Chapter({
  id,
  label,
  first,
  className,
  children,
}: {
  id?: string;
  label: string;
  /** Comes right after a night band, whose edge already parts it. */
  first?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={label}
      className={cn(container, "scroll-mt-16 pb-16 lg:pb-[7.5rem]")}
    >
      <div
        className={cn(
          first ? "pt-14 lg:pt-28" : "border-t border-foreground pt-8 lg:pt-10",
          className && `lg:grid lg:grid-cols-12 lg:gap-x-6 ${className}`,
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** The public page: what the product does, its limits, and the way in. Reads nothing private. */
export function LandingPage({ actions }: { actions: EntryActions }) {
  const t = useTranslations("Landing");
  const common = useTranslations("Common");
  const access = useTranslations("IdentityFlow");
  const locale = useLocale();
  const primary = (className?: string) => (
    <Button asChild className={className}>
      <Link href={actions.primary.href} prefetch={false}>
        {t(actions.primary.label)}
      </Link>
    </Button>
  );
  const crop = (screen: Parameters<typeof ProductCrop>[0]["screen"]) => (
    <ProductCrop screen={screen} locale={locale} alt={t(`screens.${screen}`)} />
  );
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-card px-4 py-3 font-medium text-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {common("skip")}
      </a>
      <header className="night sticky top-0 z-40 bg-card">
        <div className={styles.bar}>
          <div
            className={cn(container, "flex h-16 items-center gap-1 sm:gap-2")}
          >
            <Link
              href="/"
              aria-label={common("brand")}
              className={cn("-ml-1 flex min-h-11 items-center px-1", focus)}
            >
              <BrandLogo night />
            </Link>
            <nav
              aria-label={t("navigation")}
              className="mr-2 ml-auto hidden items-center gap-1 lg:flex"
            >
              {(
                [
                  ["how", "#como-funciona"],
                  ["protection", "#seguranca"],
                  ["doubts", "#duvidas"],
                ] as const
              ).map(([key, href]) => (
                <a
                  key={key}
                  href={href}
                  className={cn(
                    "flex min-h-11 items-center px-3 text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground",
                    focus,
                  )}
                >
                  {t(`links.${key}`)}
                </a>
              ))}
            </nav>
            <div className="hidden items-center md:flex md:max-lg:ml-auto">
              <LanguageMenu />
              <ThemeMenu />
            </div>
            <div className="flex items-center gap-1 max-md:ml-auto">
              {actions.signIn && (
                <Link
                  href="/login"
                  prefetch={false}
                  className={cn(
                    "flex min-h-11 items-center px-2.5 text-[15px] font-medium whitespace-nowrap hover:underline sm:px-3",
                    focus,
                  )}
                >
                  {t("signIn")}
                </Link>
              )}
              {/* The narrowest phones have room for one of the two, and the opening asks for the other. */}
              {primary(
                cn(
                  "text-[15px] pointer-fine:min-h-10",
                  actions.signIn && "max-[22.99rem]:hidden",
                ),
              )}
            </div>
          </div>
        </div>
      </header>
      <main id="main" className="[overflow-x:clip]">
        <Night
          label="hero-title"
          className="pt-8 pb-14 md:pt-16 md:pb-20 lg:grid lg:grid-cols-12 lg:items-baseline lg:gap-x-6 lg:pt-28 lg:pb-32"
        >
          <div className="lg:col-span-6">
            <h1
              id="hero-title"
              className="text-[2.375rem] leading-[2.5625rem] font-semibold tracking-[-0.03em] md:text-[3.5rem] md:leading-[3.625rem] lg:max-xl:text-5xl lg:max-xl:leading-[3.125rem]"
            >
              {t("heroTitle")}
            </h1>
            <p
              className={cn(
                body,
                "mt-5 max-w-[34rem] md:mt-6 md:text-xl md:leading-[1.875rem]",
              )}
            >
              {t("heroDescription")}
            </p>
            <div className="mt-7 flex flex-col gap-x-5 gap-y-2 sm:flex-row sm:items-center md:mt-8">
              {primary(cta)}
              <a
                href="#como-funciona"
                className={cn(
                  "flex min-h-11 items-center justify-center font-medium underline decoration-input decoration-1 hover:decoration-foreground",
                  "text-base",
                  focus,
                )}
              >
                {t("seeHow")}
              </a>
            </div>
            {actions.closed && (
              <p className="mt-3 text-base leading-6 text-muted-foreground">
                {access("closedRegistration")}
              </p>
            )}
          </div>
          <div
            className={cn(
              styles.sum,
              "mt-10 md:mt-16 lg:col-span-6 lg:col-start-7 lg:mt-0 xl:pl-10",
            )}
          >
            <ExampleSum />
          </div>
        </Night>

        <Chapter
          id="como-funciona"
          label="free-title"
          first
          className="items-start"
        >
          <div className="lg:col-span-5 lg:pr-8">
            <h2 id="free-title" className={heading}>
              {t("free.title")}
            </h2>
            <p className={cn(body, "mt-5 max-w-[38rem]")}>{t("free.body")}</p>
          </div>
          <div className="mt-8 lg:col-span-7 lg:mt-1.5">{crop("free")}</div>
        </Chapter>

        <Chapter label="origin-title">
          <h2 id="origin-title" className={cn(heading, "max-w-[44rem]")}>
            {t("origin.title")}
          </h2>
          <p className={cn(body, "mt-5 max-w-[44rem]")}>{t("origin.body")}</p>
          <OriginTrail />
        </Chapter>

        <Chapter label="questions-title">
          <h2 id="questions-title" className={cn(heading, "max-w-[44rem]")}>
            {t("questionsTitle")}
          </h2>
          <QuestionList
            questions={questions.map(({ key, screen }) => ({
              key,
              question: t(`questions.${key}.question`),
              figure: crop(screen),
            }))}
          />
        </Chapter>

        <Night label="rules-title" className="py-16 lg:py-28">
          <h2 id="rules-title" className={cn(heading, "max-w-[44rem]")}>
            {t("rulesTitle")}
          </h2>
          <RuleSums />
        </Night>

        <Chapter id="seguranca" label="protection-title" first>
          <h2 id="protection-title" className={heading}>
            {t("protectionTitle")}
          </h2>
          {/* A table read across: each protection beside its limit, in the same type and size. */}
          <table className="mt-8 w-full border-collapse text-left text-lg leading-7 max-md:block lg:mt-12">
            <thead className="max-md:hidden">
              <tr className="border-b border-foreground">
                {(["what", "limit"] as const).map((key) => (
                  <th
                    key={key}
                    scope="col"
                    className="w-1/2 pr-8 pb-3 align-bottom text-base font-semibold"
                  >
                    {t(`protection.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="max-md:block">
              {protections.map((key) => (
                <tr
                  key={key}
                  className="border-b border-divider max-md:block max-md:py-6 max-md:first:border-t"
                >
                  {(["what", "limit"] as const).map((side) => (
                    <td
                      key={side}
                      className="align-top max-md:block max-md:not-first:mt-4 md:w-1/2 md:py-6 md:pr-8"
                    >
                      <span className="mb-1 block text-base font-semibold md:hidden">
                        {t(`protection.${side}`)}
                      </span>
                      {t(`protection.${key}.${side}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Chapter>

        <Chapter id="duvidas" label="doubts-title" className="items-start">
          <div className="lg:sticky lg:top-24 lg:col-span-4 lg:pr-8">
            <h2 id="doubts-title" className={heading}>
              {t(
                actions.primary.label === "createAccount"
                  ? "doubtsTitle"
                  : "doubtsTitleNoSignUp",
              )}
            </h2>
          </div>
          <div className="mt-6 divide-y divide-divider border-b border-divider lg:col-span-8 lg:mt-0">
            {doubts.map((key) => (
              <details key={key} className="group">
                <summary
                  className={cn(
                    "flex min-h-14 list-none items-center justify-between gap-4 py-4 text-lg leading-7 font-medium hover:underline [&::-webkit-details-marker]:hidden",
                    focus,
                  )}
                >
                  {t(`doubts.${key}.question`)}
                  <span
                    aria-hidden="true"
                    className="w-5 shrink-0 text-center text-2xl leading-7 font-normal text-muted-foreground"
                  >
                    <span className="group-open:hidden">+</span>
                    <span className="hidden group-open:inline">{"\u2212"}</span>
                  </span>
                </summary>
                <p className={cn(body, "max-w-[44rem] pb-6")}>
                  {t(`doubts.${key}.answer`)}
                </p>
              </details>
            ))}
          </div>
        </Chapter>

        {/* The double rule comes back to close the sum. */}
        <Night label="closing-title" className="pt-16 pb-14 lg:pt-28 lg:pb-24">
          <h2
            id="closing-title"
            className="max-w-[52rem] text-[2.125rem] leading-[2.75rem] font-semibold tracking-[-0.028em] md:text-[3.25rem] md:leading-[4.25rem]"
          >
            {t.rich("closingTitle", {
              sum: (chunks) => (
                <span className="border-b-4 border-double border-foreground whitespace-nowrap">
                  {chunks}
                </span>
              ),
            })}
          </h2>
          <div className="mt-8 flex flex-col gap-x-5 gap-y-2 sm:flex-row sm:items-center lg:mt-10">
            {primary(cta)}
            {actions.signIn && (
              <Link
                href="/login"
                prefetch={false}
                className={cn(
                  "flex min-h-11 items-center justify-center text-base font-medium underline decoration-input decoration-1 hover:decoration-foreground",
                  focus,
                )}
              >
                {t("haveAccount")}
              </Link>
            )}
          </div>
        </Night>
      </main>
      <footer className="night bg-card">
        <div>
          <div
            className={cn(
              container,
              "relative flex flex-wrap items-center gap-x-6 gap-y-3 py-8 before:absolute before:inset-x-5 before:top-0 before:border-t before:border-divider md:before:inset-x-10",
            )}
          >
            <BrandLogo night className="mr-auto" />
            <div className="-mx-2.5 flex items-center max-sm:order-last max-sm:w-full">
              {actions.signIn && (
                <Link
                  href="/login"
                  prefetch={false}
                  className={cn(
                    "flex min-h-11 items-center px-2.5 text-[15px] hover:underline",
                    focus,
                  )}
                >
                  {t("signIn")}
                </Link>
              )}
              <a
                href="#seguranca"
                className={cn(
                  "flex min-h-11 items-center px-2.5 text-[15px] hover:underline",
                  focus,
                )}
              >
                {t("links.protection")}
              </a>
            </div>
            {/* The last thing on the page: its menus open upwards. */}
            <div className="flex items-center [&_[role=menu]]:bottom-full [&_[role=menu]]:mb-1.5">
              <LanguageMenu />
              <ThemeMenu />
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
