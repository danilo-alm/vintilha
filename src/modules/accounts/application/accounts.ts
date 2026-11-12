import type {
  AccessContext,
  IdentityAccess,
} from "@/modules/access/application/access";
import { ApplicationFailure } from "@/modules/access/application/access";
import {
  presentAccount,
  type Account,
  type AccountDetails,
} from "../domain/account";
import {
  accountOrderSchema,
  accountRequestIdSchema,
  accountDetailsSchema,
} from "../contracts/validation";

export interface AccountRepository {
  list(context: AccessContext): Promise<Account[]>;
  find(context: AccessContext, id: string): Promise<Account | undefined>;
  create(
    context: AccessContext,
    details: AccountDetails,
    requestId?: string,
  ): Promise<Account>;
  update(
    context: AccessContext,
    id: string,
    version: number,
    change: Partial<AccountDetails> & {
      archived?: boolean;
      sortOrder?: number;
    },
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
    for (const item of parsed.data) {
      const account = current.find((a) => a.id === item.id);
      if (!account) throw new ApplicationFailure("notFound");
      if (account.version !== item.version)
        throw new ApplicationFailure("conflict");
    }
    for (const [index, item] of parsed.data.entries())
      await this.repository.update(context, item.id, item.version, {
        sortOrder: index + 1,
      });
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
      await this.repository.create(context, details, requestId),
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
    const current = await this.repository.find(
      await this.access.authorize(session, "accounts:read"),
      id,
    );
    if (!current) throw new ApplicationFailure("notFound");
    // Existing movements are denominated in this currency: it never changes by editing the account.
    if (current.currency !== details.currency)
      throw new ApplicationFailure("invalid");
    return presentAccount(
      await this.repository.update(context, id, version, details),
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
      await this.repository.update(context, id, version, { archived }),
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
