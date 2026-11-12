import { isDeepStrictEqual } from "node:util";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type {
  Ledger,
  LedgerRepository,
} from "@/modules/transactions/application/ledger";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  currentCycle,
  installmentCandidates,
  invoicesOf,
  limitEstimate,
  monthViews,
  obligationCharges,
  termsImpact,
  withNewTerms,
  type Card,
  type CardDetails,
  type CardPayment,
  type Charge,
  type Invoice,
  type MonthViews,
  type Obligation,
} from "../domain/card";
import {
  cardChangeSchema,
  cardDetailsSchema,
  chargeEditSchema,
  chargeRemoveSchema,
  createChargeSchema,
  installmentLinkSchema,
  obligationSchema,
  paymentSchema,
  termsPreviewSchema,
  viewQuerySchema,
} from "../contracts/validation";

export interface CardsState {
  cards: Card[];
  charges: Charge[];
  obligations: Obligation[];
}
export interface CardsRepository {
  read(context: AccessContext): Promise<CardsState>;
  /** Synchronous mutation of an isolated copy, published atomically; versions are managed by the adapter. */
  change<T>(
    context: AccessContext,
    change: (state: CardsState) => T,
  ): Promise<T>;
}
export interface CardsRuntime {
  id(): string;
  today(): string;
}
export type CardView = Card;

export interface CardsCollectionItem {
  card: Pick<
    Card,
    | "id"
    | "nickname"
    | "institutionId"
    | "last4"
    | "product"
    | "closingDay"
    | "dueDay"
    | "archived"
  > & { brand: Card["brand"] | null };
  open: Pick<Invoice, "closing" | "total"> | null;
  pending: Pick<Invoice, "outstanding">[];
  limit: NonNullable<ReturnType<typeof limitEstimate>> | null;
  nextDue: string | null;
}
export interface CardsCollection {
  overview: CardsCollectionItem[];
  views: MonthViews;
  obligationTotal: string | null;
}

function cardOverview(
  state: CardsState,
  payments: CardPayment[],
  today: string,
) {
  return state.cards.map((card) => {
    const invoices = invoicesOf(
      card,
      state.charges,
      payments,
      today,
      state.obligations,
    );
    const open = invoices.find((item) => item.status === "open") ?? null;
    const pending = invoices.filter((item) =>
      ["closed", "overdue", "partial"].includes(item.status),
    );
    return {
      card,
      open,
      pending,
      limit: limitEstimate(card, invoices),
      nextDue: pending.map((item) => item.due).sort()[0] ?? open?.due ?? null,
    };
  });
}

export class Cards {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: CardsRepository,
    private readonly ledgerRepository: LedgerRepository,
    private readonly ledger: Ledger,
    private readonly accounts: AccountRepository,
    private readonly runtime: CardsRuntime,
  ) {}
  private validate(input: unknown): CardDetails {
    const parsed = cardDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return parsed.data;
  }
  private async checkAccount(session: string | undefined, id: string | null) {
    if (!id) return;
    const context = await this.access.authorize(session, "accounts:read");
    if (!(await this.accounts.find(context, id)))
      throw new ApplicationFailure("notFound");
  }
  async list(session: string | undefined) {
    const context = await this.access.authorize(session, "cards:read");
    return (await this.repository.read(context)).cards;
  }
  async get(session: string | undefined, id: string) {
    const card = (await this.list(session)).find((item) => item.id === id);
    if (!card) throw new ApplicationFailure("notFound");
    return card;
  }
  async getCharges(session: string | undefined, cardId: string) {
    await this.get(session, cardId);
    const context = await this.access.authorize(session, "cards:read");
    return (await this.repository.read(context)).charges.filter(
      (c) => c.cardId === cardId,
    );
  }
  async create(
    session: string | undefined,
    input: unknown,
    connectionReference?: string,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    const details = this.validate(input);
    await this.checkAccount(session, details.payAccountId);
    return this.repository.change(context, (state) => {
      if (connectionReference) {
        const existing = state.cards.find(
          (card) => card.connectionReference === connectionReference,
        );
        if (existing) return existing;
      }
      if (state.cards.length >= 100) throw new ApplicationFailure("capacity");
      const card: Card = {
        ...details,
        ...(connectionReference ? { connectionReference } : {}),
        id: this.runtime.id(),
        version: 0,
        archived: false,
      };
      state.cards.push(card);
      return card;
    });
  }
  async update(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = cardChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    if (change.action === "edit")
      await this.checkAccount(session, change.details.payAccountId);
    return this.repository.change(context, (state) => {
      const card = state.cards.find((item) => item.id === id);
      if (!card) throw new ApplicationFailure("notFound");
      if (card.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "edit") {
        const { closingDay, dueDay } = change.details;
        if (closingDay !== card.closingDay || dueDay !== card.dueDay) {
          // Past invoices stay as confirmed; new days start at the chosen or the current cycle.
          const from =
            change.effectiveFromCycle ??
            currentCycle(card, this.runtime.today());
          Object.assign(card, withNewTerms(card, { closingDay, dueDay }, from));
        }
        Object.assign(card, change.details);
      } else card.archived = change.archived;
      return card;
    });
  }
  async addCharge(session: string | undefined, cardId: string, input: unknown) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = createChargeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { requestId, details } = parsed.data;
    return this.repository.change(context, (state) => {
      const card = state.cards.find((item) => item.id === cardId);
      if (!card) throw new ApplicationFailure("notFound");
      const previous = state.charges.find(
        (item) => item.cardId === cardId && item.requestId === requestId,
      );
      const candidate = { ...details, cardId, requestId };
      if (previous) {
        const { id, version, ...rest } = previous;
        void id;
        void version;
        // Storage does not preserve key order: compare structurally.
        if (!isDeepStrictEqual(rest, candidate))
          throw new ApplicationFailure("conflict");
        return previous;
      }
      if (card.archived) throw new ApplicationFailure("invalid");
      if (state.charges.length >= 2000)
        throw new ApplicationFailure("capacity");
      if (details.kind === "refund") {
        const origin = state.charges.find(
          (item) =>
            item.id === details.refundOf &&
            item.cardId === cardId &&
            item.kind === "purchase",
        );
        if (!origin) throw new ApplicationFailure("notFound");
        // Without a known total (isolated installment) the refundable amount is the installment.
        const refunded = state.charges
          .filter((item) => item.refundOf === origin.id)
          .reduce((sum, item) => sum.plus(item.amount), new Money(0));
        if (refunded.plus(details.amount).gt(origin.amount))
          throw new ApplicationFailure("invalid");
      }
      const charge: Charge = {
        ...candidate,
        id: this.runtime.id(),
        version: 0,
      };
      state.charges.push(charge);
      return charge;
    });
  }
  private async payments(
    session: string | undefined,
    cardId?: string,
  ): Promise<CardPayment[]> {
    const context = await this.access.authorize(session, "ledger:read");
    const { entries } = await this.ledgerRepository.readLedger(context);
    return entries
      .filter(
        (entry) =>
          entry.cardPayment &&
          entry.status === "posted" &&
          (!cardId || entry.cardPayment.cardId === cardId),
      )
      .map((entry) => ({
        entryId: entry.id,
        date: entry.date,
        amount: entry.amount,
        accountId: entry.accountId,
        cycle: entry.cardPayment!.cycle,
        cardId: entry.cardPayment!.cardId,
      }));
  }
  /** Invoices for one card, newest cycle first, with their separate payments. */
  async invoices(session: string | undefined, cardId: string) {
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    const card = state.cards.find((item) => item.id === cardId);
    if (!card) throw new ApplicationFailure("notFound");
    const payments = await this.payments(session, cardId);
    const today = this.runtime.today();
    const invoices = invoicesOf(
      card,
      state.charges,
      payments,
      today,
      state.obligations,
    );
    const charges = state.charges
      .filter((item) => item.cardId === cardId)
      .sort((a, b) => b.date.localeCompare(a.date));
    return {
      card,
      invoices,
      limit: limitEstimate(card, invoices),
      charges,
      obligations: state.obligations
        .filter((item) => item.cardId === cardId)
        .map((item) => ({ ...item, charges: obligationCharges(item) })),
      installmentCandidates: installmentCandidates(charges),
      today,
    };
  }
  /** Every card with all its invoices, from one consistent read. */
  async allInvoices(session: string | undefined) {
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    const payments = await this.payments(session);
    const today = this.runtime.today();
    return {
      today,
      cards: state.cards.map((card) => ({
        card,
        invoices: invoicesOf(
          card,
          state.charges,
          payments,
          today,
          state.obligations,
        ),
      })),
      charges: state.charges,
    };
  }
  async overview(session: string | undefined) {
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    const payments = await this.payments(session);
    const today = this.runtime.today();
    return cardOverview(state, payments, today);
  }
  /** One authorized snapshot for the Cards collection; return only fields used by that page. */
  async collection(
    session: string | undefined,
    input: unknown = {},
  ): Promise<CardsCollection> {
    const parsed = viewQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    const payments = await this.payments(session);
    const today = this.runtime.today();
    const month = parsed.data.month ?? today.slice(0, 7);
    const overview = cardOverview(state, payments, today).map(
      ({ card, open, pending, limit, nextDue }) => ({
        card: {
          id: card.id,
          nickname: card.nickname,
          institutionId: card.institutionId,
          last4: card.last4,
          product: card.product,
          closingDay: card.closingDay,
          dueDay: card.dueDay,
          brand: card.brand ?? null,
          archived: card.archived,
        },
        open: open ? { closing: open.closing, total: open.total } : null,
        pending: pending.map((invoice) => ({
          outstanding: invoice.outstanding,
        })),
        limit,
        nextDue,
      }),
    );
    const views = monthViews(
      state.charges,
      payments,
      month,
      undefined,
      state.obligations,
    );
    const obligationItems = state.cards.flatMap((card) =>
      invoicesOf(card, state.charges, payments, today, state.obligations)
        .filter((invoice) => invoice.cycle === month)
        .flatMap((invoice) => invoice.items)
        .filter((item) =>
          ["financed-credit", "invoice-installment", "revolving"].includes(
            item.kind,
          ),
        ),
    );
    const obligationTotal = obligationItems.length
      ? obligationItems
          .reduce((sum, item) => sum.plus(item.amount), new Money(0))
          .toFixed(2)
      : null;
    return { overview, views, obligationTotal };
  }
  async views(session: string | undefined, input: unknown = {}) {
    const parsed = viewQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    const month = parsed.data.month ?? this.runtime.today().slice(0, 7);
    if (
      parsed.data.cardId &&
      !state.cards.some((item) => item.id === parsed.data.cardId)
    )
      throw new ApplicationFailure("notFound");
    const ids = parsed.data.cardId ? new Set([parsed.data.cardId]) : undefined;
    const payments = (await this.payments(session)).filter(
      (item) => !ids || ids.has(item.cardId),
    );
    return monthViews(state.charges, payments, month, ids, state.obligations);
  }
  /** Records the outflow in the ledger as a card payment: cash, never consumption. */
  async pay(session: string | undefined, cardId: string, input: unknown) {
    const parsed = paymentSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const body = parsed.data;
    const { card, invoices } = await this.invoices(session, cardId);
    const invoice: Invoice | undefined = invoices.find(
      (item) => item.cycle === body.cycle,
    );
    if (!invoice) throw new ApplicationFailure("notFound");
    if (invoice.status === "future") throw new ApplicationFailure("invalid");
    return this.ledger.createCardPayment(
      session,
      {
        requestId: body.requestId,
        details: {
          kind: "expense",
          amount: body.amount,
          currency: "BRL",
          accountId: body.accountId,
          destinationAccountId: null,
          date: body.date,
          destinationDate: null,
          description:
            body.description ?? `Fatura ${card.nickname} ${body.cycle}`,
          payee: card.nickname,
          notes: "",
          categoryId: null,
          tagIds: [],
          status: "posted",
        },
      },
      { cardId, cycle: body.cycle, invoiceTotal: invoice.total },
    );
  }

  // ---- corrections ----
  /** Refunds tied to a purchase limit how far it can be corrected; nothing is rewritten silently. */
  async updateCharge(
    session: string | undefined,
    cardId: string,
    chargeId: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = chargeEditSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { version, details } = parsed.data;
    return this.repository.change(context, (state) => {
      const charge = state.charges.find(
        (item) => item.id === chargeId && item.cardId === cardId,
      );
      if (!charge) throw new ApplicationFailure("notFound");
      if (charge.version !== version) throw new ApplicationFailure("conflict");
      if ((charge.kind === "refund") !== (details.kind === "refund"))
        throw new ApplicationFailure("invalid");
      const refunds = state.charges.filter(
        (item) => item.refundOf === charge.id,
      );
      const refunded = refunds.reduce(
        (sum, item) => sum.plus(item.amount),
        new Money(0),
      );
      if (refunded.gt(details.amount)) throw new ApplicationFailure("invalid");
      if (details.kind === "refund") {
        const origin = state.charges.find(
          (item) =>
            item.id === details.refundOf &&
            item.cardId === cardId &&
            item.kind === "purchase",
        );
        if (!origin) throw new ApplicationFailure("notFound");
        const others = state.charges
          .filter(
            (item) => item.refundOf === origin.id && item.id !== charge.id,
          )
          .reduce((sum, item) => sum.plus(item.amount), new Money(0));
        if (others.plus(details.amount).gt(origin.amount))
          throw new ApplicationFailure("invalid");
      }
      Object.assign(charge, details);
      return charge;
    });
  }
  /** Removing a purchase with refunds would orphan the credit: the refunds go first. */
  async removeCharge(
    session: string | undefined,
    cardId: string,
    chargeId: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = chargeRemoveSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      const charge = state.charges.find(
        (item) => item.id === chargeId && item.cardId === cardId,
      );
      if (!charge) throw new ApplicationFailure("notFound");
      if (charge.version !== parsed.data.version)
        throw new ApplicationFailure("conflict");
      if (state.charges.some((item) => item.refundOf === charge.id))
        throw new ApplicationFailure("conflict");
      state.charges = state.charges.filter((item) => item.id !== chargeId);
      return { id: chargeId };
    });
  }

  // ---- closing and due day revision ----
  async termsPreview(session: string | undefined, id: string, input: unknown) {
    const parsed = termsPreviewSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { card, invoices } = await this.invoices(session, id);
    return {
      fromCycle: parsed.data.fromCycle,
      invoices: termsImpact(
        card,
        parsed.data,
        parsed.data.fromCycle,
        invoices.map((invoice) => invoice.cycle),
      ),
    };
  }

  // ---- invoice financing and revolving credit ----
  async addObligation(
    session: string | undefined,
    cardId: string,
    input: unknown,
  ) {
    const parsed = obligationSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { requestId, ...details } = parsed.data;
    const { invoices } = await this.invoices(session, cardId);
    const invoice = invoices.find((item) => item.cycle === details.cycle);
    if (!invoice) throw new ApplicationFailure("notFound");
    if (invoice.status === "future" || invoice.status === "open")
      throw new ApplicationFailure("invalid");
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) => {
      const done = state.obligations.find((item) => item.id === requestId);
      if (done) return done;
      // Only what the invoice still owes can be financed.
      if (new Money(details.financedAmount).gt(invoice.outstanding))
        throw new ApplicationFailure("invalid");
      if (state.obligations.length >= 200)
        throw new ApplicationFailure("capacity");
      const obligation: Obligation = {
        ...details,
        id: requestId,
        version: 0,
        cardId,
      };
      state.obligations.push(obligation);
      return obligation;
    });
  }
  async removeObligation(
    session: string | undefined,
    cardId: string,
    id: string,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) => {
      if (
        !state.obligations.some(
          (item) => item.id === id && item.cardId === cardId,
        )
      )
        throw new ApplicationFailure("notFound");
      state.obligations = state.obligations.filter((item) => item.id !== id);
      return { id };
    });
  }

  // ---- isolated installments ----
  /** Links are inferred and identified as such; undoing one restores isolated records. */
  async linkInstallments(
    session: string | undefined,
    cardId: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = installmentLinkSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      const selected = parsed.data.chargeIds.map((id) =>
        state.charges.find((item) => item.id === id && item.cardId === cardId),
      );
      if (selected.some((item) => !item))
        throw new ApplicationFailure("notFound");
      const charges = selected as Charge[];
      const numbers = charges.map((item) => item.installmentNumber);
      if (
        numbers.some((n) => n === null) ||
        new Set(numbers).size !== numbers.length ||
        new Set(charges.map((item) => item.installments)).size !== 1 ||
        charges.some((item) => item.planGroupId)
      )
        throw new ApplicationFailure("invalid");
      const groupId = this.runtime.id();
      for (const item of charges) item.planGroupId = groupId;
      return { groupId, chargeIds: charges.map((item) => item.id) };
    });
  }
  async unlinkInstallments(
    session: string | undefined,
    cardId: string,
    groupId: string,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) => {
      const members = state.charges.filter(
        (item) => item.planGroupId === groupId && item.cardId === cardId,
      );
      if (!members.length) throw new ApplicationFailure("notFound");
      for (const item of members) item.planGroupId = null;
      return { groupId };
    });
  }

  async inspectConnected(
    session: string | undefined,
    candidates: readonly {
      externalId: string;
      amount: string | null;
      date: string;
      description: string;
      cycle: string | null;
    }[],
  ) {
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    return Object.fromEntries(
      candidates.map((candidate) => {
        const existing = state.charges.find(
          (c) => c.externalId === candidate.externalId,
        );
        const stateName = existing
          ? existing.amount === candidate.amount &&
            existing.date === candidate.date &&
            existing.firstCycle === candidate.cycle
            ? "duplicates"
            : "manual-conflict"
          : state.charges.some(
                (c) =>
                  c.date === candidate.date &&
                  c.amount === candidate.amount &&
                  c.description === candidate.description,
              )
            ? "review"
            : "create";
        return [
          candidate.externalId,
          stateName as "duplicates" | "review" | "manual-conflict" | "create",
        ];
      }),
    );
  }
  /** A connected statement line has a stable identity, including a retained local deletion. */
  async importConnectedCharge(
    session: string | undefined,
    cardId: string,
    line: {
      externalId: string;
      date: string;
      description: string;
      amount: string;
      credit: boolean;
      cycle: string;
      installments: number;
      installmentNumber: number | null;
    },
  ): Promise<"created" | "updated" | "duplicates" | "review"> {
    const parsed = createChargeSchema.safeParse({
      requestId: this.runtime.id(),
      details: {
        kind: "purchase",
        date: line.date,
        description: line.description,
        merchant: "",
        amount: line.amount,
        installments: line.installments,
        installmentNumber: line.installmentNumber,
        firstCycle: line.cycle,
        categoryId: null,
        refundOf: null,
      },
    });
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) => {
      const card = state.cards.find((c) => c.id === cardId && !c.archived);
      if (!card) throw new ApplicationFailure("notFound");
      const existing = state.charges.find(
        (c) => c.externalId === line.externalId,
      );
      const marker = card.connectionImports?.find(
        (m) => m.externalId === line.externalId,
      );
      if (marker && !existing) return "review";
      if (existing) {
        if (existing.cardId !== cardId) return "review";
        return existing.amount === parsed.data.details.amount &&
          existing.date === line.date &&
          existing.firstCycle === line.cycle
          ? "duplicates"
          : "review";
      }
      if (
        state.charges.some(
          (c) =>
            c.cardId === cardId &&
            c.date === line.date &&
            c.amount === parsed.data.details.amount &&
            c.description === line.description,
        )
      )
        return "review";
      if (state.charges.length >= 20000)
        throw new ApplicationFailure("capacity");
      const charge: Charge = {
        ...parsed.data.details,
        kind: line.credit ? "refund" : "purchase",
        cardId,
        id: this.runtime.id(),
        version: 0,
        requestId: null,
        externalId: line.externalId,
        planGroupId: null,
      };
      state.charges.push(charge);
      (card.connectionImports ??= []).push({
        externalId: line.externalId,
        chargeId: charge.id,
      });
      return "created";
    });
  }
  // ---- statement import ----
  /** Idempotent by line fingerprint; returns fingerprint → charge for every accepted line. */
  async importCharges(
    session: string | undefined,
    cardId: string,
    lines: readonly {
      externalId: string;
      date: string;
      description: string;
      merchant: string;
      amount: string;
      credit: boolean;
      cycle: string;
      installments: number;
      installmentNumber: number | null;
    }[],
  ) {
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) => {
      if (!state.cards.some((item) => item.id === cardId))
        throw new ApplicationFailure("notFound");
      const known = new Map(
        state.charges
          .filter((item) => item.externalId)
          .map((item) => [item.externalId!, item.id]),
      );
      const created = new Map<string, string>();
      for (const line of lines) {
        const previous = known.get(line.externalId);
        if (previous) {
          created.set(line.externalId, previous);
          continue;
        }
        if (state.charges.length >= 20000)
          throw new ApplicationFailure("capacity");
        const charge: Charge = {
          id: this.runtime.id(),
          version: 0,
          cardId,
          // A credit in the statement has no known purchase yet; it can be associated later.
          kind: line.credit ? "refund" : "purchase",
          date: line.date,
          description: line.description,
          merchant: line.merchant,
          amount: line.amount,
          installments: line.credit ? 1 : line.installments,
          installmentNumber: line.credit ? null : line.installmentNumber,
          firstCycle: line.cycle,
          categoryId: null,
          refundOf: null,
          requestId: null,
          externalId: line.externalId,
          planGroupId: null,
        };
        state.charges.push(charge);
        created.set(line.externalId, charge.id);
      }
      return created;
    });
  }
}
