import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Accounts } from "@/modules/accounts/application/accounts";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import type { Investments } from "@/modules/investments/application/investments";
import type { Planning } from "@/modules/planning/application/planning";
import { addDays, previousPeriod } from "@/modules/planning/domain/calendar";
import {
  addMonths,
  daysInMonth,
  groupPurchases,
  withCardPart,
  withCardSpending,
} from "@/modules/cards/domain/card";
import { hasPosition } from "@/modules/investments/read-models/investments";
import type { Ledger } from "@/modules/transactions/application/ledger";
import { categoryGroups } from "@/modules/transactions/domain/categories";
import { Money } from "@/modules/transactions/domain/ledger";
import { day } from "@/modules/transactions/contracts/validation";

import {
  reportTypes,
  type ReportCell,
  type ReportDocument,
  type ReportSection,
  type ReportsState,
} from "../domain/state";
export {
  reportTypes,
  type PeriodClosing,
  type ReportCell,
  type ReportDocument,
  type ReportSchedule,
  type ReportSection,
  type ReportsState,
  type ReportType,
  type ReportVersion,
} from "../domain/state";
export interface ReportsRepository {
  read(context: AccessContext): Promise<ReportsState>;
  change<T>(
    context: AccessContext,
    change: (state: ReportsState) => T,
  ): Promise<T>;
}
export interface PdfDocument {
  title: string;
  meta: string[];
  sections: { title: string; columns: string[]; rows: string[][] }[];
  footer: string;
  emptyLabel: string;
}
/** Port: PDF is produced by an adapter; report rules never depend on how. */
export interface PdfRenderer {
  render(document: PdfDocument): Promise<Uint8Array>;
}
export interface ReportsRuntime {
  id(): string;
  now(): string;
  today(): string;
}
const buildSchema = z
  .object({
    type: z.enum(reportTypes),
    from: day,
    to: day,
    accountIds: z.array(z.string().uuid()).max(100).optional(),
  })
  .strict()
  .refine((v) => v.from <= v.to);
import { closeSchema, scheduleSchema } from "../contracts/validation";
import { closingView, monthRange } from "../read-models/closings";
import {
  appendReportVersion,
  closePeriod,
  createSchedule,
  reopenPeriod,
  runScheduleOccurrence,
  setScheduleActive,
} from "../commands/reports";
const text = (value: string | null): ReportCell => ({ kind: "text", value });
const money = (value: string | null): ReportCell => ({ kind: "money", value });

/** Deterministic reports over the same use cases as the screens. None of this requires AI. */
export class Reports {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: ReportsRepository,
    private readonly services: {
      ledger: Ledger;
      accounts: Accounts;
      balances: Balances;
      cards: Cards;
      planning: Planning;
      investments: Investments;
    },
    private readonly runtime: ReportsRuntime,
  ) {}
  async build(
    session: string | undefined,
    input: unknown,
  ): Promise<ReportDocument> {
    await this.access.authorize(session, "reports:read");
    const parsed = buildSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { type, from, to, accountIds } = parsed.data;
    const { ledger, cards, planning, investments, accounts } = this.services;
    const query = await ledger.query(session, { from, to, accountIds });
    const allAccounts = await accounts.list(session);
    const base = {
      type,
      from,
      to,
      currency: "BRL" as const,
      accountNames: query.accountNames,
      generatedAt: this.runtime.now(),
    };
    const limitations: string[] = [];
    if (query.unconverted.length) limitations.push("unconvertedCurrency");
    if (accountIds && accountIds.length < allAccounts.length)
      limitations.push("accountsExcluded");
    if (query.transferBoundary) limitations.push("transferBoundary");
    // Until the two sides are linked they are an income and an expense in these totals.
    if (["summary", "categories", "cash-flow"].includes(type)) {
      const inReport = new Set(query.entries.map((entry) => entry.id));
      if (
        (await ledger.transferMatches(session)).some(
          (match) =>
            inReport.has(match.outflowId) || inReport.has(match.inflowId),
        )
      )
        limitations.push("possibleTransfer");
    }
    const name = (id: string) =>
      allAccounts.find((account) => account.id === id)?.nickname ?? "";
    // Expenses here are only what left the accounts. What the cards add goes beside each category,
    // including those bought only on a card. Cards belong to no account: a selection leaves them out.
    const categorySection = async (): Promise<ReportSection> => {
      const spent = query.charts.categories;
      const labels = await ledger.labels(session);
      const purchases = limitations.includes("accountsExcluded")
        ? []
        : groupPurchases(
            (await cards.purchasesBetween(session, { from, to })).categories,
            categoryGroups(labels),
          );
      const seen = new Set(spent.map((item) => item.categoryId));
      const cardOnly = purchases.filter(
        ({ categoryId, amount }) =>
          !seen.has(categoryId) && !/^-?0+(\.0+)?$/.test(amount),
      );
      const names = new Map(labels.map(({ id, name }) => [id, name]));
      const items = withCardPart(
        [
          ...spent.map(({ categoryId, name, amount }) => ({
            categoryId,
            name,
            amount,
          })),
          ...cardOnly.map(({ categoryId }) => ({
            categoryId,
            name: categoryId ? (names.get(categoryId) ?? null) : null,
            amount: "0.00",
          })),
        ],
        purchases,
      );
      const hasCards = items.some((item) => item.onCards !== null);
      return {
        key: "categories",
        columns: ["category", "amount", ...(hasCards ? ["onCards"] : [])],
        rows: items.map((item) => [
          text(item.name),
          money(item.amount),
          ...(hasCards ? [money(item.onCards ?? "0.00")] : []),
        ]),
      };
    };
    const months: string[] = [];
    for (
      let cycle = from.slice(0, 7);
      cycle <= to.slice(0, 7);
      cycle = addMonths(cycle, 1)
    )
      months.push(cycle);
    // A limit belongs to a month: each row says which one, so that no month passes for the period.
    const budgetSection = async (): Promise<ReportSection> => {
      const views = await Promise.all(
        months.map(async (month) => ({
          month,
          items: (await planning.budgets(session, { month })).items,
        })),
      );
      return {
        key: "budgets",
        columns: [
          "budget",
          ...(months.length > 1 ? ["month"] : []),
          "limit",
          "realized",
          "committed",
          "available",
        ],
        rows: views.flatMap(({ month, items }) =>
          items
            .filter(({ budget }) => budget.startMonth <= month)
            .map(({ budget, result }) => [
              text(budget.name),
              ...(months.length > 1 ? [text(month)] : []),
              money(result.limit),
              money(result.realized),
              money(result.committed),
              money(result.available),
            ]),
        ),
      };
    };
    // Three bases, never added together: each column answers its own question.
    const cardSection = async (): Promise<ReportSection> => {
      const views = await Promise.all(
        months.map((cycle) => cards.views(session, { month: cycle })),
      );
      return {
        key: "bases",
        columns: ["month", "consumption", "commitments", "cashPaid"],
        rows: views.map((view) => [
          { kind: "text", value: view.month },
          money(view.consumption.total),
          money(view.commitments.total),
          money(view.cash.total),
        ]),
      };
    };
    switch (type) {
      case "summary": {
        const earlier = previousPeriod(from, to);
        const before = await ledger.query(session, { ...earlier, accountIds });
        const cardless = limitations.includes("accountsExcluded");
        // With the cards, as in the overview; cards belong to no account, so a selection has none.
        const [spending, spendingBefore] = await Promise.all(
          (
            [
              [query.totals, { from, to }],
              [before.totals, earlier],
            ] as const
          ).map(async ([totals, period]) =>
            cardless || !totals
              ? null
              : withCardSpending(
                  totals,
                  (await cards.purchasesBetween(session, period)).total,
                ),
          ),
        );
        // Budgets and cards cover the whole space, so they stay out of an account selection.
        const whole = cardless
          ? []
          : (await Promise.all([budgetSection(), cardSection()])).filter(
              ({ key, rows }) => (key === "budgets" ? rows.length > 0 : true),
            );
        return {
          ...base,
          basis: "cash",
          limitations,
          sections: [
            {
              key: "totals",
              columns: ["metric", "amount", "previousAmount"],
              rows: [
                "income" as const,
                ...(cardless ? [] : (["spent", "left"] as const)),
                "expense" as const,
                "result" as const,
                "transferIn" as const,
                "transferOut" as const,
                "cardPayment" as const,
              ].map((metric) => {
                const of = (
                  totals: typeof query.totals,
                  withCards: typeof spending,
                ) =>
                  metric === "spent" || metric === "left"
                    ? (withCards?.[metric] ?? null)
                    : (totals?.[metric] ?? null);
                return [
                  text(metric),
                  money(of(query.totals, spending)),
                  money(of(before.totals, spendingBefore)),
                ];
              }),
            },
            await categorySection(),
            {
              key: "merchants",
              columns: ["merchant", "count", "amount"],
              rows: query.merchants.map((item) => [
                text(item.name),
                { kind: "number", value: String(item.count) },
                money(item.amount),
              ]),
            },
            ...whole,
          ],
        };
      }
      case "categories":
        return {
          ...base,
          basis: "cash",
          limitations,
          sections: [await categorySection()],
        };
      case "cash-flow":
        return {
          ...base,
          basis: "cash",
          limitations,
          sections: [
            {
              key: "months",
              columns: ["month", "income", "expense"],
              rows: query.charts.monthly.map((item) => [
                { kind: "text", value: item.month },
                money(item.income),
                money(item.expense),
              ]),
            },
            {
              key: "movements",
              columns: ["date", "description", "account", "amount"],
              rows: query.evidence
                .slice()
                .sort((a, b) => a.date.localeCompare(b.date))
                .slice(0, 1000)
                .map((leg) => [
                  { kind: "date", value: leg.date },
                  text(
                    query.entries.find((entry) => entry.id === leg.entryId)
                      ?.description ?? "",
                  ),
                  text(name(leg.accountId)),
                  money(leg.amount),
                ]),
            },
          ],
        };
      case "card-bases":
        return {
          ...base,
          basis: "card-bases",
          limitations,
          sections: [await cardSection()],
        };
      case "budgets":
        return {
          ...base,
          basis: "budget",
          limitations,
          sections: [await budgetSection()],
        };
      case "net-worth": {
        const current = await investments.netWorth(session);
        const series = await investments.netWorthSeries(session, 12);
        limitations.push(...current.result.limitations);
        return {
          ...base,
          basis: "net-worth",
          limitations,
          sections: [
            {
              key: "composition",
              columns: ["metric", "amount"],
              rows: (
                [
                  ["cash", current.result.cash],
                  ["investments", current.result.investments],
                  ["otherAssets", current.result.otherAssets],
                  [
                    "liabilities",
                    new Money(0).minus(current.result.liabilities).toFixed(2),
                  ],
                  ["total", current.result.total],
                ] as const
              ).map(([metric, value]) => [text(metric), money(value)]),
            },
            {
              key: "evolution",
              columns: ["date", "amount"],
              // A month before the first balance is left out: it is not a net worth of zero.
              rows: series
                .filter(hasPosition)
                .map((point) => [
                  { kind: "date", value: point.date },
                  money(point.total),
                ]),
            },
          ],
        };
      }
    }
  }
  /** New ids for the shared commands. */
  private context() {
    return { newId: () => this.runtime.id() };
  }
  async saveVersion(session: string | undefined, input: unknown) {
    const document = await this.build(session, input);
    const context = await this.access.authorize(session, "reports:write");
    return this.repository.change(context, (state) =>
      appendReportVersion(
        state,
        { document, origin: "manual" },
        this.context(),
      ),
    );
  }
  async versions(session: string | undefined) {
    const context = await this.access.authorize(session, "reports:read");
    const state = await this.repository.read(context);
    return state.versions
      .map(({ document, ...version }) => {
        void document;
        return version;
      })
      .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  }
  async version(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "reports:read");
    const state = await this.repository.read(context);
    const found = state.versions.find((item) => item.id === id);
    if (!found) throw new ApplicationFailure("notFound");
    return found;
  }
  // ---- schedules ----
  async schedules(session: string | undefined) {
    const context = await this.access.authorize(session, "reports:read");
    return (await this.repository.read(context)).schedules;
  }
  async createSchedule(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "reports:write");
    const parsed = scheduleSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      createSchedule(state, parsed.data, this.context()),
    );
  }
  async setScheduleActive(
    session: string | undefined,
    id: string,
    active: boolean,
  ) {
    const context = await this.access.authorize(session, "reports:write");
    return this.repository.change(context, (state) =>
      setScheduleActive(state, { id, active }),
    );
  }
  /**
   * Worker entry: one overdue occurrence per schedule per round, using the persisted nextRun.
   * Reading a page never calls this method. Repeated delivery finds the advanced nextRun.
   */
  async runDue(session: string | undefined) {
    const context = await this.access.authorize(session, "reports:write");
    const today = this.runtime.today();
    const state = await this.repository.read(
      await this.access.authorize(session, "reports:read"),
    );
    const generated: string[] = [];
    for (const schedule of state.schedules) {
      if (!schedule.active || schedule.nextRun > today) continue;
      const days = schedule.frequency === "weekly" ? 7 : null;
      const to = addDays(schedule.nextRun, -1);
      const from =
        days !== null
          ? addDays(schedule.nextRun, -days)
          : `${addMonths(schedule.nextRun.slice(0, 7), -1)}-01`;
      const document = await this.build(session, {
        type: schedule.type,
        from,
        to,
      });
      const nextRun =
        days !== null
          ? addDays(schedule.nextRun, days)
          : nextMonthly(schedule.nextRun);
      const id = await this.repository.change(context, (draft) =>
        runScheduleOccurrence(
          draft,
          { schedule, document, nextRun },
          this.context(),
        ),
      );
      if (id) generated.push(id);
    }
    return generated;
  }
  // ---- periodic closing ----
  async closings(session: string | undefined) {
    const context = await this.access.authorize(session, "reports:read");
    const state = await this.repository.read(context);
    const out = [];
    for (const closing of state.closings.sort((a, b) =>
      b.month.localeCompare(a.month),
    )) {
      const { from, to } = monthRange(closing.month);
      const now = await this.services.ledger.query(session, { from, to });
      out.push(closingView(closing, now.totals));
    }
    return out;
  }
  async closePeriod(session: string | undefined, input: unknown) {
    const parsed = closeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { from, to } = monthRange(parsed.data.month);
    if (to >= this.runtime.today()) throw new ApplicationFailure("invalid");
    const document = await this.build(session, { type: "summary", from, to });
    const totals = await this.services.ledger.query(session, { from, to });
    const context = await this.access.authorize(session, "reports:write");
    return this.repository.change(context, (state) =>
      closePeriod(
        state,
        {
          month: parsed.data.month,
          note: parsed.data.note,
          document,
          totals: {
            income: totals.totals?.income ?? "0.00",
            expense: totals.totals?.expense ?? "0.00",
            result: totals.totals?.result ?? "0.00",
          },
        },
        this.context(),
      ),
    );
  }
  async reopenPeriod(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "reports:write");
    return this.repository.change(context, (state) =>
      reopenPeriod(state, { id }),
    );
  }
}
export { monthRange } from "../read-models/closings";
function nextMonthly(date: string) {
  const cycle = addMonths(date.slice(0, 7), 1);
  const dayOfMonth = Math.min(Number(date.slice(8, 10)), daysInMonth(cycle));
  return `${cycle}-${String(dayOfMonth).padStart(2, "0")}`;
}
/** Tabular form with the same document header the PDF has (RF-12). */
export function reportCsv(
  document: ReportDocument,
  label: (key: string) => string,
) {
  const quote = (value: string) => {
    const safe =
      /^[\s﻿]*[=+\-@]/u.test(value) && !/^-?\d+(\.\d+)?$/u.test(value)
        ? `'${value}`
        : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const lines: string[] = [
    [label("period"), `${document.from} / ${document.to}`].map(quote).join(","),
    [label("currency"), document.currency].map(quote).join(","),
    [label("basis"), label(`basisName_${document.basis}`)].map(quote).join(","),
    [label("accounts"), document.accountNames.join("; ")].map(quote).join(","),
    [label("generatedAt"), document.generatedAt].map(quote).join(","),
  ];
  for (const section of document.sections) {
    lines.push("", quote(label(`section_${section.key}`)));
    lines.push(
      section.columns
        .map((column) => quote(label(`column_${column}`)))
        .join(","),
    );
    for (const row of section.rows)
      lines.push(
        row
          .map((cell) =>
            quote(
              cell.kind === "text" && cell.value && hasLabel(section.key)
                ? label(`metric_${cell.value}`)
                : (cell.value ?? ""),
            ),
          )
          .join(","),
      );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}
/** Sections whose first column holds metric keys rather than user text. */
export function hasLabel(section: string) {
  return section === "totals" || section === "composition";
}
