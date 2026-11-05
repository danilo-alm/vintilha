import { z } from "zod";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { BalanceRepository } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import type { Investments } from "@/modules/investments/application/investments";
import {
  entryCapacity,
  type LedgerRepository,
} from "@/modules/transactions/application/ledger";
import { day } from "@/modules/transactions/application/validation";
import {
  Money,
  applyRule,
  matchingRule,
  normalized,
  type Entry,
  type EntryDetails,
  type ImportBatch,
  type ImportRow,
  type ImportRowStatus,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import {
  fingerprints,
  installmentOf,
  linesFromCsv,
  parseAmount,
  parseOfx,
  type ParsedLine,
} from "../domain/parsers";

const column = z.number().int().min(0).max(200);
const csvOptions = z
  .object({
    delimiter: z.enum([",", ";", "\t", "|"]).optional(),
    hasHeader: z.boolean(),
    dateFormat: z.enum([
      "yyyy-mm-dd",
      "dd/mm/yyyy",
      "mm/dd/yyyy",
      "dd-mm-yyyy",
    ]),
    decimalSeparator: z.enum([",", "."]),
    invertSign: z.boolean().optional(),
    mapping: z
      .object({
        date: column,
        description: column,
        amount: column.nullable().optional(),
        debit: column.nullable().optional(),
        credit: column.nullable().optional(),
        payee: column.nullable().optional(),
        externalId: column.nullable().optional(),
      })
      .strict()
      .refine(
        (m) =>
          (m.amount !== null && m.amount !== undefined) ||
          (m.debit !== null &&
            m.debit !== undefined &&
            m.credit !== null &&
            m.credit !== undefined),
      ),
  })
  .strict();
const target = z.discriminatedUnion("type", [
  z.object({ type: z.literal("account"), id: z.string().uuid() }).strict(),
  z
    .object({
      type: z.literal("card"),
      id: z.string().uuid(),
      /** Invoice (YYYY-MM) that receives the lines of this statement. */
      cycle: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    })
    .strict(),
]);
const source = z
  .object({
    format: z.enum(["csv", "ofx"]),
    fileName: z.string().max(200).trim().min(1),
    content: z.string().min(1).max(4_000_000),
    target,
    options: csvOptions.optional(),
  })
  .strict()
  .refine((v) => v.format !== "csv" || !!v.options);
const decisions = z
  .array(
    z
      .object({
        line: z.number().int().positive(),
        action: z.enum(["import", "skip"]),
      })
      .strict(),
  )
  .max(5000)
  .default([]);
const commitSchema = source.and(
  z.object({ requestId: z.string().uuid(), decisions }),
);
const correction = z
  .object({
    line: z.number().int().positive(),
    date: day,
    amount: z.string().min(1).max(30),
    description: z.string().max(160).trim().min(1),
  })
  .strict();
const reprocessSchema = z
  .object({ corrections: z.array(correction).min(1).max(5000) })
  .strict();
const operationsSchema = z
  .object({
    requestId: z.string().uuid(),
    fileName: z.string().max(200).trim().min(1),
    content: z.string().min(1).max(4_000_000),
    accountId: z.string().uuid(),
    apply: z.boolean(),
    delimiter: z.enum([",", ";", "\t", "|"]).optional(),
    hasHeader: z.boolean(),
    dateFormat: csvOptions.shape.dateFormat,
    decimalSeparator: z.enum([",", "."]),
    mapping: z
      .object({
        date: column,
        ticker: column,
        type: column,
        quantity: column,
        price: column,
        costs: column.nullable().optional(),
      })
      .strict(),
  })
  .strict();

export interface ImportRuntime {
  id(): string;
  now(): string;
}
const maxLines = 5000;
const dayNumber = (value: string) =>
  Math.round(new Date(`${value}T00:00:00Z`).getTime() / 86_400_000);
const emptyCounts = (): Record<ImportRowStatus, number> => ({
  imported: 0,
  duplicate: 0,
  skipped: 0,
  rejected: 0,
});
type Classified = ParsedLine & {
  fingerprint: string | null;
  state: "new" | "duplicate" | "possibleDuplicate" | "rejected";
  /** Existing manual record that may be the same movement; only the user can decide. */
  match: { id: string; date: string; description: string } | null;
  beforeReference: boolean;
};

/** CSV and OFX import with preview, repeat recognition and correction of rejected lines (RF-12). */
export class Imports {
  constructor(
    private readonly access: IdentityAccess,
    private readonly ledger: LedgerRepository,
    private readonly balances: BalanceRepository,
    private readonly accounts: AccountRepository,
    private readonly cards: Cards,
    private readonly investments: Investments,
    private readonly runtime: ImportRuntime,
  ) {}
  private lines(input: z.infer<typeof source>) {
    const parsed =
      input.format === "ofx"
        ? parseOfx(input.content)
        : {
            currency: null,
            account: null,
            balance: null,
            lines: linesFromCsv(input.content, input.options!),
          };
    if (parsed.lines.length > maxLines)
      throw new ApplicationFailure("capacity");
    return parsed;
  }
  private known(state: LedgerState) {
    const known = new Set<string>();
    for (const batch of state.imports)
      for (const row of batch.rows)
        if (row.fingerprint && row.status === "imported")
          known.add(row.fingerprint);
    for (const entry of state.entries) {
      if (entry.origin.externalId) known.add(entry.origin.externalId);
      if (entry.mergedEnd?.origin.externalId)
        known.add(entry.mergedEnd.origin.externalId);
    }
    return known;
  }
  private classify(
    lines: readonly ParsedLine[],
    scope: string,
    state: LedgerState,
    accountId: string | null,
    referenceDate: string | null,
  ): Classified[] {
    const known = this.known(state);
    const prints = fingerprints(lines, scope);
    const manual = state.entries.filter(
      (entry) => entry.accountId === accountId && !entry.origin.externalId,
    );
    return lines.map((line, index) => {
      const fingerprint = prints[index] ?? null;
      if (line.reason)
        return {
          ...line,
          fingerprint,
          state: "rejected",
          match: null,
          beforeReference: false,
        };
      if (fingerprint && known.has(fingerprint))
        return {
          ...line,
          fingerprint,
          state: "duplicate",
          match: null,
          beforeReference: false,
        };
      const value = new Money(line.amount!);
      const match = manual.find(
        (entry) =>
          new Money(entry.amount).eq(value.abs()) &&
          (value.isNegative()
            ? entry.kind === "expense"
            : entry.kind === "income") &&
          Math.abs(dayNumber(entry.date) - dayNumber(line.date!)) <= 2,
      );
      return {
        ...line,
        fingerprint,
        state: match ? "possibleDuplicate" : "new",
        match: match
          ? { id: match.id, date: match.date, description: match.description }
          : null,
        beforeReference: !!referenceDate && line.date! < referenceDate,
      };
    });
  }
  private async referenceDate(
    session: string | undefined,
    accountId: string | null,
  ) {
    if (!accountId) return null;
    const context = await this.access.authorize(session, "balances:read");
    return (
      (await this.balances.list(context)).find(
        (item) => item.accountId === accountId,
      )?.date ?? null
    );
  }
  private async checkTarget(
    session: string | undefined,
    input: z.infer<typeof target>,
  ) {
    if (input.type === "card") {
      await this.cards.get(session, input.id);
      return { accountId: null, currency: "BRL" as const };
    }
    const context = await this.access.authorize(session, "accounts:read");
    const account = await this.accounts.find(context, input.id);
    if (!account) throw new ApplicationFailure("notFound");
    return { accountId: account.id, currency: account.currency };
  }
  /** Reads a file without writing anything. */
  async preview(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:read");
    const parsed = source.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { accountId, currency } = await this.checkTarget(
      session,
      parsed.data.target,
    );
    const statement = this.lines(parsed.data);
    const state = await this.ledger.readLedger(context, undefined, ["imports"]);
    const rows = this.classify(
      statement.lines,
      parsed.data.target.id,
      state,
      accountId,
      await this.referenceDate(session, accountId),
    );
    const count = (value: Classified["state"]) =>
      rows.filter((row) => row.state === value).length;
    return {
      rows: rows.slice(0, 500).map(({ raw, ...row }) => {
        void raw;
        const rule = accountId
          ? matchingRule(state.rules, {
              description: row.description,
              payee: row.payee,
              accountId,
              kind: "expense",
            })
          : undefined;
        return { ...row, ruleName: rule?.name ?? null };
      }),
      totalLines: rows.length,
      counts: {
        new: count("new"),
        duplicate: count("duplicate"),
        possibleDuplicate: count("possibleDuplicate"),
        rejected: count("rejected"),
        beforeReference: rows.filter((row) => row.beforeReference).length,
      },
      /** The file's currency differs from the account: nothing is converted silently. */
      currencyMismatch: !!statement.currency && statement.currency !== currency,
      statementBalance: statement.balance,
    };
  }
  private entryFrom(
    row: Pick<ParsedLine, "date" | "amount" | "description" | "payee">,
    accountId: string,
    currency: EntryDetails["currency"],
    batchId: string,
    fingerprint: string | null,
    tenantId: string,
    state: LedgerState,
    recordedAt: string,
  ): Entry {
    const value = new Money(row.amount!);
    const provided: EntryDetails = {
      kind: value.isNegative() ? "expense" : "income",
      amount: value.abs().toFixed(2),
      currency,
      accountId,
      destinationAccountId: null,
      date: row.date!,
      destinationDate: null,
      description: row.description,
      payee: row.payee,
      notes: "",
      categoryId: null,
      tagIds: [],
      status: "posted",
    };
    const rule = matchingRule(state.rules, provided);
    const details = rule ? applyRule(rule, provided) : provided;
    return {
      ...details,
      id: this.runtime.id(),
      tenantId,
      version: 1,
      ruleId: rule?.id ?? null,
      origin: {
        type: "import",
        recordedAt,
        // The original keeps the file's own text, even when a rule renames the establishment.
        original: structuredClone(provided),
        batchId,
        externalId: fingerprint,
      },
      history: [{ version: 1, recordedAt, details: structuredClone(details) }],
    };
  }
  private row(
    line: Classified,
    status: ImportRowStatus,
    recordId: string | null,
    reason: string | null,
  ): ImportRow {
    return {
      line: line.line,
      raw: line.raw,
      date: line.date,
      amount: line.amount,
      description: line.description,
      payee: line.payee,
      fingerprint: line.fingerprint,
      status,
      reason,
      recordId,
    };
  }
  /**
   * Publishes the file. Rejected lines stay in the batch for correction; accepted ones are kept, so
   * fixing a line later does not redo the valid progress.
   */
  async commit(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = commitSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { requestId, decisions: choices, ...rest } = parsed.data;
    const { accountId, currency } = await this.checkTarget(
      session,
      rest.target,
    );
    const statement = this.lines(rest);
    const referenceDate = await this.referenceDate(session, accountId);
    const decide = new Map(choices.map((item) => [item.line, item.action]));
    if (rest.target.type === "card")
      return this.commitCard(session, requestId, rest, statement.lines, decide);
    return this.ledger.changeLedger(context, (state) => {
      const done = state.imports.find((batch) => batch.id === requestId);
      if (done) return this.present(done);
      const rows = this.classify(
        statement.lines,
        rest.target.id,
        state,
        accountId,
        referenceDate,
      );
      const recordedAt = this.runtime.now();
      const out: ImportRow[] = [];
      for (const line of rows) {
        const choice = decide.get(line.line);
        if (line.state === "rejected") {
          out.push(this.row(line, "rejected", null, line.reason));
          continue;
        }
        if (line.state === "duplicate") {
          out.push(this.row(line, "duplicate", null, "alreadyImported"));
          continue;
        }
        // A possible duplicate is only imported when the user says so.
        if (
          choice === "skip" ||
          (line.state === "possibleDuplicate" && choice !== "import")
        ) {
          out.push(this.row(line, "skipped", null, "userSkipped"));
          continue;
        }
        if (state.entries.length >= entryCapacity)
          throw new ApplicationFailure("capacity");
        const entry = this.entryFrom(
          line,
          accountId!,
          currency,
          requestId,
          line.fingerprint,
          context.tenantId,
          state,
          recordedAt,
        );
        state.entries.push(entry);
        out.push(this.row(line, "imported", entry.id, null));
      }
      const batch: ImportBatch = {
        id: requestId,
        version: 0,
        target: { type: "account", id: rest.target.id },
        format: rest.format,
        fileName: rest.fileName,
        recordedAt,
        options: rest.options ?? {},
        counts: this.countRows(out),
        rows: out,
      };
      state.imports.push(batch);
      return this.present(batch);
    });
  }
  private countRows(rows: readonly ImportRow[]) {
    const counts = emptyCounts();
    for (const row of rows) counts[row.status] += 1;
    return counts;
  }
  private present(batch: ImportBatch) {
    return {
      ...batch,
      rows: undefined,
      rejected: batch.rows.filter((row) => row.status === "rejected"),
    };
  }
  private async commitCard(
    session: string | undefined,
    requestId: string,
    rest: z.infer<typeof source>,
    lines: readonly ParsedLine[],
    decide: ReadonlyMap<number, "import" | "skip">,
  ) {
    const context = await this.access.authorize(session, "ledger:write");
    if (rest.target.type !== "card") throw new ApplicationFailure("invalid");
    const { id: cardId, cycle } = rest.target;
    const readContext = await this.access.authorize(session, "ledger:read");
    const previous = await this.ledger.readLedger(readContext, undefined, [
      "imports",
    ]);
    const done = previous.imports.find((batch) => batch.id === requestId);
    if (done) return this.present(done);
    const rows = this.classify(lines, cardId, previous, null, null);
    const accepted = rows.filter(
      (line) => line.state === "new" && decide.get(line.line) !== "skip",
    );
    // Charges carry their fingerprint, so repeating this step cannot duplicate a line.
    const created = await this.cards.importCharges(
      session,
      cardId,
      accepted.map((line) => {
        const value = new Money(line.amount!);
        const plan = installmentOf(line.description);
        return {
          externalId: line.fingerprint!,
          date: line.date!,
          description: line.description,
          merchant: line.payee,
          amount: value.abs().toFixed(2),
          // Lines are normalized so money out is negative. Statements that list purchases as
          // positive values use `invertSign`, which the import screen turns on for cards.
          credit: !value.isNegative(),
          cycle,
          installments: plan?.of ?? 1,
          installmentNumber: plan?.number ?? null,
        };
      }),
    );
    return this.ledger.changeLedger(context, (state) => {
      const again = state.imports.find((batch) => batch.id === requestId);
      if (again) return this.present(again);
      const out = rows.map((line) =>
        line.state === "rejected"
          ? this.row(line, "rejected", null, line.reason)
          : line.state === "duplicate"
            ? this.row(line, "duplicate", null, "alreadyImported")
            : created.has(line.fingerprint ?? "")
              ? this.row(
                  line,
                  "imported",
                  created.get(line.fingerprint!) ?? null,
                  null,
                )
              : this.row(line, "skipped", null, "userSkipped"),
      );
      const batch: ImportBatch = {
        id: requestId,
        version: 0,
        target: { type: "card", id: cardId },
        format: rest.format,
        fileName: rest.fileName,
        recordedAt: this.runtime.now(),
        options: { ...rest.options, cycle },
        counts: this.countRows(out),
        rows: out,
      };
      state.imports.push(batch);
      return this.present(batch);
    });
  }
  /** Corrected lines enter the same batch; lines already imported are never touched. */
  async reprocess(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = reprocessSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const readContext = await this.access.authorize(session, "ledger:read");
    const before = (
      await this.ledger.readLedger(readContext, undefined, ["imports"])
    ).imports.find((batch) => batch.id === id);
    if (!before) throw new ApplicationFailure("notFound");
    if (before.target.type !== "account")
      throw new ApplicationFailure("invalid");
    const { currency } = await this.checkTarget(session, {
      type: "account",
      id: before.target.id!,
    });
    return this.ledger.changeLedger(context, (state) => {
      const batch = state.imports.find((item) => item.id === id);
      if (!batch) throw new ApplicationFailure("notFound");
      const known = this.known(state);
      const recordedAt = this.runtime.now();
      for (const fix of parsed.data.corrections) {
        const row = batch.rows.find((item) => item.line === fix.line);
        if (!row) throw new ApplicationFailure("notFound");
        if (row.status !== "rejected") throw new ApplicationFailure("conflict");
        const amount = parseAmount(
          fix.amount,
          fix.amount.includes(",") ? "," : ".",
        );
        if (amount === null || new Money(amount).isZero()) {
          row.date = fix.date;
          row.description = fix.description;
          row.reason = "invalidAmount";
          continue;
        }
        // Identified by content, not by batch: the same fix in a repeated file must not duplicate.
        const fingerprint = `fix:${batch.target.id}:${fix.date}:${amount}:${normalized(fix.description)}`;
        if (known.has(fingerprint)) {
          Object.assign(row, {
            date: fix.date,
            amount,
            description: fix.description,
            status: "duplicate",
            reason: "alreadyImported",
            fingerprint,
          });
          continue;
        }
        known.add(fingerprint);
        if (state.entries.length >= entryCapacity)
          throw new ApplicationFailure("capacity");
        const entry = this.entryFrom(
          {
            date: fix.date,
            amount,
            description: fix.description,
            payee: row.payee,
          },
          batch.target.id!,
          currency,
          id,
          fingerprint,
          context.tenantId,
          state,
          recordedAt,
        );
        state.entries.push(entry);
        Object.assign(row, {
          date: fix.date,
          amount,
          description: fix.description,
          status: "imported",
          reason: null,
          recordId: entry.id,
          fingerprint,
        });
      }
      batch.counts = this.countRows(batch.rows);
      return this.present(batch);
    });
  }
  async list(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    const { imports } = await this.ledger.readLedger(context, undefined, [
      "imports",
    ]);
    return imports
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
      .map((batch) => this.present(batch));
  }
  async get(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const { imports } = await this.ledger.readLedger(context, undefined, [
      "imports",
    ]);
    const batch = imports.find((item) => item.id === id);
    if (!batch) throw new ApplicationFailure("notFound");
    return batch;
  }
  /** Investment operations from a broker note or custody file; `apply: false` is the preview. */
  async importOperations(session: string | undefined, input: unknown) {
    const parsed = operationsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const body = parsed.data;
    if (body.apply) {
      const read = await this.access.authorize(session, "ledger:read");
      const { imports } = await this.ledger.readLedger(read, undefined, [
        "imports",
      ]);
      const done = imports.find((batch) => batch.id === body.requestId);
      if (done)
        return {
          rows: [],
          counts: {
            new: done.counts.imported,
            duplicate: done.counts.duplicate,
            rejected: done.counts.rejected,
          },
          batchId: done.id,
        };
    }
    const result = await this.investments.importOperations(session, body);
    if (!body.apply) return result;
    // Recorded like any other file, so the list shows it and its causes stay readable.
    const context = await this.access.authorize(session, "ledger:write");
    await this.ledger.changeLedger(context, (state) => {
      if (state.imports.some((batch) => batch.id === body.requestId)) return;
      const rows: ImportRow[] = result.rows.map((row) => ({
        line: row.line,
        raw: [],
        date: row.date,
        amount: null,
        description: row.ticker,
        payee: "",
        fingerprint: row.externalId,
        status:
          row.status === "new"
            ? "imported"
            : row.status === "duplicate"
              ? "duplicate"
              : "rejected",
        reason: row.status === "duplicate" ? "alreadyImported" : row.reason,
        recordId: null,
      }));
      state.imports.push({
        id: body.requestId,
        version: 0,
        target: { type: "operations", id: body.accountId },
        format: "csv",
        fileName: body.fileName,
        recordedAt: this.runtime.now(),
        options: {},
        counts: this.countRows(rows),
        rows,
      });
    });
    return { ...result, batchId: body.requestId };
  }
  /** Rows the review queue reports while they remain uncorrected. */
  async incomplete(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    const { imports } = await this.ledger.readLedger(context, undefined, [
      "imports",
    ]);
    return imports
      .filter((batch) => batch.counts.rejected > 0)
      .map((batch) => ({
        id: batch.id,
        fileName: batch.fileName,
        rejected: batch.counts.rejected,
        recordedAt: batch.recordedAt,
      }));
  }
}
export { normalized };
