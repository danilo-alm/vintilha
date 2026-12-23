"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { ShareBar } from "@/components/financial/share-bar";
import { useDayMonth } from "@/lib/use-day-month";
import { MoneyValue } from "@/modules/transactions/components/money-value";

const netWorthHref = "/app/investments/net-worth";
const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);
const owned = [
  ["cash", "positionCash", "/app/accounts", "1"],
  ["investments", "positionInvestments", "/app/investments", "2"],
  ["goods", "positionGoods", netWorthHref, "3"],
] as const;

/** Everything owned minus everything owed, today: two bars on one scale and what forms them. */
export function PositionFigure({
  position,
  known,
  differs = false,
  selected = null,
  detailed = false,
  className,
}: {
  position: {
    cash: string;
    investments: string;
    goods: string;
    debts: string;
    total: string;
    date: string;
    limited: boolean;
    shares: Record<"cash" | "investments" | "goods" | "debts", number>;
  };
  /** False while no account has a balance: the figure is then an invitation, not a result. */
  known: boolean;
  /** The accounts page shows another total: some account is already inside Investments. */
  differs?: boolean;
  /** Balance of the accounts in the page's filter, which does not change the position. */
  selected?: string | null;
  /** The net worth page: goods and debts are listed below, and so is what is missing. */
  detailed?: boolean;
  className?: string;
}) {
  const t = useTranslations("OverviewExtras");
  const common = useTranslations("Common");
  const day = useDayMonth();
  const valueOf = (key: "cash" | "investments" | "goods") =>
    known || !isZero(position[key]) ? position[key] : null;
  const parts = owned.filter(
    ([key]) => key === "cash" || !isZero(position[key]),
  );
  const debts = !isZero(position.debts);
  return (
    <AnchorFigure
      className={className}
      label={t("positionTotal")}
      value={
        <MoneyValue
          value={known || !isZero(position.total) ? position.total : null}
          tone="auto"
        />
      }
      aside={t("positionOn", { date: day(position.date) })}
      help={`${t("positionNote")}${differs ? ` ${t("positionOverlap")}` : ""}`}
    >
      <ShareBar
        className="mt-3"
        parts={parts.map(([key, , , fill]) => ({
          key,
          share: position.shares[key],
          fill,
        }))}
      />
      {debts && (
        <ShareBar
          className="mt-1 bg-transparent"
          size="sm"
          parts={[
            { key: "debts", share: position.shares.debts, fill: "expense" },
          ]}
        />
      )}
      <Breakdown
        className="mt-2"
        items={[
          ...parts.map(([key, label, href, fill]) => ({
            key,
            label: t(label),
            value: <MoneyValue value={valueOf(key)} tone="auto" />,
            fill,
            href: detailed && href === netWorthHref ? undefined : href,
          })),
          ...(debts
            ? [
                {
                  key: "debts",
                  label: t("positionDebts"),
                  value: <MoneyValue value={position.debts} />,
                  fill: "expense" as const,
                  minus: true,
                  minusLabel: common("sum_minus"),
                  href: detailed ? undefined : netWorthHref,
                },
              ]
            : []),
        ]}
      />
      {selected !== null && (
        <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
          {t("positionSelected")}{" "}
          <MoneyValue
            value={selected}
            className="font-medium text-foreground"
          />
        </p>
      )}
      {!detailed && (!known || position.limited) && (
        <p className="mt-2 text-[13px] leading-5 text-warning">
          {t(known ? "positionLimited" : "positionFirst")}{" "}
          <Link
            href={known ? netWorthHref : "/app/accounts"}
            aria-label={known ? t("netWorthOpen") : undefined}
            className="font-medium text-primary hover:underline"
          >
            {t(known ? "positionLimitedAction" : "positionFirstAction")}
          </Link>
        </p>
      )}
    </AnchorFigure>
  );
}
