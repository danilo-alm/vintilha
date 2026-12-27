import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type {
  ChangesWithLedger,
  LedgerRepository,
} from "@/modules/transactions/application/ledger";
import {
  monthPurchases,
  periodPurchases,
  termsImpact,
  type Card,
  type CardPayment,
  type CardsState,
} from "../domain/card";
import {
  allCardInvoices,
  cardInvoices,
  cardMonthViews,
  cardOverview,
  cardPayments,
  cardsCollection,
  type CardsCollection,
} from "../read-models/cards";
import {
  addCharge,
  addObligation,
  changeCard,
  createCard,
  createCardWithInvoice,
  importConnectedStatement,
  linkInstallments,
  removeCharge,
  removeObligation,
  unlinkInstallments,
  updateCharge,
} from "../commands/cards";
import { payInvoice } from "../commands/pay-invoice";
import { insertEntryNeeds } from "@/modules/transactions/commands/needs";
import {
  cardChangeSchema,
  cardCreateSchema,
  chargeEditSchema,
  chargeRemoveSchema,
  createChargeSchema,
  installmentLinkSchema,
  obligationSchema,
  paymentSchema,
  termsPreviewSchema,
  viewQuerySchema,
} from "../contracts/validation";

export type { CardsState } from "../domain/card";
export interface CardsRepository extends ChangesWithLedger<CardsState> {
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
  now(): string;
}
export type CardView = Card;

export type {
  CardsCollection,
  CardsCollectionItem,
} from "../read-models/cards";

export class Cards {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: CardsRepository,
    private readonly ledgerRepository: LedgerRepository,
    private readonly accounts: AccountRepository,
    private readonly runtime: CardsRuntime,
  ) {}
  /** Business day, clock and new ids for the shared commands. */
  private context() {
    return {
      today: this.runtime.today(),
      now: this.runtime.now(),
      newId: () => this.runtime.id(),
    };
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
    const parsed = cardCreateSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { openInvoice, ...details } = parsed.data;
    await this.checkAccount(session, details.payAccountId);
    return this.repository.change(context, (state) =>
      openInvoice
        ? createCardWithInvoice(
            state,
            { ...details, openInvoice },
            this.context(),
          )
        : createCard(state, { details, connectionReference }, this.context()),
    );
  }
  async update(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = cardChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    if (change.action === "edit")
      await this.checkAccount(session, change.details.payAccountId);
    return this.repository.change(context, (state) =>
      changeCard(state, { id, change }, this.context()),
    );
  }
  async addCharge(session: string | undefined, cardId: string, input: unknown) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = createChargeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      addCharge(state, { cardId, ...parsed.data }, this.context()),
    );
  }
  private async payments(
    session: string | undefined,
    cardId?: string,
  ): Promise<CardPayment[]> {
    const context = await this.access.authorize(session, "ledger:read");
    const { entries } = await this.ledgerRepository.readLedger(context);
    return cardPayments(entries, cardId);
  }
  /** Invoices for one card, newest cycle first, with their separate payments. */
  async invoices(session: string | undefined, cardId: string) {
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    if (!state.cards.some((item) => item.id === cardId))
      throw new ApplicationFailure("notFound");
    const payments = await this.payments(session, cardId);
    return cardInvoices(state, payments, cardId, this.runtime.today());
  }
  /** Every card with all its invoices, from one consistent read. */
  async allInvoices(session: string | undefined) {
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    const payments = await this.payments(session);
    return allCardInvoices(state, payments, this.runtime.today());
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
    return cardsCollection(state, payments, month, today);
  }
  /** What was bought on every card in a month, whole and by category. */
  async purchases(session: string | undefined, month: string) {
    const context = await this.access.authorize(session, "cards:read");
    const { charges } = await this.repository.read(context);
    return monthPurchases(charges, month);
  }
  /** The same purchases for any period. */
  async purchasesBetween(
    session: string | undefined,
    period: { from: string; to: string },
  ) {
    const context = await this.access.authorize(session, "cards:read");
    const { charges } = await this.repository.read(context);
    return periodPurchases(charges, period);
  }
  async views(session: string | undefined, input: unknown = {}) {
    const parsed = viewQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const context = await this.access.authorize(session, "cards:read");
    const state = await this.repository.read(context);
    const payments = await this.payments(session);
    return cardMonthViews(state, payments, parsed.data, this.runtime.today());
  }
  /** Records the outflow in the ledger as a card payment: cash, never consumption. */
  async pay(session: string | undefined, cardId: string, input: unknown) {
    const parsed = paymentSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const body = parsed.data;
    const cards = await this.repository.read(
      await this.access.authorize(session, "cards:read"),
    );
    const accounts = await this.accounts.list(
      await this.access.authorize(session, "accounts:read"),
    );
    const context = await this.access.authorize(session, "ledger:write");
    return this.ledgerRepository.changeLedger(
      context,
      (ledger) =>
        payInvoice(
          ledger,
          { cards, accounts, cardId, body, tenantId: context.tenantId },
          this.context(),
        ),
      {
        needs: insertEntryNeeds({
          requestId: body.requestId,
          payment: { cardId, cycle: body.cycle },
        }),
      },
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
    return this.repository.change(context, (state) =>
      updateCharge(state, { cardId, chargeId, ...parsed.data }),
    );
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
    return this.repository.change(context, (state) =>
      removeCharge(state, { cardId, chargeId, version: parsed.data.version }),
    );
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
    const { invoices } = await this.invoices(session, cardId);
    const invoice = invoices.find((item) => item.cycle === parsed.data.cycle);
    if (!invoice) throw new ApplicationFailure("notFound");
    if (invoice.status === "future" || invoice.status === "open")
      throw new ApplicationFailure("invalid");
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) =>
      addObligation(state, {
        ...parsed.data,
        cardId,
        outstanding: invoice.outstanding,
      }),
    );
  }
  async removeObligation(
    session: string | undefined,
    cardId: string,
    id: string,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) =>
      removeObligation(state, { cardId, id }),
    );
  }

  // ---- isolated installments ----
  async linkInstallments(
    session: string | undefined,
    cardId: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    const parsed = installmentLinkSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      linkInstallments(
        state,
        { cardId, chargeIds: parsed.data.chargeIds },
        this.context(),
      ),
    );
  }
  async unlinkInstallments(
    session: string | undefined,
    cardId: string,
    groupId: string,
  ) {
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) =>
      unlinkInstallments(state, { cardId, groupId }),
    );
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
    const listed = new Set(candidates.map((c) => c.externalId));
    return Object.fromEntries(
      candidates.map((candidate) => {
        const existing = state.charges.find(
          (c) => c.externalId === candidate.externalId,
        );
        const stateName = existing
          ? existing.amount === candidate.amount &&
            existing.date === candidate.date &&
            (!candidate.cycle || existing.firstCycle === candidate.cycle)
            ? "duplicates"
            : "manual-conflict"
          : state.charges.some(
                (c) =>
                  !listed.has(c.externalId ?? "") &&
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
  async importConnectedStatement(
    session: string | undefined,
    cardId: string,
    input: {
      lines: readonly {
        externalId: string;
        date: string;
        description: string;
        amount: string;
        credit: boolean;
        settlement?: boolean;
        provisional?: boolean;
        cycle: string;
        categoryId?: string | null;
        bankCategory?: string | null;
        installments: number;
        installmentNumber: number | null;
      }[];
      /** Payments an account here already shows. */
      settled?: readonly string[];
      /** Whether the answer covers the whole statement, so an absence means something. */
      complete?: boolean;
      /** Latest invoice the bank's total shows as paid. */
      settledUntil?: string | null;
    },
  ): Promise<("created" | "updated" | "duplicates" | "review")[]> {
    const lines = input.lines.map((line) => {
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
          categoryId: line.credit ? null : (line.categoryId ?? null),
          refundOf: null,
        },
      });
      if (!parsed.success) throw new ApplicationFailure("invalid");
      return {
        externalId: line.externalId,
        credit: line.credit,
        settlement: line.settlement,
        provisional: line.provisional,
        bankCategory: line.bankCategory,
        details: parsed.data.details,
      };
    });
    const settled = input.settled ?? [];
    const context = await this.access.authorize(session, "cards:write");
    return this.repository.change(context, (state) =>
      importConnectedStatement(
        state,
        {
          cardId,
          lines,
          settled,
          listed: new Set([...lines.map((l) => l.externalId), ...settled]),
          complete: !!input.complete,
          settledUntil: input.settledUntil ?? null,
        },
        this.context(),
      ),
    );
  }
}
