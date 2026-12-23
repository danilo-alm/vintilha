import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ExampleSum } from "@/components/financial/example-sum";
import { cn } from "@/lib/utils";
import { LoginBar } from "./login-bar";

const steps = ["account", "history", "sum"] as const;

/**
 * What signing in and signing up share: the bar, the form's column and the context beside it. The
 * logo and the form keep the same place on both, and the logo the same as on the public page. The
 * night blue of that page frames them: the bar always, the context beside the form when it fits.
 */
export function AccessScreen({
  title,
  intro,
  context,
  children,
}: {
  title: string;
  intro: ReactNode;
  /** Who comes back sees the sum; who is arriving, what comes next. */
  context: "sum" | "next";
  children: ReactNode;
}) {
  const t = useTranslations("IdentityFlow");
  const top = "lg:pt-[clamp(2.5rem,13vh,8rem)]";
  const gutter =
    "px-5 md:px-10 lg:pr-12 lg:pl-[max(2.5rem,calc(100%-37.5rem))]";
  return (
    <div className="flex min-h-dvh flex-col">
      <LoginBar className="mx-auto w-full max-w-7xl px-5 sm:px-5 md:px-10" />
      <div className="grid flex-1 grid-rows-[auto] lg:grid-cols-2">
        <main id="main" className="min-w-0 pb-12">
          {/* Below the context's width the night bar grows to hold the title, where it already was. */}
          <div
            className={cn(
              gutter,
              top,
              "night-narrow max-lg:bg-card max-lg:pt-6 max-lg:pb-7 md:max-lg:pt-12 md:max-lg:pb-10",
            )}
          >
            <h1 className="text-[2rem] leading-[2.375rem] font-semibold tracking-[-0.025em]">
              {title}
            </h1>
            <p className="mt-2 text-base leading-6 text-muted-foreground">
              {intro}
            </p>
          </div>
          <div className={gutter}>
            <div className="max-w-[25rem]">{children}</div>
          </div>
        </main>
        {/* Context for wider screens only: on a phone the form is the whole job. */}
        <aside
          aria-label={t(context === "sum" ? "sumLabel" : "nextTitle")}
          className="night hidden min-w-0 bg-card lg:block"
        >
          <div className={cn("px-12 pb-12 xl:px-20", top)}>
            <div className="max-w-[30rem]">
              {context === "sum" ? (
                // Lines the first figure up with the form's title.
                <div className="-mt-1.5">
                  <ExampleSum />
                </div>
              ) : (
                <>
                  <h2 className="text-2xl leading-[2.375rem] font-semibold tracking-[-0.02em]">
                    {t("nextTitle")}
                  </h2>
                  <ol className="mt-5 divide-y divide-divider border-y border-divider">
                    {steps.map((step, index) => (
                      <li
                        key={step}
                        className="flex gap-4 py-4 text-lg leading-7 tabular-nums"
                      >
                        <span
                          aria-hidden="true"
                          className="text-muted-foreground"
                        >
                          {index + 1}
                        </span>
                        {t(`next_${step}`)}
                      </li>
                    ))}
                  </ol>
                </>
              )}
              <p className="mt-8 text-sm leading-5 text-muted-foreground">
                {t("trustLimit")}{" "}
                <Link
                  href="/#seguranca"
                  className="font-medium text-primary underline underline-offset-2"
                >
                  {t("trustMore")}
                </Link>
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
