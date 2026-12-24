import { z } from "zod";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  FinanceFailure,
  type FinanceConsent,
  type FinanceInstitution,
  type FinancePage,
  type FinanceProduct,
  type FinanceResource,
  type FinanceTransaction,
  type OpenFinanceConnector,
} from "@/modules/open-finance/ports";

const endpoint = "https://api.pluggy.ai";
/** The key lasts two hours; renewing earlier avoids losing one in the middle of a collection. */
const keyLifetime = 100 * 60 * 1000;

const text = z.string().max(2000);
const id = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[\w-]+$/u);
/** Numbers arrive as their own JSON source text, so no value passes through floating point. */
const decimal = z
  .string()
  .regex(/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/u)
  .transform((value) => new Money(value).toDecimalPlaces(8))
  .refine((value) => value.abs().lt("1e12"))
  .transform((value) => value.toFixed());
const day = (value: string | null | undefined) => {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  // Midnight UTC is a plain date; any other instant is read in the Brazilian day it happened.
  if (/^\d{4}-\d{2}-\d{2}(T00:00:00(\.0+)?Z?)?$/u.test(value))
    return value.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
};
const clean = (value: string, limit: number) =>
  value
    .replace(/[\u0000-\u001f\u007f]+/gu, " ")
    .trim()
    .slice(0, limit);

const itemSchema = z.object({
  id,
  status: text,
  executionStatus: text.nullish(),
  lastUpdatedAt: text.nullish(),
});
const accountSchema = z.object({
  id,
  itemId: id,
  type: z.enum(["BANK", "CREDIT"]),
  name: text.nullish(),
  marketingName: text.nullish(),
  balance: decimal.nullish(),
  currencyCode: text.nullish(),
  updatedAt: text.nullish(),
});
const investmentSchema = z.object({
  id,
  itemId: id.nullish(),
  name: text.nullish(),
  code: text.nullish(),
  type: text.nullish(),
  subtype: text.nullish(),
  currencyCode: text.nullish(),
  quantity: decimal.nullish(),
  value: decimal.nullish(),
  balance: decimal.nullish(),
  date: text.nullish(),
  updatedAt: text.nullish(),
});
const party = z
  .object({ documentNumber: z.object({ value: text.nullish() }).nullish() })
  .nullish();
const transactionSchema = z.object({
  id,
  accountId: id,
  description: text.nullish(),
  descriptionRaw: text.nullish(),
  currencyCode: text.nullish(),
  amount: decimal.nullish(),
  amountInAccountCurrency: decimal.nullish(),
  date: text.nullish(),
  categoryId: text.nullish(),
  status: text.nullish(),
  type: z.enum(["DEBIT", "CREDIT"]),
  operationType: text.nullish(),
  paymentData: z.object({ payer: party, receiver: party }).nullish(),
  creditCardMetadata: z
    .object({
      installmentNumber: decimal.nullish(),
      totalInstallments: decimal.nullish(),
      purchaseDate: text.nullish(),
    })
    .nullish(),
});
const investmentTransactionSchema = z.object({
  id,
  type: text.nullish(),
  description: text.nullish(),
  quantity: decimal.nullish(),
  value: decimal.nullish(),
  amount: decimal.nullish(),
  tradeDate: text.nullish(),
  date: text.nullish(),
  expenses: z.record(z.string(), z.unknown()).nullish(),
});
const kinds = {
  accounts: { path: "accounts", type: "BANK", kind: "account" },
  cards: { path: "cards", type: "CREDIT", kind: "card" },
} as const;

/**
 * Investment, own transfer and card payment categories of the provider. Money that only changes
 * place is never imported as income or expense; the person decides.
 */
function movesOwnMoney(v: z.infer<typeof transactionSchema>) {
  const payer = v.paymentData?.payer?.documentNumber?.value;
  const receiver = v.paymentData?.receiver?.documentNumber?.value;
  const digits = (value: string) => value.replace(/\D/gu, "");
  return (
    /^(03|04|0510)/u.test(v.categoryId ?? "") ||
    v.operationType === "PAGAMENTO_FATURA" ||
    /APLICACAO|RESGATE/u.test(v.operationType ?? "") ||
    (!!payer && !!receiver && digits(payer) === digits(receiver))
  );
}
/** Listed only when the code reads like a B3 ticker; other codes are the issuer's own. */
const tickerOf = (code: string | null | undefined) =>
  code && /^[A-Z]{4}\d{1,2}$/u.test(code) ? code : null;

/**
 * Pluggy with personal credentials (Passport): reads banks the owner connected there. The items come
 * from the server configuration, so no identifier from a client reaches the provider.
 */
export class PluggyOpenFinanceConnector implements OpenFinanceConnector {
  readonly id = "open-finance" as const;
  readonly provider = "pluggy" as const;
  readonly linkage = "linked" as const;
  readonly mode = "production" as const;
  readonly configured: boolean;
  private key: { value: string; expiresAt: number } | null = null;
  constructor(
    private readonly settings: {
      clientId: string | null;
      clientSecret: string | null;
      ownerEmail: string | null;
      items: readonly { id: string; name: string }[];
    },
    private readonly transport: typeof fetch = fetch,
  ) {
    this.configured =
      !!settings.clientId &&
      !!settings.clientSecret &&
      !!settings.ownerEmail &&
      settings.items.length > 0;
  }
  async status() {
    return this.configured
      ? { available: true as const }
      : { available: false as const, reason: "not-configured" as const };
  }
  private async send(path: string, init: RequestInit): Promise<unknown> {
    let response: Response;
    try {
      response = await this.transport(`${endpoint}${path}`, {
        ...init,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      throw new FinanceFailure(
        error instanceof Error && /Timeout|Abort/u.test(error.name)
          ? "timeout"
          : "network",
      );
    }
    if (!response.ok) {
      const retry = response.headers.get("retry-after");
      throw new FinanceFailure(
        response.status === 429
          ? "rate-limited"
          : response.status === 401
            ? "authentication"
            : response.status === 403
              ? "plan-restricted"
              : response.status === 404
                ? "not-found"
                : "provider-unavailable",
        retry && /^\d{1,6}$/u.test(retry) ? Number(retry) : null,
      );
    }
    try {
      const content = await response.text();
      if (content.length > 5_000_000) throw new Error();
      return JSON.parse(content, ((
        _key: string,
        value: unknown,
        context?: { source?: string },
      ) =>
        typeof value === "number"
          ? (context?.source ?? String(value))
          : value) as Parameters<typeof JSON.parse>[1]);
    } catch {
      throw new FinanceFailure("invalid-response");
    }
  }
  private async authenticate() {
    if (this.key && this.key.expiresAt > Date.now()) return this.key.value;
    const { apiKey } = this.parse(
      z.object({ apiKey: z.string().min(1).max(10000) }),
      await this.send("/auth", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clientId: this.settings.clientId,
          clientSecret: this.settings.clientSecret,
        }),
      }),
    );
    this.key = { value: apiKey, expiresAt: Date.now() + keyLifetime };
    return apiKey;
  }
  private async get(path: string): Promise<unknown> {
    if (!this.configured) throw new FinanceFailure("authentication");
    const read = async () =>
      this.send(path, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-API-KEY": await this.authenticate(),
        },
      });
    const reused = !!this.key;
    try {
      return await read();
    } catch (error) {
      // A key can be revoked before its time: one fresh attempt, never a loop.
      if (
        !reused ||
        !(error instanceof FinanceFailure) ||
        error.code !== "authentication"
      )
        throw error;
      this.key = null;
      return read();
    }
  }
  private parse<T>(schema: z.ZodType<T>, value: unknown): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new FinanceFailure("invalid-response");
    return parsed.data;
  }
  /** Items outside the configuration do not exist here, even when the credentials could read them. */
  private item(externalId: string) {
    const item = this.settings.items.find((i) => i.id === externalId);
    if (!item) throw new FinanceFailure("not-found");
    return item;
  }
  /** `next` is a query string to append as it is; it must still point to the same parent. */
  private async cursorPage<T>(
    path: string,
    query: Record<string, string>,
    schema: z.ZodType<T>,
    cursor?: string | null,
  ): Promise<FinancePage<T>> {
    const check = (next: string) => {
      const params = new URLSearchParams(next);
      if (
        !/^\?[\w\-.~%&=+:/]+$/u.test(next) ||
        next.length > 2048 ||
        Object.entries(query).some(
          ([name, value]) =>
            params.has(name) && params.getAll(name).join() !== value,
        )
      )
        throw new FinanceFailure("invalid-response");
    };
    if (cursor) check(cursor);
    const search = new URLSearchParams(query).toString();
    const page = this.parse(
      z.object({
        results: z.array(schema).max(1000),
        next: z.string().nullish(),
      }),
      await this.get(`${path}${cursor ?? (search ? `?${search}` : "")}`),
    );
    if (page.next) check(page.next);
    return { data: page.results, nextCursor: page.next || null };
  }
  async institutions(): Promise<FinancePage<FinanceInstitution>> {
    return {
      data: this.settings.items.map(({ id, name }) => ({
        id,
        name,
        type: "personal",
        products: ["accounts", "cards", "investments"],
      })),
      nextCursor: null,
    };
  }
  async createConsent(input: { institutionId: string }) {
    return this.consent(input.institutionId);
  }
  async consent(externalId: string): Promise<FinanceConsent> {
    this.item(externalId);
    const base = { externalId, institutionId: externalId };
    let value: unknown;
    try {
      value = await this.get(`/items/${externalId}`);
    } catch (error) {
      if (
        !(error instanceof FinanceFailure) ||
        error.code !== "plan-restricted"
      )
        throw error;
      // The personal guide documents reading accounts, not the item: being readable is the state.
      await this.accounts(externalId, "accounts");
      return {
        ...base,
        status: "authorised",
        partial: false,
        awaitingResources: false,
      };
    }
    const v = this.parse(itemSchema, value);
    if (v.id !== externalId) throw new FinanceFailure("invalid-response");
    return {
      ...base,
      // OUTDATED keeps the last good data readable; only a refused login needs the person.
      status:
        v.status === "LOGIN_ERROR"
          ? "expired"
          : v.status.startsWith("WAITING_USER")
            ? "pending"
            : "authorised",
      partial:
        v.status === "OUTDATED" || v.executionStatus === "PARTIAL_SUCCESS",
      awaitingResources: v.status === "UPDATING" && !v.lastUpdatedAt,
    };
  }
  /** Linking creates nothing at the provider, so there is nothing to recover. */
  async findConsent() {
    return null;
  }
  private async accounts(
    externalId: string,
    product: "accounts" | "cards",
    cursor?: string | null,
  ) {
    const number = cursor ? Number(cursor) : 1;
    if (!Number.isInteger(number) || number < 1 || number > 100)
      throw new FinanceFailure("invalid-response");
    const page = this.parse(
      z.object({
        results: z.array(accountSchema).max(500),
        totalPages: z.string().regex(/^\d{1,4}$/u),
      }),
      await this.get(
        `/accounts?${new URLSearchParams({ itemId: externalId, type: kinds[product].type, page: String(number) })}`,
      ),
    );
    if (
      page.results.some(
        (v) => v.itemId !== externalId || v.type !== kinds[product].type,
      )
    )
      throw new FinanceFailure("invalid-response");
    return {
      data: page.results,
      nextCursor: number < Number(page.totalPages) ? String(number + 1) : null,
    };
  }
  async resources(
    externalId: string,
    product: FinanceProduct,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceResource>> {
    this.item(externalId);
    if (product !== "investments") {
      const { path, kind } = kinds[product];
      const page = await this.accounts(externalId, product, cursor);
      return {
        nextCursor: page.nextCursor,
        data: page.data.map((v) => ({
          externalId: `${path}:${v.id}`,
          kind,
          name: clean(v.marketingName || v.name || path, 80) || path,
          currency: v.currencyCode ?? "",
          balance: v.balance ?? null,
          balanceAt: v.updatedAt ?? null,
          providerUpdatedAt: v.updatedAt ?? null,
          quantity: null,
          unitPrice: null,
          ticker: null,
          assetClass: "fixed-income",
          transactions: [],
          partial: !v.currencyCode,
        })),
      };
    }
    const page = await this.cursorPage(
      "/v2/investments",
      { itemId: externalId },
      investmentSchema,
      cursor,
    );
    return {
      nextCursor: page.nextCursor,
      data: page.data.map((v) => {
        if (v.itemId && v.itemId !== externalId)
          throw new FinanceFailure("invalid-response");
        const ticker = tickerOf(v.code);
        return {
          externalId: `investments:${v.id}`,
          kind: "investment",
          name: clean(v.name || v.code || "investments", 80) || "investments",
          currency: v.currencyCode ?? "",
          balance: v.balance ?? null,
          balanceAt: day(v.date),
          providerUpdatedAt: v.updatedAt ?? null,
          quantity: v.quantity ?? null,
          unitPrice: v.value ?? null,
          ticker,
          assetClass:
            v.type === "EQUITY" && v.subtype === "STOCK"
              ? "stock"
              : v.type === "MUTUAL_FUND" ||
                  v.type === "ETF" ||
                  v.subtype === "REAL_ESTATE_FUND"
                ? "fund"
                : v.subtype === "TREASURY"
                  ? "treasury"
                  : "fixed-income",
          transactions: [],
          partial: !v.currencyCode || v.quantity == null || !v.date,
        };
      }),
    };
  }
  async transactions(
    resource: FinanceResource,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceTransaction>> {
    const [path = "", parent = ""] = resource.externalId.split(":");
    if (
      !["accounts", "cards", "investments"].includes(path) ||
      !id.safeParse(parent).success ||
      resource.externalId !== `${path}:${parent}`
    )
      throw new FinanceFailure("invalid-response");
    if (path === "investments")
      return this.investmentTransactions(resource, parent, cursor);
    const page = await this.cursorPage(
      "/v2/transactions",
      { accountId: parent },
      transactionSchema,
      cursor,
    );
    return {
      nextCursor: page.nextCursor,
      data: page.data.map((v) => {
        if (v.accountId !== parent)
          throw new FinanceFailure("invalid-response");
        const card = path === "cards";
        const signed = v.amountInAccountCurrency ?? v.amount ?? null;
        // On a card the sign is the direction (positive increases the bill); `type` is not reliable.
        const credit = card
          ? !!signed && new Money(signed).lt(0)
          : v.type === "CREDIT";
        const count = Number(v.creditCardMetadata?.totalInstallments ?? 1);
        const number = Number(v.creditCardMetadata?.installmentNumber ?? 0);
        const installment = card && count > 1;
        const date = day(v.date) ?? "";
        const validInstallment =
          count <= 48 &&
          Number.isInteger(count) &&
          Number.isInteger(number) &&
          number >= 1 &&
          number <= count &&
          // Later installments dated on the purchase day do not tell which bill they belong to.
          !!v.creditCardMetadata?.purchaseDate &&
          (number === 1 || day(v.creditCardMetadata.purchaseDate) !== date);
        return {
          externalId: v.id,
          date,
          amount: signed === null ? null : new Money(signed).abs().toFixed(),
          currency:
            v.amountInAccountCurrency != null
              ? resource.currency
              : (v.currencyCode ?? resource.currency),
          description:
            clean(v.description || v.descriptionRaw || "", 160) || "Pluggy",
          credit,
          status: v.status === "PENDING" ? "pending" : "posted",
          categoryHint: v.categoryId ?? null,
          cycle: null,
          ...(card ? { cycleFromDate: true } : {}),
          installments: installment && validInstallment ? count : 1,
          installmentNumber: installment && validInstallment ? number : null,
          review:
            movesOwnMoney(v) ||
            (installment && !validInstallment) ||
            // A credit may be the bill's own payment; only a declared refund reduces spending.
            (card &&
              credit &&
              !["ESTORNO", "CASHBACK"].includes(v.operationType ?? "")),
        };
      }),
    };
  }
  private async investmentTransactions(
    resource: FinanceResource,
    parent: string,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceTransaction>> {
    const page = await this.cursorPage(
      `/v2/investments/${parent}/transactions`,
      {},
      investmentTransactionSchema,
      cursor,
    );
    return {
      nextCursor: page.nextCursor,
      data: page.data.map((v) => {
        const type =
          v.type === "BUY" ? "buy" : v.type === "SELL" ? "sell" : null;
        const parts = Object.values(v.expenses ?? {})
          .map((value) => decimal.safeParse(value))
          .flatMap((value) => (value.success ? [value.data] : []));
        // Absent costs stay unknown: they are never taken as zero.
        const costs = parts.length
          ? parts
              .reduce((sum, value) => sum.plus(value), new Money(0))
              .toFixed()
          : null;
        const quantity = v.quantity
          ? new Money(v.quantity).abs().toFixed()
          : null;
        return {
          externalId: v.id,
          date: day(v.tradeDate ?? v.date) ?? "",
          amount: v.amount ? new Money(v.amount).abs().toFixed() : null,
          currency: resource.currency,
          description: clean(v.description || v.type || "investment", 160),
          credit: type === "sell",
          status: "posted",
          categoryHint: null,
          cycle: null,
          installments: 1,
          installmentNumber: null,
          review: !type || !quantity || !v.value || costs === null,
          investment: { type, quantity, unitPrice: v.value ?? null, costs },
        };
      }),
    };
  }
  /** Stops reading here. The bank authorization belongs to the person's Pluggy account. */
  async revoke() {}
}
