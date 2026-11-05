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
import { addDays } from "@/modules/planning/domain/calendar";
import { addMonths, daysInMonth } from "@/modules/cards/domain/card";
import type { Ledger } from "@/modules/transactions/application/ledger";
import { day } from "@/modules/transactions/application/validation";

export const reportTypes = [
  "summary",
  "categories",
  "cash-flow",
  "card-bases",
  "budgets",
  "net-worth",
] as const;
export type ReportType = (typeof reportTypes)[number];
export interface ReportCell {
  /** `money` values are exact decimal strings; the interface formats them. */
  kind: "text" | "money" | "number" | "date";
  value: string | null;
}
export interface ReportSection {
  key: string;
  /** Translation keys under the Reports namespace. */
  columns: string[];
  rows: ReportCell[][];
}
/** Everything a reader needs to reproduce the numbers: nothing depends on the screen state. */
export interface ReportDocument {
  type: ReportType;
  from: string;
  to: string;
  currency: "BRL";
  basis: string;
  accountNames: string[];
  generatedAt: string;
  sections: ReportSection[];
  limitations: string[];
}
export interface ReportVersion {
  id: string;
  version: number;
  type: ReportType;
  from: string;
  to: string;
  /** Sequential per type and period: regenerating adds a version, never replaces one. */
  number: number;
  generatedAt: string;
  origin: "manual" | "schedule" | "closing";
  document: ReportDocument;
}
export interface ReportSchedule {
  id: string;
  version: number;
  type: ReportType;
  frequency: "weekly" | "monthly";
  nextRun: string;
  active: boolean;
}
export interface PeriodClosing {
  id: string;
  version: number;
  month: string;
  status: "closed" | "reopened";
  closedAt: string;
  note: string;
  reportVersionId: string;
  /** Totals when closed; later changes appear as a difference, never overwrite this. */
  totals: { income: string; expense: string; result: string };
}
export interface ReportsState {
  versions: ReportVersion[];
  schedules: ReportSchedule[];
  closings: PeriodClosing[];
}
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
const scheduleSchema = z
  .object({
    type: z.enum(reportTypes),
    frequency: z.enum(["weekly", "monthly"]),
    nextRun: day,
  })
  .strict();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const closeSchema = z
  .object({ month, note: z.string().max(500).trim().default("") })
  .strict();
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
    const name = (id: string) =>
      allAccounts.find((account) => account.id === id)?.nickname ?? "";
    switch (type) {
      case "summary":
        return {
          ...base,
          basis: "cash",
          limitations,
          sections: [
            {
              key: "totals",
              columns: ["metric", "amount"],
              rows: (
                [
                  ["income", query.totals?.income],
                  ["expense", query.totals?.expense],
                  ["result", query.totals?.result],
                  ["transferIn", query.totals?.transferIn],
                  ["transferOut", query.totals?.transferOut],
                ] as const
              ).map(([metric, value]) => [text(metric), money(value ?? null)]),
            },
            {
              key: "merchants",
              columns: ["merchant", "count", "amount"],
              rows: query.merchants.map((item) => [
                text(item.name),
                { kind: "number", value: String(item.count) },
                money(item.amount),
              ]),
            },
          ],
        };
      case "categories":
        return {
          ...base,
          basis: "cash",
          limitations,
          sections: [
            {
              key: "categories",
              columns: ["category", "amount"],
              rows: query.charts.categories.map((item) => [
                text(item.name),
                money(item.amount),
              ]),
            },
          ],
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
      case "card-bases": {
        // Three bases, never added together: each section answers its own question.
        const months: string[] = [];
        for (
          let cycle = from.slice(0, 7);
          cycle <= to.slice(0, 7);
          cycle = addMonths(cycle, 1)
        )
          months.push(cycle);
        const views = await Promise.all(
          months.map((cycle) => cards.views(session, { month: cycle })),
        );
        return {
          ...base,
          basis: "card-bases",
          limitations,
          sections: [
            {
              key: "bases",
              columns: ["month", "consumption", "commitments", "cashPaid"],
              rows: views.map((view) => [
                { kind: "text", value: view.month },
                money(view.consumption.total),
                money(view.commitments.total),
                money(view.cash.total),
              ]),
            },
          ],
        };
      }
      case "budgets": {
        const budgets = await planning.budgets(session, {
          month: from.slice(0, 7),
        });
        return {
          ...base,
          basis: "budget",
          limitations,
          sections: [
            {
              key: "budgets",
              columns: [
                "budget",
                "limit",
                "realized",
                "committed",
                "available",
              ],
              rows: budgets.items.map(({ budget, result }) => [
                text(budget.name),
                money(result.limit),
                money(result.realized),
                money(result.committed),
                money(result.available),
              ]),
            },
          ],
        };
      }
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
                  ["liabilities", current.result.liabilities],
                  ["total", current.result.total],
                ] as const
              ).map(([metric, value]) => [text(metric), money(value)]),
            },
            {
              key: "evolution",
              columns: ["date", "amount"],
              rows: series.map((point) => [
                { kind: "date", value: point.date },
                money(point.total),
              ]),
            },
          ],
        };
      }
    }
  }
  private nextNumber(
    state: ReportsState,
    type: ReportType,
    from: string,
    to: string,
  ) {
    return (
      state.versions
        .filter((v) => v.type === type && v.from === from && v.to === to)
        .reduce((max, v) => Math.max(max, v.number), 0) + 1
    );
  }
  private appendVersion(
    state: ReportsState,
    document: ReportDocument,
    origin: ReportVersion["origin"],
  ) {
    if (state.versions.length >= 2000) throw new ApplicationFailure("capacity");
    const version: ReportVersion = {
      id: this.runtime.id(),
      version: 0,
      type: document.type,
      from: document.from,
      to: document.to,
      number: this.nextNumber(state, document.type, document.from, document.to),
      generatedAt: document.generatedAt,
      origin,
      document,
    };
    state.versions.push(version);
    return version;
  }
  async saveVersion(session: string | undefined, input: unknown) {
    const document = await this.build(session, input);
    const context = await this.access.authorize(session, "reports:write");
    return this.repository.change(context, (state) =>
      this.appendVersion(state, document, "manual"),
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
    return this.repository.change(context, (state) => {
      if (state.schedules.length >= 20)
        throw new ApplicationFailure("capacity");
      const schedule: ReportSchedule = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        active: true,
      };
      state.schedules.push(schedule);
      return schedule;
    });
  }
  async setScheduleActive(
    session: string | undefined,
    id: string,
    active: boolean,
  ) {
    const context = await this.access.authorize(session, "reports:write");
    return this.repository.change(context, (state) => {
      const schedule = state.schedules.find((item) => item.id === id);
      if (!schedule) throw new ApplicationFailure("notFound");
      schedule.active = active;
      return schedule;
    });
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
      await this.repository.change(context, (draft) => {
        const current = draft.schedules.find((item) => item.id === schedule.id);
        // Rechecked under the lock: two tabs opening the area generate one version.
        if (
          !current ||
          !current.active ||
          current.version !== schedule.version ||
          current.nextRun !== schedule.nextRun
        )
          return;
        generated.push(this.appendVersion(draft, document, "schedule").id);
        current.nextRun = nextRun;
      });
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
      out.push({
        ...closing,
        // Records changed after the closing show as a difference, never overwrite it.
        changedSince: (now.totals?.result ?? "0.00") !== closing.totals.result,
        currentResult: now.totals?.result ?? "0.00",
      });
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
    return this.repository.change(context, (state) => {
      const previous = state.closings.find(
        (item) => item.month === parsed.data.month,
      );
      if (previous?.status === "closed")
        throw new ApplicationFailure("conflict");
      const version = this.appendVersion(state, document, "closing");
      const values = {
        status: "closed" as const,
        closedAt: document.generatedAt,
        note: parsed.data.note,
        reportVersionId: version.id,
        totals: {
          income: totals.totals?.income ?? "0.00",
          expense: totals.totals?.expense ?? "0.00",
          result: totals.totals?.result ?? "0.00",
        },
      };
      if (previous) return Object.assign(previous, values);
      const closing: PeriodClosing = {
        ...values,
        id: this.runtime.id(),
        version: 0,
        month: parsed.data.month,
      };
      state.closings.push(closing);
      return closing;
    });
  }
  async reopenPeriod(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "reports:write");
    return this.repository.change(context, (state) => {
      const closing = state.closings.find((item) => item.id === id);
      if (!closing) throw new ApplicationFailure("notFound");
      closing.status = "reopened";
      return closing;
    });
  }
}
export function monthRange(cycle: string) {
  return {
    from: `${cycle}-01`,
    to: `${cycle}-${String(daysInMonth(cycle)).padStart(2, "0")}`,
  };
}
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
