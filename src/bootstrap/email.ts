import type { Pool } from "pg";
import { emailConfiguration, emailVariables } from "./runtime-config";
import { BrevoEmailConnector } from "@/adapters/connectors/brevo-email";
import { unconfiguredEmail } from "@/adapters/connectors/unavailable";
import { formatEmail } from "@/adapters/email/render";
import { PostgresEmailOperations } from "@/adapters/email/operations";
import { PostgresEmailOutbox } from "@/adapters/email/outbox";
import type { TenantDatabase } from "@/adapters/postgres/tenant-database";
import type { IdentityAccess } from "@/modules/access/application/access";
import type { EmailConnector } from "@/modules/connectors/ports";
import {
  EmailDelivery,
  EmailDispatch,
  TransactionalEmails,
  type DueEmail,
} from "@/modules/email/application/email";
import type { TenantKeyService } from "@/modules/protection/application/encryption";

type Environment = Readonly<Record<string, string | undefined>>;

/** The one place that selects the provider. Everything else knows only the port. */
export function connectorForEmail(env: Environment): EmailConnector {
  const config = emailConfiguration(env);
  return config.provider === "brevo"
    ? new BrevoEmailConnector(config)
    : unconfiguredEmail;
}

/** What a process authorized to request e-mail composes. No product flow composes it yet. */
export function emailRequests(
  access: IdentityAccess,
  database: TenantDatabase,
  keys: TenantKeyService,
) {
  return new TransactionalEmails(
    access,
    new PostgresEmailOutbox(database, keys),
  );
}

export function emailDelivery(
  access: IdentityAccess,
  database: TenantDatabase,
  keys: TenantKeyService,
  connector: EmailConnector,
) {
  return new EmailDelivery(
    access,
    new PostgresEmailOutbox(database, keys),
    connector,
    formatEmail,
  );
}

export function emailDispatch(
  env: Environment,
  connector: EmailConnector,
  pool: Pool,
  enqueue: (message: DueEmail) => Promise<void>,
) {
  return new EmailDispatch(
    connector,
    new PostgresEmailOperations(pool),
    enqueue,
    {
      provider: "Brevo",
      configuration: emailVariables.map((name) => ({
        name,
        present: !!env[name]?.trim(),
      })),
    },
  );
}
