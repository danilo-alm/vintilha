import {
  createObligation,
  createSplit,
  reimbursementDetails,
  removeShared,
  settle,
  splitShares,
} from "../commands/sharing";
import {
  createSchema,
  obligationSchema,
  settleSchema,
} from "../contracts/validation";
import { createSchema as movementSchema } from "@/modules/transactions/contracts/validation";
import type { EntryDetails } from "@/modules/transactions/domain/ledger";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type {
  Ledger,
  LedgerRepository,
} from "@/modules/transactions/application/ledger";
import { Money } from "@/modules/transactions/domain/ledger";
import type { LedgerNeeds } from "@/modules/transactions/commands/needs";
import type { LedgerState } from "@/modules/transactions/domain/ledger";

import type { SharingState } from "../commands/sharing";
import { sharingOverview } from "../read-models/sharing";
export type { SharingState } from "../commands/sharing";
export interface SharingRepository {
  read(context: AccessContext): Promise<SharingState>;
  change<T>(
    context: AccessContext,
    change: (state: SharingState) => T,
  ): Promise<T>;
  /** Both collections and the cash movement commit or roll back together under tenant locks. */
  changeWithLedger<T>(
    context: AccessContext,
    ledgerContext: AccessContext,
    change: (state: SharingState, ledger: LedgerState) => T,
    needs?: LedgerNeeds,
  ): Promise<T>;
}
/** Splits recorded in the user's own space. Nobody else gets access to anything (RF-13, D-29). */
export class Sharing {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: SharingRepository,
    private readonly ledgerRepository: LedgerRepository,
    private readonly ledger: Pick<Ledger, "prepareReimbursement">,
    private readonly id: () => string,
  ) {}
  async overview(session: string | undefined) {
    const context = await this.access.authorize(session, "sharing:read");
    return sharingOverview(await this.repository.read(context));
  }
  async create(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "sharing:write");
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    splitShares(parsed.data);
    const details = parsed.data;
    if (details.entryId) {
      const ledgerContext = await this.access.authorize(session, "ledger:read");
      const { entries } = await this.ledgerRepository.readLedger(ledgerContext);
      const entry = entries.find((item) => item.id === details.entryId);
      if (!entry) throw new ApplicationFailure("notFound");
      if (!new Money(entry.amount).eq(details.total))
        throw new ApplicationFailure("invalid");
    }
    return this.repository.change(context, (state) =>
      createSplit(state, parsed.data),
    );
  }
  async createObligation(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "sharing:write");
    const parsed = obligationSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      createObligation(state, parsed.data),
    );
  }
  /** Writes a `reimbursement` movement: real cash, classified apart from income and expenses. */
  async settle(session: string | undefined, id: string, input: unknown) {
    const parsed = settleSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const body = parsed.data;
    const context = await this.access.authorize(session, "sharing:write");
    const state = await this.repository.read(
      await this.access.authorize(session, "sharing:read"),
    );
    const current =
      state.expenses.find((item) => item.id === id) ??
      state.obligations.find((item) => item.id === id);
    if (!current) throw new ApplicationFailure("notFound");
    const details = reimbursementDetails(current, body);
    const movement = await this.ledger.prepareReimbursement(session, {
      requestId: body.requestId,
      details,
    });
    const validated = movementSchema.parse({
      requestId: body.requestId,
      details,
    }).details as EntryDetails;
    return this.repository.changeWithLedger(
      context,
      movement.context,
      (state, ledger) =>
        settle(
          state,
          ledger,
          {
            id,
            body,
            tenantId: movement.context.tenantId,
            details: validated,
          },
          movement.clock,
        ),
      movement.needs,
    );
  }
  async remove(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "sharing:write");
    return this.repository.change(context, (state) =>
      removeShared(state, { id }),
    );
  }
}
