import { useFormatter, useTranslations } from "next-intl";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { TableFrame } from "@/components/ui/table-frame";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  hasLabel,
  type ReportCell,
  type ReportDocument,
  type ReportSection,
} from "../application/reports";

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
  totalRows = section.rows.length,
}: {
  section: ReportSection;
  totalRows?: number;
}) {
  const t = useTranslations("Reports");
  const ui = useTranslations("ReportsUI");
  const title = t(`section_${section.key}` as Key);
  const rows = section.rows.slice(0, screenRows);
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
          <table className="data-table">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {section.columns.map((column, index) => (
                  <th
                    key={column}
                    scope="col"
                    className={cn(numeric(index) && "num")}
                  >
                    {t(`column_${column}` as Key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, index) => {
                    const content = <Cell section={section} cell={cell} />;
                    const money = numeric(index);
                    return index === 0 ? (
                      <th
                        key={index}
                        scope="row"
                        className={cn(money ? "num" : "min-w-28")}
                      >
                        {content}
                      </th>
                    ) : (
                      <td
                        key={index}
                        className={cn(
                          money ? "num whitespace-nowrap" : "min-w-36",
                        )}
                      >
                        {content}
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
        <p className="border-t border-divider px-4 py-2 text-xs leading-4 text-muted-foreground">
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
  totalRows,
}: {
  document: ReportDocument;
  headerActions?: React.ReactNode;
  totalRows?: Record<string, number>;
}) {
  const t = useTranslations("Reports");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const wide = (section: ReportSection) => section.columns.length > 3;
  return (
    <div className="space-y-3">
      <Panel title={t(`type_${document.type}`)} actions={headerActions}>
        <StatGrid className="sm:grid-cols-2 xl:grid-cols-4">
          <Stat label={t("period")}>
            {day(document.from)} – {day(document.to)}
          </Stat>
          <Stat label={t("basis")}>
            {t(`basisName_${document.basis}` as Key)}
          </Stat>
          <Stat label={t("accounts")}>
            <span className="[overflow-wrap:anywhere]">
              {document.accountNames.join(", ") || t("noAccounts")}
            </span>
          </Stat>
          <Stat label={t("generatedAt")}>
            {format.dateTime(new Date(document.generatedAt), {
              dateStyle: "medium",
              timeStyle: "short",
            })}
            {" · "}
            {document.currency}
          </Stat>
        </StatGrid>
        {document.limitations.length > 0 && (
          <Notice tone="warning" title={t("limitationLabel")} className="mt-3">
            {document.limitations
              .map((key) => t(`limitation_${key}` as Key))
              .join(" ")}
          </Notice>
        )}
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        {document.sections.map((section) => (
          <div
            key={section.key}
            className={cn("min-w-0", wide(section) && "lg:col-span-2")}
          >
            <SectionTable
              section={section}
              totalRows={totalRows?.[section.key]}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
