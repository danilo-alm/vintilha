import type { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import type {
  ChangesWithLedger,
  LedgerRepository,
} from "@/modules/transactions/application/ledger";
import { insertEntryNeeds } from "@/modules/transactions/commands/needs";
import { linesFromCsvRows } from "../domain/operations-import";
import type { InvestmentsState } from "../domain/state";
import {
  assetView,
  eventsView,
  investmentsHomePage,
  monthEnds,
  netWorthDates,
  netWorthScreen,
  netWorthSeriesView,
  netWorthView,
  operationsView,
  paysOperations,
  portfolioSeries,
  portfolioView,
} from "../read-models/investments";
import { addPaidOperation } from "../commands/paid-operation";
import {
  addEvent,
  addIncome,
  addOperation,
  addQuote,
  changeAsset,
  changeIncome,
  changeNetWorthItem,
  changeOperation,
  createAsset,
  createNetWorthItem,
  declarePosition,
  importConnectedOperation,
  importConnectedPosition,
  importConnectedQuote,
  importOperations,
  removeEvent,
  removeOperation,
  reviseDeclaration,
  reviseQuote,
} from "../commands/investments";
import {
  assetChangeSchema,
  assetDetailsSchema,
  dateQuerySchema,
  declarationChangeSchema,
  declarationDetailsSchema,
  eventDetailsSchema,
  operationChangeSchema,
  operationCreateSchema,
  operationDetailsSchema,
  incomeActionSchema,
  incomeDetailsSchema,
  netWorthChangeSchema,
  netWorthDetailsSchema,
  manualQuoteDetailsSchema,
  quoteChangeSchema,
  quoteDetailsSchema,
} from "../contracts/validation";

export type { OperationQuoteOutcome } from "../commands/investments";
export type { InvestmentsState } from "../domain/state";

export interface InvestmentsRepository extends ChangesWithLedger<InvestmentsState> {
  read(context: AccessContext): Promise<InvestmentsState>;
  change<T>(
    context: AccessContext,
    change: (state: InvestmentsState) => T,
  ): Promise<T>;
}
export interface InvestmentsRuntime {
  id(): string;
  today(): string;
  now(): string;
}
export class Investments {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: InvestmentsRepository,
    private readonly accounts: AccountRepository,
    private readonly ledgerRepository: LedgerRepository,
    private readonly balances: Balances,
    private readonly cards: Cards,
    private readonly runtime: InvestmentsRuntime,
  ) {}
  /** Clock and new ids for the shared commands. */
  private context() {
    return { now: this.runtime.now(), newId: () => this.runtime.id() };
  }
  private async state(session: string | undefined) {
    const context = await this.access.authorize(session, "investments:read");
    return this.repository.read(context);
  }
  private async investmentAccount(
    session: string | undefined,
    id: string | null,
    required = true,
  ) {
    if (!id) {
      if (required) throw new ApplicationFailure("invalid");
      return;
    }
    const context = await this.access.authorize(session, "accounts:read");
    const account = await this.accounts.find(context, id);
    if (!account) throw new ApplicationFailure("notFound");
    // Positions live in brokerage/investment accounts, never in a plain checking account.
    if (required && account.type !== "investment")
      throw new ApplicationFailure("invalid");
  }

  // ---- assets ----
  async assets(session: string | undefined) {
    return (await this.state(session)).assets;
  }
  async createAsset(
    session: string | undefined,
    input: unknown,
    connectionReference?: string,
  ) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = assetDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      createAsset(
        state,
        { details: parsed.data, connectionReference },
        this.context(),
      ),
    );
  }
  async changeAsset(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = assetChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    return this.repository.change(context, (state) =>
      changeAsset(state, { id, change }),
    );
  }

  // ---- position declarations ----
  async declare(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = declarationDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const details = parsed.data;
    await this.investmentAccount(session, details.accountId);
    return this.repository.change(context, (state) =>
      declarePosition(state, details, this.context()),
    );
  }
  /** Provider position is a dated declaration, never a fabricated buy or zero balance. */
  async importConnectedPosition(
    session: string | undefined,
    input: unknown,
    externalId: string,
  ): Promise<"created" | "updated" | "duplicates" | "review"> {
    const parsed = declarationDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const details = parsed.data;
    await this.investmentAccount(session, details.accountId);
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) =>
      importConnectedPosition(state, { details, externalId }, this.context()),
    );
  }
  async importConnectedQuote(session: string | undefined, input: unknown) {
    const parsed = quoteDetailsSchema
      .pick({ assetId: true, date: true, price: true })
      .safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) =>
      importConnectedQuote(state, parsed.data, this.context()),
    );
  }
  async reviseDeclaration(
    session: string | undefined,
    id: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = declarationChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { version, details } = parsed.data;
    await this.investmentAccount(session, details.accountId);
    return this.repository.change(context, (state) =>
      reviseDeclaration(state, { id, version, details }, this.context()),
    );
  }

  // ---- quotes ----
  async addQuote(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = manualQuoteDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      addQuote(state, parsed.data, this.context()),
    );
  }
  async reviseQuote(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = quoteChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      reviseQuote(state, { id, ...parsed.data }),
    );
  }

  // ---- income events ----
  async addIncome(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = incomeDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.investmentAccount(session, parsed.data.accountId, false);
    return this.repository.change(context, (state) =>
      addIncome(state, parsed.data, this.context()),
    );
  }
  async changeIncome(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = incomeActionSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    if (change.action === "edit")
      await this.investmentAccount(session, change.details.accountId, false);
    let entry: { kind: string; status: string } | undefined;
    if (change.action === "link") {
      const ledgerContext = await this.access.authorize(session, "ledger:read");
      const { entries } = await this.ledgerRepository.readLedger(ledgerContext);
      entry = entries.find((e) => e.id === change.entryId);
      if (!entry) throw new ApplicationFailure("notFound");
    }
    return this.repository.change(context, (state) =>
      changeIncome(state, { id, change, entry }),
    );
  }

  // ---- net worth items ----
  async createItem(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = netWorthDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      createNetWorthItem(state, parsed.data, this.context()),
    );
  }
  async changeItem(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = netWorthChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    return this.repository.change(context, (state) =>
      changeNetWorthItem(state, { id, change }, this.context()),
    );
  }

  // ---- views ----
  /** The portfolio screen receives only the records and totals it renders. */
  async home(session: string | undefined) {
    return investmentsHomePage(await this.state(session), this.runtime.today());
  }

  /** The net worth screen omits archived items and valuation histories from its response. */
  async netWorthPage(session: string | undefined) {
    const today = this.runtime.today();
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    return netWorthScreen({
      state: await this.state(session),
      accounts: await this.accounts.list(accountContext),
      summaries: await this.balances.summaries(session),
      cards: (await this.cards.allInvoices(session)).cards,
      balancesByDate: await this.balances.balancesOn(
        session,
        netWorthDates(today),
      ),
      today,
    });
  }

  async portfolio(session: string | undefined, input: unknown = {}) {
    const parsed = dateQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const date = parsed.data.date ?? this.runtime.today();
    const state = await this.state(session);
    return portfolioView(state, date);
  }
  /** Value of the portfolio at each month end, from declared and operated positions. */
  async series(session: string | undefined, months = 12) {
    const state = await this.state(session);
    const today = this.runtime.today();
    return portfolioSeries(state, today, months);
  }
  /** Net worth at each month end. A figure unknown on that date stays out and is flagged. */
  async netWorthSeries(session: string | undefined, months = 12) {
    const state = await this.state(session);
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = (await this.accounts.list(accountContext)).filter(
      (a) => !a.archived,
    );
    const { cards } = await this.cards.allInvoices(session);
    const today = this.runtime.today();
    const dates = monthEnds(today, months);
    const balancesByDate = await this.balances.balancesOn(session, dates);
    return netWorthSeriesView({
      state,
      accounts,
      cards,
      dates,
      balancesByDate,
    });
  }
  async asset(session: string | undefined, id: string) {
    const state = await this.state(session);
    return assetView(state, id);
  }
  async netWorth(session: string | undefined) {
    const date = this.runtime.today();
    const state = await this.state(session);
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = (await this.accounts.list(accountContext)).filter(
      (a) => !a.archived,
    );
    const summaries = await this.balances.summaries(session);
    const { cards } = await this.cards.allInvoices(session);
    return netWorthView({ state, accounts, summaries, cards, date });
  }

  // ---- operations ----
  async operations(session: string | undefined, assetId?: string) {
    return operationsView(await this.state(session), assetId);
  }
  /** Validated provider operation; unknown fees/quantities are kept in review by the caller. */
  async importConnectedOperation(
    session: string | undefined,
    input: unknown,
    externalId: string,
  ): Promise<"created" | "duplicates" | "review"> {
    const parsed = operationDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.investmentAccount(session, parsed.data.accountId);
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) =>
      importConnectedOperation(
        state,
        { details: parsed.data, externalId },
        this.context(),
      ),
    );
  }
  async addOperation(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = operationCreateSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { cashAccountId, cashDescription, ...details } = parsed.data;
    await this.investmentAccount(session, details.accountId);
    const { operation, quote } = cashAccountId
      ? await this.addPaidOperation(session, context, details, {
          cashAccountId,
          cashDescription,
        })
      : await this.repository.change(context, (state) =>
          addOperation(state, details, this.context()),
        );
    // Copied only after saving: the store sets the saved version on the record itself.
    return { ...operation, quote };
  }
  /** The trade and the transfer that paid for it are written together or not at all. */
  private async addPaidOperation(
    session: string | undefined,
    context: AccessContext,
    details: z.infer<typeof operationDetailsSchema>,
    money: { cashAccountId: string; cashDescription?: string },
  ) {
    const accounts = await this.accounts.list(
      await this.access.authorize(session, "accounts:read"),
    );
    const cash = accounts.find((account) => account.id === money.cashAccountId);
    if (!cash) throw new ApplicationFailure("notFound");
    if (!paysOperations(cash)) throw new ApplicationFailure("invalid");
    const ledgerContext = await this.access.authorize(session, "ledger:write");
    const id = this.runtime.id();
    return this.repository.changeWithLedger(
      context,
      ledgerContext,
      (state, ledger) =>
        addPaidOperation(
          state,
          ledger,
          { id, details, ...money, accounts, tenantId: context.tenantId },
          this.context(),
        ),
      insertEntryNeeds({ requestId: id, payment: null }),
    );
  }
  async changeOperation(
    session: string | undefined,
    id: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = operationChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.investmentAccount(session, parsed.data.details.accountId);
    const changed = await this.repository.change(context, (state) =>
      changeOperation(state, { id, ...parsed.data }, this.context()),
    );
    return { ...changed.operation, quote: changed.quote };
  }
  async removeOperation(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) =>
      removeOperation(state, { id }),
    );
  }
  /** Broker note or custody file; lines are matched to assets by ticker, never by inference. */
  async importOperations(
    session: string | undefined,
    input: {
      requestId: string;
      content: string;
      accountId: string;
      apply: boolean;
      delimiter?: "," | ";" | "\t" | "|";
      hasHeader: boolean;
      skipRows?: number;
      dateFormat: "yyyy-mm-dd" | "dd/mm/yyyy" | "mm/dd/yyyy" | "dd-mm-yyyy";
      decimalSeparator: "," | ".";
      mapping: {
        date: number;
        ticker: number;
        type: number;
        quantity: number;
        price: number;
        costs?: number | null;
      };
    },
  ) {
    await this.investmentAccount(session, input.accountId);
    const context = await this.access.authorize(
      session,
      input.apply ? "investments:write" : "investments:read",
    );
    const read = await this.state(session);
    const rows = linesFromCsvRows(input, read.assets, read.operations);
    if (!input.apply)
      return {
        rows,
        counts: {
          new: rows.filter((r) => r.status === "new").length,
          duplicate: rows.filter((r) => r.status === "duplicate").length,
          rejected: rows.filter((r) => r.status === "rejected").length,
        },
      };
    return this.repository.change(context, (state) => ({
      rows,
      counts: {
        new: importOperations(
          state,
          { accountId: input.accountId, rows },
          this.context(),
        ),
        duplicate: rows.filter((r) => r.status === "duplicate").length,
        rejected: rows.filter((r) => r.status === "rejected").length,
      },
    }));
  }

  // ---- corporate events ----
  async events(session: string | undefined, assetId?: string) {
    return eventsView(await this.state(session), assetId);
  }
  async addEvent(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = eventDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      addEvent(state, parsed.data, this.context()),
    );
  }
  async removeEvent(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) =>
      removeEvent(state, { id }),
    );
  }
}
