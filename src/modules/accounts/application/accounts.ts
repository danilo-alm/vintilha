import type {
  AccessContext,
  IdentityAccess,
} from "@/modules/access/application/access";
import { ApplicationFailure } from "@/modules/access/application/access";
import {
  presentAccount,
  type Account,
  type AccountDetails,
  type AccountRecord,
} from "../domain/account";
import {
  archiveAccount,
  editAccount,
  newAccount,
  orderAccounts,
  placeAccount,
} from "../commands/accounts";
import {
  accountOrderSchema,
  accountRequestIdSchema,
  accountDetailsSchema,
} from "../contracts/validation";

export interface AccountRepository {
  list(context: AccessContext): Promise<Account[]>;
  find(context: AccessContext, id: string): Promise<Account | undefined>;
  /** Stores the new record; a repeated `requestId` with the same details returns the first one. */
  create(
    context: AccessContext,
    record: AccountRecord,
    requestId?: string,
  ): Promise<Account>;
  /** Applies a command to the current record when `version` still matches, in one transaction. */
  update(
    context: AccessContext,
    id: string,
    version: number,
    change: (current: AccountRecord) => AccountRecord,
  ): Promise<Account>;
}

export class Accounts {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: AccountRepository,
  ) {}

  async list(session: string | undefined) {
    const context = await this.access.authorize(session, "accounts:read");
    return (await this.repository.list(context))
      .map(presentAccount)
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder || a.nickname.localeCompare(b.nickname),
      );
  }
  /** Saves the order chosen by the user; a stale version rejects the whole list. */
  async reorder(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "accounts:write");
    const parsed = accountOrderSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const current = await this.repository.list(
      await this.access.authorize(session, "accounts:read"),
    );
    for (const item of orderAccounts(current, parsed.data))
      await this.repository.update(context, item.id, item.version, (record) =>
        placeAccount(record, item.sortOrder),
      );
    return this.list(session);
  }

  async get(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "accounts:read");
    const account = await this.repository.find(context, id);
    // An unknown ID and a different tenant's ID have the same outcome.
    if (!account) throw new ApplicationFailure("notFound");
    return presentAccount(account);
  }

  async create(
    session: string | undefined,
    input: unknown,
    requestId?: string,
  ) {
    const context = await this.access.authorize(session, "accounts:write");
    const details = this.validate(input);
    if (
      requestId !== undefined &&
      !accountRequestIdSchema.safeParse(requestId).success
    )
      throw new ApplicationFailure("invalid");
    return presentAccount(
      await this.repository.create(context, newAccount(details), requestId),
    );
  }

  async update(
    session: string | undefined,
    id: string,
    version: number,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "accounts:write");
    this.validateVersion(version);
    const details = this.validate(input);
    return presentAccount(
      await this.repository.update(context, id, version, (record) =>
        editAccount(record, details),
      ),
    );
  }

  async archive(
    session: string | undefined,
    id: string,
    version: number,
    archived: boolean,
  ) {
    const context = await this.access.authorize(session, "accounts:write");
    this.validateVersion(version);
    if (typeof archived !== "boolean") throw new ApplicationFailure("invalid");
    return presentAccount(
      await this.repository.update(context, id, version, (record) =>
        archiveAccount(record, archived),
      ),
    );
  }

  private validate(input: unknown): AccountDetails {
    const parsed = accountDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return parsed.data;
  }

  private validateVersion(version: number) {
    if (!Number.isSafeInteger(version) || version < 1)
      throw new ApplicationFailure("invalid");
  }
}
