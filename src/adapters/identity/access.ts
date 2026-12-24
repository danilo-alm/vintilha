import {
  ApplicationFailure,
  type AccessContext,
  type AccountCapability,
  type ContextAuthorization,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type {
  AccountSession,
  SessionAccess,
} from "@/modules/administration/application/administration";
import type { IdentityAuth } from "./better-auth";
import type { EncryptedIdentityStore } from "./encrypted-store";
import { sessionOwner } from "./request-session";
import { isTokenSession, tokenFrom, type TokenVerifier } from "./api-tokens";

/** No platform role, supplied tenant or opaque resource ID can grant financial access. */
export class BetterAuthAccess
  implements IdentityAccess, ContextAuthorization, SessionAccess
{
  private readonly grants = new WeakMap<
    AccessContext,
    { cookie: string; capability: AccountCapability }
  >();
  constructor(
    private readonly auth: IdentityAuth,
    private readonly owners: EncryptedIdentityStore,
    private readonly tokens?: TokenVerifier,
  ) {}
  async identity(cookie: string | undefined): Promise<AccountSession> {
    if (!cookie) throw new ApplicationFailure("unauthenticated");
    const session = await this.auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    if (!session) throw new ApplicationFailure("unauthenticated");
    return {
      ...(await this.owners.account(session.user.id)),
      sessionId: session.session.id,
    };
  }
  async administrator(cookie: string | undefined) {
    const account = await this.identity(cookie);
    if (account.role !== "administrator")
      throw new ApplicationFailure("forbidden");
    if (account.mustChangePassword)
      throw new ApplicationFailure("passwordChangeRequired");
    return account;
  }
  /** Scopes of an API token; the route checks them before calling any use case. */
  async tokenScopes(session: string | undefined) {
    if (!isTokenSession(session) || !this.tokens)
      throw new ApplicationFailure("unauthenticated");
    const verified = await this.tokens.verify(tokenFrom(session));
    if (!verified) throw new ApplicationFailure("unauthenticated");
    return verified.scopes;
  }
  /** Who the credential belongs to now: session or token, account not blocked, own space. */
  private async owner(cookie: string): Promise<AccessContext> {
    let userId: string;
    if (isTokenSession(cookie)) {
      if (!this.tokens) throw new ApplicationFailure("forbidden");
      const verified = await this.tokens.verify(tokenFrom(cookie));
      if (!verified) throw new ApplicationFailure("unauthenticated");
      userId = verified.userId;
    } else userId = (await this.identity(cookie)).userId;
    const owner = await this.owners.owner(userId);
    if (!owner) throw new ApplicationFailure("forbidden");
    return owner;
  }
  async authorize(
    cookie: string | undefined,
    capability: AccountCapability,
    options?: { fresh?: boolean },
  ) {
    if (!cookie) throw new ApplicationFailure("unauthenticated");
    // API tokens read. No scope, route or request can turn one into a write capability.
    if (
      isTokenSession(cookie) &&
      (!capability.endsWith(":read") || !this.tokens)
    )
      throw new ApplicationFailure("forbidden");
    const context = Object.freeze({
      ...(await sessionOwner(cookie, () => this.owner(cookie), options)),
    });
    this.grants.set(context, { cookie, capability });
    return context;
  }
  async verify(
    context: AccessContext,
    capability: AccountCapability,
    options: { fresh?: boolean } = { fresh: true },
  ) {
    const grant = this.grants.get(context);
    if (!grant || grant.capability !== capability)
      throw new ApplicationFailure("forbidden");
    const current = await this.authorize(grant.cookie, capability, options);
    if (
      current.tenantId !== context.tenantId ||
      current.actorId !== context.actorId
    )
      throw new ApplicationFailure("forbidden");
  }
}
