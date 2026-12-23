import { ApplicationFailure } from "@/modules/access/contracts/failures";

/** At most `max` uses of a key in a window that starts with its first use. */
export interface LimitRule {
  readonly max: number;
  readonly seconds: number;
}
/**
 * What each kind of request may use. The numbers leave a person far from the limit in normal use
 * and stop loops, scripts and password guessing (OWASP API4:2023). See docs/limites-de-requisicao.md.
 */
export const limitRules = {
  /** Password or second-factor attempts for one account. A successful one clears the count. */
  attempt: { max: 10, seconds: 900 },
  /** The same account from every address together, when addresses are known. */
  attemptAccount: { max: 50, seconds: 900 },
  /** All sign-ins from one address; an office shares it. */
  attemptAddress: { max: 100, seconds: 300 },
  /** Every sign-in together when no address is known: bounds the cost of password hashing. */
  attemptEveryone: { max: 300, seconds: 60 },
  /** Accounts created from one address; an office shares it. */
  registration: { max: 10, seconds: 3600 },
  /** Accounts created by everyone when no address is known. */
  registrationEveryone: { max: 60, seconds: 3600 },
  read: { max: 600, seconds: 60 },
  write: { max: 180, seconds: 60 },
  /** Files, whole exports, report building and calls to outside providers. */
  heavy: { max: 40, seconds: 60 },
  token: { max: 120, seconds: 60 },
} as const satisfies Record<string, LimitRule>;
export type LimitName = keyof typeof limitRules;

export interface LimitStore {
  /** Counts one use atomically; `resetSeconds` is what is left of the window. */
  hit(
    key: string,
    seconds: number,
  ): Promise<{ count: number; resetSeconds: number }>;
  clear(key: string): Promise<void>;
}
export interface RequestLimits {
  /** Counts one use and refuses it above the rule. `subject` is never stored readable. */
  take(name: LimitName, subject: string): Promise<void>;
  clear(name: LimitName, subject: string): Promise<void>;
}

export class RateLimitFailure extends ApplicationFailure {
  constructor(readonly retryAfter: number) {
    super("rateLimited");
  }
}

export class CountedLimits implements RequestLimits {
  constructor(
    private readonly store: LimitStore,
    private readonly digest: (subject: string) => string,
  ) {}
  private key(name: LimitName, subject: string) {
    return `limit:${name}:${this.digest(subject)}`;
  }
  async take(name: LimitName, subject: string) {
    const rule = limitRules[name];
    const { count, resetSeconds } = await this.store.hit(
      this.key(name, subject),
      rule.seconds,
    );
    if (count > rule.max) throw new RateLimitFailure(Math.max(1, resetSeconds));
  }
  async clear(name: LimitName, subject: string) {
    await this.store.clear(this.key(name, subject));
  }
}
export const noLimits: RequestLimits = {
  take: async () => {},
  clear: async () => {},
};

const heavyReads =
  /^\/api\/(?:export\/|ledger\/export$|admin\/audit\/export$|reports\/build$|reports\/versions\/[^/]+\/(?:pdf|csv)$|investments\/market-quotes$|investments\/assets\/[^/]+\/market$|attachments\/)/u;
const heavyWrites =
  /^\/api\/(?:external\/|open-finance|imports|reports\/(?:build|versions|closings)|investments\/market-quotes$|ledger\/entries\/[^/]+\/attachments$)/u;
/** The rule of a signed-in request, from its address and method alone. */
export function requestLimit(request: Pick<Request, "method" | "url">) {
  const { pathname } = new URL(request.url);
  const read = request.method === "GET" || request.method === "HEAD";
  if (pathname === "/api/access/change-password") return "attempt" as const;
  if ((read ? heavyReads : heavyWrites).test(pathname)) return "heavy" as const;
  return read ? ("read" as const) : ("write" as const);
}
