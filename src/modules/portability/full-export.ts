import type {
  AccessContext,
  IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import { presentAccount } from "@/modules/accounts/domain/account";
import type { BalanceRepository } from "@/modules/balances/application/balances";
import type { CardsRepository } from "@/modules/cards/application/cards";
import type { InvestmentsRepository } from "@/modules/investments/application/investments";
import type { NotificationsRepository } from "@/modules/notifications/application/notifications";
import type { PlanningRepository } from "@/modules/planning/application/planning";
import type { ReportsRepository } from "@/modules/reports/application/reports";
import type { SharingRepository } from "@/modules/sharing/application/sharing";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import { presentEntry } from "@/modules/transactions/domain/ledger";

export const fullExportFormat = "vintilha.full-export";
export const fullExportVersion = 1;

interface Sources {
  accounts: AccountRepository;
  ledger: LedgerRepository;
  balances: BalanceRepository;
  cards: CardsRepository;
  planning: PlanningRepository;
  investments: InvestmentsRepository;
  sharing: SharingRepository;
  reports: ReportsRepository;
  notifications: NotificationsRepository;
}
/**
 * Everything in the user's space, values in clear, in the documented format of
 * docs/exportacao-integral.md. Secrets are not data: API token hashes, wrapped keys and identity
 * records stay out. Attachments appear as references; their files are downloaded one by one.
 */
export class FullExport {
  constructor(
    private readonly access: IdentityAccess,
    private readonly sources: Sources,
    private readonly now: () => string,
  ) {}
  private async contexts(session: string | undefined) {
    const of = (
      capability: Parameters<IdentityAccess["authorize"]>[1],
    ): Promise<AccessContext> => this.access.authorize(session, capability);
    return {
      accounts: await of("accounts:read"),
      ledger: await of("ledger:read"),
      balances: await of("balances:read"),
      cards: await of("cards:read"),
      planning: await of("planning:read"),
      investments: await of("investments:read"),
      sharing: await of("sharing:read"),
      reports: await of("reports:read"),
      notifications: await of("notifications:read"),
    };
  }
  async build(session: string | undefined) {
    const context = await this.contexts(session);
    const { sources } = this;
    const ledger = await sources.ledger.readLedger(context.ledger, undefined, [
      "imports",
    ]);
    const cards = await sources.cards.read(context.cards);
    const planning = await sources.planning.read(context.planning);
    const investments = await sources.investments.read(context.investments);
    const reports = await sources.reports.read(context.reports);
    const notifications = await sources.notifications.read(
      context.notifications,
    );
    const sharing = await sources.sharing.read(context.sharing);
    return {
      format: fullExportFormat,
      formatVersion: fullExportVersion,
      generatedAt: this.now(),
      currencyReference: "BRL",
      accounts: (await sources.accounts.list(context.accounts)).map(
        presentAccount,
      ),
      balanceReferences: await sources.balances.list(context.balances),
      entries: ledger.entries.map(presentEntry),
      labels: ledger.labels,
      rules: ledger.rules,
      savedViews: ledger.views,
      exchangeRates: ledger.rates,
      reconciliations: ledger.reconciliations,
      imports: ledger.imports,
      batchChanges: ledger.batches,
      reviewDismissals: ledger.dismissals,
      attachments: ledger.attachments.map(
        ({ id, entryId, fileName, contentType, size, recordedAt }) => ({
          id,
          entryId,
          fileName,
          contentType,
          size,
          recordedAt,
        }),
      ),
      cards: cards.cards,
      cardCharges: cards.charges,
      cardObligations: cards.obligations,
      budgets: planning.budgets,
      envelopes: planning.envelopes,
      goals: planning.goals,
      recurrences: planning.recurrences,
      scenarios: planning.scenarios,
      assets: investments.assets,
      positions: investments.declarations,
      operations: investments.operations,
      corporateEvents: investments.events,
      quotes: investments.quotes,
      incomes: investments.incomes,
      netWorthItems: investments.items,
      sharedExpenses: sharing.expenses,
      personalObligations: sharing.obligations,
      reportVersions: reports.versions,
      reportSchedules: reports.schedules,
      periodClosings: reports.closings,
      notificationPreferences: notifications.preferences[0] ?? null,
    };
  }
}
