import { nextEntityId } from "@/adapters/postgres/client-ids";
import type { IdentityAccess } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { todayInBrazil } from "@/lib/brazil-date";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import { PostgresReportFiles } from "@/adapters/postgres/report-files";
import { readLedgerOnce, readOnce } from "@/adapters/postgres/read-once";
import { PostgresAccounts } from "@/adapters/postgres/accounts";
import { PostgresLedger } from "@/adapters/postgres/ledger";
import { PostgresBalances } from "@/adapters/postgres/balances";
import { PostgresCards } from "@/adapters/postgres/cards";
import { PostgresPlanning } from "@/adapters/postgres/planning";
import { PostgresInvestments } from "@/adapters/postgres/investments";
import {
  PostgresNotifications,
  PostgresReports,
  PostgresSharing,
} from "@/adapters/postgres/extended";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Balances } from "@/modules/balances/application/balances";
import { Cards } from "@/modules/cards/application/cards";
import { Planning } from "@/modules/planning/application/planning";
import { Investments } from "@/modules/investments/application/investments";
import { Reconciliations } from "@/modules/reconciliation/application/reconciliations";
import { Imports } from "@/modules/imports/application/imports";
import { Review } from "@/modules/review/application/review";
import { Sharing } from "@/modules/sharing/application/sharing";
import { Notifications } from "@/modules/notifications/application/notifications";
import { Reports } from "@/modules/reports/application/reports";
import { Sync } from "@/modules/sync/application/sync";
import { PostgresSync } from "@/adapters/postgres/sync";

/** Same deterministic services for HTTP and a task-bound identity. No Next.js request globals. */
export function financialServices(
  access: IdentityAccess,
  database: TenantDatabase,
  keys: TenantKeyService,
  runtime = {
    id: nextEntityId,
    now: () => new Date().toISOString(),
    today: () => todayInBrazil(),
  },
  /** `once`: the object serves a single execution of a task, which reads each area one time. */
  options: { reads?: "once" } = {},
) {
  const once = <R extends object>(repository: R, method: keyof R & string) =>
    options.reads === "once" ? readOnce(repository, [method]) : repository;
  const accountRepository = once(new PostgresAccounts(database), "list");
  const storedLedger = new PostgresLedger(database, keys);
  const ledgerRepository =
    options.reads === "once" ? readLedgerOnce(storedLedger) : storedLedger;
  const balanceRepository = once(new PostgresBalances(database, keys), "list");
  const cardRepository = once(new PostgresCards(database, keys), "read");
  const planningRepository = once(new PostgresPlanning(database, keys), "read");
  const investmentsRepository = new PostgresInvestments(database, keys);
  const sharingRepository = new PostgresSharing(database, keys);
  const notificationsRepository = new PostgresNotifications(database, keys);
  const reportsRepository = new PostgresReports(database, keys);
  const reportFiles = new PostgresReportFiles(database);
  const accounts = new Accounts(access, accountRepository);
  const ledger = new Ledger(
    access,
    ledgerRepository,
    accountRepository,
    runtime,
  );
  const reconciliations = new Reconciliations(
    access,
    ledgerRepository,
    balanceRepository,
    accountRepository,
    runtime,
  );
  const balances = new Balances(
    access,
    balanceRepository,
    ledgerRepository,
    accountRepository,
    runtime.now,
    reconciliations,
  );
  const cards = new Cards(
    access,
    cardRepository,
    ledgerRepository,
    ledger,
    accountRepository,
    runtime,
  );
  const investments = new Investments(
    access,
    investmentsRepository,
    accountRepository,
    ledgerRepository,
    balances,
    cards,
    runtime,
  );
  const planning = new Planning(
    access,
    planningRepository,
    ledgerRepository,
    accountRepository,
    cards,
    balances,
    runtime,
    ledger,
  );
  const imports = new Imports(
    access,
    ledgerRepository,
    balanceRepository,
    accountRepository,
    cards,
    investments,
    runtime,
  );
  const review = new Review(
    access,
    ledgerRepository,
    balances,
    imports,
    planning,
    runtime,
  );
  return {
    accounts,
    ledger,
    reconciliations,
    balances,
    cards,
    investments,
    planning,
    imports,
    review,
    sharing: new Sharing(
      access,
      sharingRepository,
      ledgerRepository,
      ledger,
      runtime.id,
    ),
    notifications: new Notifications(
      access,
      notificationsRepository,
      ledgerRepository,
      planning,
      review,
      runtime,
      (context) => reportFiles.readyForNotifications(context),
    ),
    reports: new Reports(
      access,
      reportsRepository,
      { ledger, accounts, balances, cards, planning, investments },
      runtime,
    ),
    sync: new Sync(access, new PostgresSync(database, keys)),
    repositories: {
      accounts: accountRepository,
      ledger: ledgerRepository,
      balances: balanceRepository,
      cards: cardRepository,
      planning: planningRepository,
      investments: investmentsRepository,
      sharing: sharingRepository,
      reports: reportsRepository,
      notifications: notificationsRepository,
    },
  };
}
