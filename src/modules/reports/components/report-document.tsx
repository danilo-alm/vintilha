import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Columns } from "@/components/ui/columns";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { TableFrame } from "@/components/ui/table-frame";
import { usePeriod } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { previousPeriod } from "@/modules/planning/domain/calendar";
import { ShareBar, type ShareFill } from "@/components/financial/share-bar";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  hasLabel,
  type ReportCell,
  type ReportDocument,
  type ReportSection,
} from "../application/reports";
import { budgetRowShares, sectionShares } from "../domain/shares";

/** The screen does not carry every row of a long list; the saved PDF and CSV do. */
const screenRows = 200;

type Key = Parameters<ReturnType<typeof useTranslations<"Reports">>>[0];

function Cell({ section, cell }: { section: ReportSection; cell: ReportCell }) {
  const t = useTranslations("Reports");
  const flow = useTranslations("LedgerFlow");
  const format = useFormatter();
  if (cell.kind === "money")
    return <MoneyValue value={cell.value} tone="auto" />;
  if (cell.value === null) return <>{flow("uncategorized")}</>;
  if (cell.kind === "date")
    return (
      <time dateTime={cell.value} className="whitespace-nowrap">
        {format.dateTime(new Date(`${cell.value}T12:00:00Z`), {
          dateStyle: "medium",
          timeZone: "UTC",
        })}
      </time>
    );
  if (cell.kind === "text" && hasLabel(section.key))
    return <>{t(`metric_${cell.value}` as Key)}</>;
  if (/^\d{4}-\d{2}$/.test(cell.value))
    return (
      <span className="whitespace-nowrap first-letter:uppercase">
        {format.dateTime(new Date(`${cell.value}-15T12:00:00Z`), {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })}
      </span>
    );
  return <>{cell.value}</>;
}

function SectionTable({
  section,
  previous,
  totalRows = section.rows.length,
}: {
  section: ReportSection;
  /** What the comparison column compares with. */
  previous: { from: string; to: string };
  totalRows?: number;
}) {
  const t = useTranslations("Reports");
  const ui = useTranslations("ReportsUI");
  const overview = useTranslations("OverviewExtras");
  const { range } = usePeriod();
  const title = t(`section_${section.key}` as Key);
  const rows = section.rows.slice(0, screenRows);
  const shares = sectionShares(section);
  const limits = section.key === "budgets" ? budgetRowShares(section) : [];
  const fillOf = (index: number): ShareFill =>
    section.columns[index] === "expense" ? "expense" : "2";
  // Beside each category, as in the overview, and not as one more column.
  const onCards = section.columns.indexOf("onCards");
  // Three columns of money do not fit a phone: there each row reads as label and value.
  const stacked = section.columns.length - (onCards < 0 ? 0 : 1) > 2;
  const heading = (index: number) => {
    const column = section.columns[index]!;
    return column === "previousAmount"
      ? range(previous.from, previous.to)
      : t(`column_${column}` as Key);
  };
  const numeric = (index: number) =>
    section.rows[0]?.[index]?.kind === "money" ||
    section.rows[0]?.[index]?.kind === "number";
  return (
    <Panel title={title} flush>
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-[13px] leading-5 text-muted-foreground">
          {t("emptySection")}
        </p>
      ) : (
        <TableFrame label={title}>
          <table className={cn("data-table", stacked && "data-table-stack")}>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {section.columns.map((column, index) =>
                  index === onCards ? null : (
                    <th
                      key={column}
                      scope="col"
                      className={cn(numeric(index) && "num")}
                    >
                      {column === "previousAmount" ? (
                        <>
                          <span>{t("column_previousAmount")}</span>
                          <span className="block font-normal">
                            {heading(index)}
                          </span>
                        </>
                      ) : (
                        heading(index)
                      )}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, index) => {
                    if (index === onCards) return null;
                    const cardPart =
                      section.columns[index] === "amount"
                        ? row[onCards]?.value
                        : null;
                    const share = shares[rowIndex]?.[index] ?? null;
                    const limit =
                      section.columns[index] === "realized"
                        ? limits[rowIndex]
                        : null;
                    const exceeded =
                      section.columns[index] === "available"
                        ? (limits[rowIndex]?.exceeded ?? null)
                        : null;
                    const content = (
                      <>
                        {exceeded === null ? (
                          <Cell section={section} cell={cell} />
                        ) : (
                          <>
                            <MoneyValue value={exceeded} tone="danger" />{" "}
                            {t("overLimit")}
                          </>
                        )}
                        {limit && (
                          <ShareBar
                            size="sm"
                            className="mt-1 ml-auto min-w-14"
                            parts={(["realized", "committed"] as const).map(
                              (key) => ({
                                key,
                                share: limit[key],
                                fill: limit.over ? "danger" : "2",
                                planned: key === "committed",
                              }),
                            )}
                          />
                        )}
                        {share !== null && (
                          <ShareBar
                            size="sm"
                            className="mt-1 ml-auto min-w-14"
                            parts={[
                              { key: "amount", share, fill: fillOf(index) },
                            ]}
                          />
                        )}
                        {cardPart && /[1-9]/.test(cardPart) && (
                          <span className="mt-1 block text-xs leading-4 font-normal text-muted-foreground">
                            + <MoneyValue value={cardPart} />{" "}
                            {overview("onCards")}
                          </span>
                        )}
                      </>
                    );
                    const money = numeric(index);
                    return index === 0 ? (
                      <th
                        key={index}
                        scope="row"
                        title={
                          cell.kind === "text" && !hasLabel(section.key)
                            ? (cell.value ?? undefined)
                            : undefined
                        }
                        className={cn(
                          money
                            ? "num"
                            : !stacked &&
                                "max-w-28 truncate min-[24rem]:max-w-40 sm:max-w-none",
                        )}
                      >
                        {content}
                      </th>
                    ) : (
                      <td
                        key={index}
                        className={cn(
                          money ? "num whitespace-nowrap" : "min-w-36",
                        )}
                        data-label={heading(index)}
                      >
                        <div className="min-w-0">{content}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      )}
      {totalRows > rows.length && (
        <p className="row-line px-4 py-2 text-xs leading-4 text-muted-foreground">
          {ui("rowsCut", { shown: rows.length, total: totalRows })}
        </p>
      )}
    </Panel>
  );
}

/** The whole document on screen: what the numbers cover comes first, then the tables. */
export function ReportDocumentView({
  document,
  headerActions,
  controls,
  totalRows,
}: {
  document: ReportDocument;
  headerActions?: React.ReactNode;
  /** What changes the document, folded under what it covers. */
  controls?: React.ReactNode;
  totalRows?: Record<string, number>;
}) {
  const ui = useTranslations("ReportsUI");
  const t = useTranslations("Reports");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  // A wide table takes the whole line; the narrow ones between two wide share two columns.
  const wide = (section: ReportSection) => section.columns.length > 3;
  const groups: ReportSection[][] = [];
  for (const section of document.sections) {
    const last = groups.at(-1);
    if (last && !wide(section) && !wide(last[0]!)) last.push(section);
    else groups.push([section]);
  }
  const previous = previousPeriod(document.from, document.to);
  return (
    <div className="space-y-3">
      <Panel
        title={t(`type_${document.type}`)}
        description={
          <>
            {t(`basisName_${document.basis}` as Key)}. {t("accounts")}:{" "}
            {document.accountNames.join(", ") || t("noAccounts")}.{" "}
            {t("generatedAt")}{" "}
            {format.dateTime(new Date(document.generatedAt), {
              dateStyle: "medium",
              timeStyle: "short",
            })}
            {" · "}
            {document.currency}
          </>
        }
        actions={headerActions}
      >
        <p className="flex flex-wrap gap-x-2 text-[13px] leading-5">
          <span className="font-medium whitespace-nowrap">
            {day(document.from)} – {day(document.to)}
          </span>
          <span className="text-muted-foreground">
            {ui("accountCount", { count: document.accountNames.length })}
          </span>
        </p>
        {controls}
        {document.limitations.length > 0 && (
          <Notice tone="warning" title={t("limitationLabel")} className="mt-3">
            {document.limitations
              .map((key) => t(`limitation_${key}` as Key))
              .join(" ")}
            {document.limitations.includes("possibleTransfer") && (
              <>
                {" "}
                <Link
                  href="/app/review?type=transfer-match"
                  className="font-medium underline underline-offset-2"
                >
                  {ui("reviewTransfers")}
                </Link>
              </>
            )}
          </Notice>
        )}
      </Panel>
      {groups.map((group) => (
        <Columns
          key={group[0]!.key}
          // The rows, and the title and header that every table has.
          sizes={group.map(
            (section) => Math.min(section.rows.length, screenRows) + 2,
          )}
        >
          {group.map((section) => (
            <SectionTable
              key={section.key}
              section={section}
              previous={previous}
              totalRows={totalRows?.[section.key]}
            />
          ))}
        </Columns>
      ))}
    </div>
  );
}
