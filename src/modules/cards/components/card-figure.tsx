"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  InstitutionMark,
  institutionStyle,
} from "@/components/financial/institution-identity";
import { everydayName } from "@/components/financial/institution-choices";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { CardsIcon } from "@/components/icons";
import { formatMoney } from "@/lib/format-money";
import { mayMove, play } from "@/lib/motion";
import { useChangeMotion } from "@/lib/use-change-motion";
import { cn } from "@/lib/utils";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { cardBrands } from "../domain/card";
import { otherBank, type CardAnswers } from "../read-models/card-answers";

const arrives = [
  { opacity: 0, transform: "translateY(0.6rem)" },
  { opacity: 1, transform: "none" },
];

/** One datum of the figure: an empty bar until it is known. */
function Slot({
  value,
  empty,
  className,
  children,
}: {
  value: string;
  /** Shape of the bar that holds the place; none for what is optional. */
  empty?: string;
  className?: string;
  children: ReactNode;
}) {
  const moving = useChangeMotion<HTMLSpanElement, string>(
    value,
    () => (value ? arrives : null),
    "enter",
  );
  return (
    <span ref={moving} className={cn("block min-w-0", className)}>
      {value
        ? children
        : empty && <span className={cn("block rounded-sm bg-subtle", empty)} />}
    </span>
  );
}

/**
 * The card being put together by the answers, in the app's own layout: it never imitates the
 * physical card of the bank (D-38). The whole figure is one image, read as a sentence.
 */
export function CardFigure({
  answers,
  name,
  compact = false,
}: {
  answers: CardAnswers;
  name: string;
  /** Smaller while the list of banks needs the room. */
  compact?: boolean;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const common = useTranslations("Common");
  const locale = useLocale();
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  const institution = findInstitution(answers.bank);
  const bank = institution
    ? institution.name
    : answers.bank === otherBank
      ? t("otherBank")
      : "";
  const brand = answers.brand
    ? extras(`brand_${answers.brand as (typeof cardBrands)[number]}`)
    : "";
  const limit = /[1-9]/u.test(answers.creditLimit) ? answers.creditLimit : "";
  const known = [
    bank,
    name !== bank && name,
    answers.last4 && t("figureEnding", { digits: answers.last4 }),
    answers.closingDay && t("figureCloses", { day: answers.closingDay }),
    answers.dueDay && t("figureDue", { day: answers.dueDay }),
    limit &&
      t("figureLimit", {
        amount: hidden
          ? common("hiddenValue")
          : formatMoney(limit, locale, "BRL"),
      }),
    brand,
  ].filter((text): text is string => !!text);

  const figure = useRef<HTMLDivElement>(null);
  const width = useRef<number | null>(null);
  useLayoutEffect(() => {
    const now = figure.current!.offsetWidth;
    const before = width.current;
    width.current = now;
    if (before && before !== now && mayMove())
      play(
        figure.current!,
        [{ transform: `scale(${before / now})` }, { transform: "none" }],
        "enter",
        "enter",
      );
  }, [compact]);
  const stripe = useChangeMotion<HTMLSpanElement, string>(
    answers.bank,
    () => [{ transform: "scaleX(0)" }, { transform: "none" }],
    "settle",
  );
  return (
    <div
      ref={figure}
      role="img"
      aria-label={
        known.length
          ? t("figure", {
              details: format.list(known, { type: "unit", style: "long" }),
            })
          : t("figureEmpty")
      }
      className={cn(
        "night relative mx-auto mb-5 flex aspect-[1.62] origin-top flex-col justify-between overflow-hidden rounded-xl bg-card text-[13px] leading-5 font-medium",
        compact
          ? "w-40 p-3"
          : "w-full max-w-76 px-4.5 pt-4 pb-4.5 [@media(max-height:620px)]:max-w-60 [@media(max-height:620px)]:p-3",
      )}
    >
      <span className="flex min-h-8 items-center justify-between gap-2">
        <Slot value={answers.bank} empty="size-8 rounded-lg">
          <span className="flex items-center gap-2">
            <InstitutionMark
              size="sm"
              accent={institution?.accent}
              secondaryAccent={institution?.secondaryAccent}
              logo={institution?.logo}
              icon={CardsIcon}
            />
            {!compact && (
              <span className="truncate">
                {institution ? everydayName(institution) : bank}
              </span>
            )}
          </span>
        </Slot>
        <Slot value={brand} className="shrink-0 text-xs text-muted-foreground">
          {brand}
        </Slot>
      </span>
      <span className="flex items-baseline justify-between gap-3">
        <Slot
          value={name}
          empty="my-1.5 h-3 w-3/5"
          className={cn(
            "flex-1 leading-6 font-semibold",
            compact ? "text-[13px]" : "text-[17px]",
          )}
        >
          <span className="block truncate">{name}</span>
        </Slot>
        <Slot value={answers.last4} className="shrink-0 tabular-nums">
          •••• {answers.last4}
        </Slot>
      </span>
      {!compact && (
        <span className="flex gap-4">
          <Datum label={t("closesLabel")}>
            <Slot value={answers.closingDay} empty="my-1.5 h-2 w-9">
              {t("dayShort", { day: answers.closingDay })}
            </Slot>
          </Datum>
          <Datum label={t("dueLabel")}>
            <Slot value={answers.dueDay} empty="my-1.5 h-2 w-9">
              {t("dayShort", { day: answers.dueDay })}
            </Slot>
          </Datum>
          <Datum label={t("limitLine")} className="ms-auto text-end">
            <Slot value={limit && "known"} empty="my-1.5 ms-auto h-2 w-14">
              <span
                className={cn(
                  "whitespace-nowrap",
                  !hidden && limit.length > 12 && "text-[11px]",
                )}
              >
                <MoneyValue value={limit || null} />
              </span>
            </Slot>
          </Datum>
        </span>
      )}
      <span
        ref={stripe}
        className={cn(
          "absolute inset-x-0 bottom-0 h-1 origin-left",
          institution?.accent && "institution-stripe",
        )}
        style={institutionStyle(
          institution?.accent,
          institution?.secondaryAccent,
        )}
      />
    </div>
  );
}

function Datum({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cn("min-w-0", className)}>
      <span className="block text-xs leading-4 font-normal text-muted-foreground">
        {label}
      </span>
      {children}
    </span>
  );
}
