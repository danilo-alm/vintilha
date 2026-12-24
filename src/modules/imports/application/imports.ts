import { recordImportNeeds } from "@/modules/transactions/commands/needs";
import { z } from "zod";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { BalanceRepository } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import type { Investments } from "@/modules/investments/application/investments";
import { type LedgerRepository } from "@/modules/transactions/application/ledger";
import { Money, normalized } from "@/modules/transactions/domain/ledger";
import {
  importBatches,
  importPreview,
  incompleteImports,
  rememberedLayouts,
} from "../read-models/imports";
import {
  classifyLines,
  commitStatement,
  maxLines,
  presentBatch,
  recordCardImport,
  recordOperationsImport,
  reprocessBatch,
} from "../commands/imports";
import {
  commitSchema,
  operationsSchema,
  reprocessSchema,
  source,
  target,
} from "../contracts/validation";
import { savedCsvOptions } from "../domain/csv-layout";
import {
  installmentOf,
  linesFromCsv,
  parseOfx,
  type ParsedLine,
} from "../domain/parsers";

export interface ImportRuntime {
  id(): string;
  now(): string;
}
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
  /** Clock and new ids for the shared commands. */
  private context() {
    return { now: this.runtime.now(), newId: () => this.runtime.id() };
  }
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
    const rows = classifyLines(
      statement.lines,
      parsed.data.target.id,
      state,
      accountId,
      await this.referenceDate(session, accountId),
    );
    return importPreview(rows, statement, state, accountId, currency);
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
    return this.ledger.changeLedger(context, (state) =>
      commitStatement(
        state,
        {
          requestId,
          source: rest,
          lines: statement.lines,
          accountId: accountId!,
          currency,
          referenceDate,
          decide,
          tenantId: context.tenantId,
        },
        this.context(),
      ),
    );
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
    if (done) return presentBatch(done);
    const rows = classifyLines(lines, cardId, previous, null, null);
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
    return this.ledger.changeLedger(
      context,
      (state) =>
        recordCardImport(
          state,
          { requestId, cardId, cycle, source: rest, rows, created },
          this.context(),
        ),
      { needs: recordImportNeeds({ requestId }) },
    );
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
    return this.ledger.changeLedger(context, (state) =>
      reprocessBatch(
        state,
        {
          id,
          corrections: parsed.data.corrections,
          currency,
          tenantId: context.tenantId,
        },
        this.context(),
      ),
    );
  }
  async list(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    const { imports } = await this.ledger.readLedger(context, undefined, [
      "imports",
    ]);
    return importBatches(imports);
  }
  /** The column choices of earlier files, for the import screen to start from. */
  async layouts(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    const { imports } = await this.ledger.readLedger(context, undefined, [
      "imports",
    ]);
    return rememberedLayouts(imports);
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
    const {
      delimiter,
      hasHeader,
      skipRows,
      dateFormat,
      decimalSeparator,
      mapping,
    } = body;
    // Recorded like any other file, so the list shows it and its causes stay readable.
    const context = await this.access.authorize(session, "ledger:write");
    await this.ledger.changeLedger(
      context,
      (state) =>
        recordOperationsImport(
          state,
          {
            requestId: body.requestId,
            accountId: body.accountId,
            fileName: body.fileName,
            options: savedCsvOptions(body.content, {
              delimiter,
              hasHeader,
              skipRows,
              dateFormat,
              decimalSeparator,
              mapping,
            }),
            rows: result.rows,
          },
          this.context(),
        ),
      { needs: recordImportNeeds(body) },
    );
    return { ...result, batchId: body.requestId };
  }
  /** Rows the review queue reports while they remain uncorrected. */
  async incomplete(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    const { imports } = await this.ledger.readLedger(context, undefined, [
      "imports",
    ]);
    return incompleteImports(imports);
  }
}
export { normalized };
