import { z } from "zod";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  FinanceFailure,
  type CreatedFinanceConsent,
  type FinanceConsent,
  type FinanceInstitution,
  type FinancePage,
  type FinanceProduct,
  type FinanceResource,
  type FinanceTransaction,
  type OpenFinanceConnector,
} from "@/modules/open-finance/ports";

// Single-web/single-worker topology: <=100 requests/minute per process, below the client quota.
let nextRequestAt = 0;
const endpoints = {
  sandbox: "https://api.polp.com.br/api/v2/sandbox",
  production: "https://api.polp.com.br/api/v2",
} as const;
const productCodes = {
  accounts: "ACCOUNT",
  cards: "CREDIT_CARD_ACCOUNT",
  investments: "INVESTMENTS",
} as const;
const text = z
  .string()
  .max(500)
  .refine((v) => !/[\u0000-\u001f\u007f]/u.test(v));
const id = text.min(1).max(200);
const money = z.string().regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,8})?$/);
const amount = z.object({
  amount: money,
  currency: z.string().regex(/^[A-Z]{3}$/),
});
const nullableAmount = amount.nullish();
const consentSchema = z.object({
  id,
  institution_id: id,
  status: z.enum([
    "AUTHORISED",
    "AWAITING_AUTHORIZATION",
    "AUTHORIZATION_STARTED",
    "EXPIRED",
    "REVOKED",
    "REJECTED",
  ]),
  execution_status: text.nullish(),
});
function normalizeConsent(input: unknown): FinanceConsent {
  const v = consentSchema.parse(input);
  const statuses = {
    AUTHORISED: "authorised",
    AWAITING_AUTHORIZATION: "pending",
    AUTHORIZATION_STARTED: "pending",
    EXPIRED: "expired",
    REVOKED: "revoked",
    REJECTED: "rejected",
  } as const;
  return {
    externalId: v.id,
    institutionId: v.institution_id,
    status: statuses[v.status],
    partial: v.execution_status === "PARTIAL_SUCCESS",
    awaitingResources: v.execution_status === "AWAITING_RESOURCES",
  };
}
/** Only the provider's own short link may receive the person: anything else is discarded. */
function authorizationUrl(value: unknown) {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.origin === new URL(endpoints.production).origin &&
    /^\/c\/[\w-]+$/u.test(url.pathname) &&
    !url.username
    ? url.href
    : null;
}
const paths: Record<FinanceProduct, string[]> = {
  accounts: ["accounts"],
  cards: ["credit-cards"],
  investments: [
    "bank-fixed-incomes",
    "credit-fixed-incomes",
    "funds",
    "treasure-titles",
    "variable-incomes",
  ],
};
const resourceSchema = z.object({
  id,
  consent_id: id,
  name: text.nullish(),
  product_name: text.nullish(),
  currency: text.nullish(),
  ticker: text.nullish(),
  type: text.nullish(),
  updated_at: text.nullish(),
  balance: z
    .object({
      available_amount: nullableAmount,
      gross_amount: nullableAmount,
      reference_date_time: text.nullish(),
      reference_date: text.nullish(),
      update_date_time: text.nullish(),
      quantity: money.nullish(),
      quota_quantity: money.nullish(),
      quota_gross_price_value: nullableAmount,
      updated_unit_price: nullableAmount,
      closing_price: nullableAmount,
    })
    .nullish(),
});
const transactionSchema = z.object({
  id,
  account_id: id.optional(),
  credit_card_id: id.optional(),
  transaction_name: text.min(1),
  transaction_date_time: text.min(10),
  credit_debit_type: z.enum(["CREDITO", "DEBITO"]),
  transaction_amount: nullableAmount,
  brazilian_amount: nullableAmount,
  amount: nullableAmount,
  category_ref: text.nullish(),
  type: text.nullish(),
  bill_post_date: text.nullish(),
  bill_forecast_date: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .nullish(),
  charge_number: z.number().int().min(1).max(48).nullish(),
  charge_identificator: z.number().int().min(1).max(48).nullish(),
  transaction_type: text.nullish(),
});
/** The regulated account types, by the name people know. */
const accountNames: Record<string, string | undefined> = {
  CONTA_DEPOSITO_A_VISTA: "Conta corrente",
  CONTA_POUPANCA: "Poupança",
  CONTA_PAGAMENTO_PRE_PAGA: "Conta de pagamento",
};
export class PolpOpenFinanceConnector implements OpenFinanceConnector {
  readonly id = "open-finance" as const;
  readonly provider = "polp" as const;
  readonly linkage = "consent" as const;
  readonly configured: boolean;
  constructor(
    readonly mode: "sandbox" | "production",
    private readonly credentials: {
      clientId: string | null;
      clientSecret: string | null;
      returnUrl?: string | null;
    },
    private readonly transport: typeof fetch = fetch,
  ) {
    this.configured = !!credentials.clientId && !!credentials.clientSecret;
  }
  async status() {
    return this.configured
      ? { available: true as const }
      : { available: false as const, reason: "not-configured" as const };
  }
  private async call(
    path: string,
    method = "GET",
    body?: unknown,
    publicRoute = false,
  ): Promise<unknown> {
    if (!this.configured) throw new FinanceFailure("authentication");
    const delay = Math.max(0, nextRequestAt - Date.now());
    if (delay > 30000) throw new FinanceFailure("rate-limited", 60);
    nextRequestAt = Math.max(Date.now(), nextRequestAt) + 600;
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const base = publicRoute ? endpoints.production : endpoints[this.mode];
    let response: Response;
    try {
      response = await this.transport(`${base}/${path}`, {
        method,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: {
          Accept: "application/json",
          ...(publicRoute
            ? {}
            : {
                "x-api-client": this.credentials.clientId!,
                "x-api-secret": this.credentials.clientSecret!,
              }),
          // v3 reuses the consent of the same person and bank, so repeating a creation is safe.
          ...(method === "POST" ? { "x-consent-version": "3" } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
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
      const delay = retry && /^\d{1,6}$/u.test(retry) ? Number(retry) : null;
      throw new FinanceFailure(
        response.status === 429
          ? "rate-limited"
          : response.status === 401 || response.status === 403
            ? "authentication"
            : response.status === 402
              ? "plan-restricted"
              : response.status === 404
                ? "not-found"
                : response.status === 409
                  ? "consent-conflict"
                  : "provider-unavailable",
        delay,
      );
    }
    try {
      const content = await response.text();
      if (content.length > 5_000_000) throw new Error();
      return JSON.parse(content);
    } catch {
      throw new FinanceFailure("invalid-response");
    }
  }
  private parse<T>(operation: () => T): T {
    try {
      return operation();
    } catch {
      throw new FinanceFailure("invalid-response");
    }
  }
  private async page<T>(
    path: string,
    normalize: (row: unknown) => T,
    cursor?: string | null,
    publicRoute = false,
  ): Promise<FinancePage<T>> {
    const value = await this.call(
      `${path}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
      "GET",
      undefined,
      publicRoute,
    );
    return this.parse(() => {
      const v = z
        .object({
          data: z.array(z.unknown()).max(1000),
          meta: z.object({ next_cursor: z.string().max(2048).nullable() }),
        })
        .parse(value);
      return { data: v.data.map(normalize), nextCursor: v.meta.next_cursor };
    });
  }
  async institutions(cursor?: string | null) {
    const page = await this.page(
      "institutions",
      (row) => {
        const v = z
          .object({
            id,
            name: text.min(1),
            type: z.enum(["PERSONAL", "BUSINESS", "BOTH"]),
            status: text.nullish(),
            organizationName: text.nullish(),
            parentOrganizationName: text.nullish(),
          })
          .parse(row);
        const institution: FinanceInstitution = {
          id: v.id,
          name: v.name,
          organizationName: v.organizationName ?? null,
          parentOrganizationName: v.parentOrganizationName ?? null,
          type: v.type.toLowerCase() as FinanceInstitution["type"],
          products: ["accounts", "cards", "investments"],
        };
        return {
          institution,
          operational: !v.status || v.status === "OPERATIONAL",
        };
      },
      cursor,
      true,
    );
    // The provider refuses real authorizations while a bank is unstable; the sandbox does not.
    return {
      nextCursor: page.nextCursor,
      data: page.data
        .filter((item) => this.mode === "sandbox" || item.operational)
        .map((item) => item.institution),
    };
  }
  async createConsent(input: {
    institutionId: string;
    products: FinanceProduct[];
    cpf: string | null;
    ownerReference: string;
  }): Promise<CreatedFinanceConsent> {
    if (!input.cpf) throw new FinanceFailure("invalid-response");
    const v = await this.call("consents", "POST", {
      institution_id: input.institutionId,
      cpf: input.cpf,
      cliente_user_id: input.ownerReference,
      products: input.products.map((p) => productCodes[p]),
      ...(this.credentials.returnUrl
        ? { redirectUrl: this.credentials.returnUrl }
        : {}),
    });
    return this.parse(() => {
      const { data } = z.object({ data: z.looseObject({}) }).parse(v);
      const consent = normalizeConsent(data);
      return {
        ...consent,
        authorizationUrl:
          this.mode === "production" && consent.status === "pending"
            ? authorizationUrl(data.url_to_authenticate)
            : null,
      };
    });
  }
  async consent(externalId: string) {
    const v = await this.call(`consents/${encodeURIComponent(externalId)}`);
    return this.parse(() =>
      normalizeConsent(z.object({ data: z.unknown() }).parse(v).data),
    );
  }
  async findConsent(ownerReference: string): Promise<FinanceConsent | null> {
    let cursor: string | null = null;
    const seen = new Set<string>();
    let found: FinanceConsent | null = null;
    do {
      const page: FinancePage<{
        owner: string | null;
        consent: FinanceConsent | null;
      }> = await this.page(
        "consents",
        (row) => {
          const v = z.object({ cliente_user_id: text.nullish() }).parse(row);
          return {
            owner: v.cliente_user_id ?? null,
            consent:
              v.cliente_user_id === ownerReference
                ? normalizeConsent(row)
                : null,
          };
        },
        cursor,
      );
      for (const item of page.data)
        if (item.consent) {
          if (found && found.externalId !== item.consent.externalId)
            throw new FinanceFailure("invalid-response");
          found = item.consent;
        }
      cursor = page.nextCursor;
      if (cursor && seen.has(cursor))
        throw new FinanceFailure("invalid-response");
      if (cursor) seen.add(cursor);
      if (seen.size > 200) throw new FinanceFailure("invalid-response");
    } while (cursor);
    return found;
  }
  async resources(
    externalId: string,
    product: FinanceProduct,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceResource>> {
    // Composite cursor is internal: one provider path plus its opaque cursor, never a URL.
    const checkpoint = cursor
      ? this.parse(() =>
          z
            .object({
              index: z
                .number()
                .int()
                .min(0)
                .max(paths[product].length - 1),
              cursor: z.string().max(2048).nullable(),
            })
            .parse(JSON.parse(cursor)),
        )
      : { index: 0, cursor: null };
    const path = paths[product][checkpoint.index]!;
    const result = await this.page(
      `consents/${encodeURIComponent(externalId)}/${path}`,
      (row) => {
        const v = resourceSchema.parse(row);
        if (v.consent_id !== externalId) throw new Error();
        const b = v.balance;
        const currency =
          v.currency ??
          b?.gross_amount?.currency ??
          b?.available_amount?.currency ??
          (product === "cards" ? "BRL" : null);
        const kind =
          product === "accounts"
            ? "account"
            : product === "cards"
              ? "card"
              : "investment";
        return {
          externalId: `${path}:${v.id}`,
          kind,
          name: (
            v.name ||
            v.product_name ||
            v.ticker ||
            (kind === "account"
              ? (accountNames[v.type ?? ""] ?? v.type)
              : null) ||
            path
          ).slice(0, 80),
          currency: currency ?? "",
          balance:
            b?.available_amount?.amount ?? b?.gross_amount?.amount ?? null,
          balanceAt:
            b?.update_date_time ??
            b?.reference_date_time ??
            b?.reference_date ??
            null,
          providerUpdatedAt: v.updated_at ?? null,
          quantity: b?.quantity ?? b?.quota_quantity ?? null,
          unitPrice:
            b?.updated_unit_price?.amount ??
            b?.closing_price?.amount ??
            b?.quota_gross_price_value?.amount ??
            null,
          ticker: v.ticker ?? null,
          assetClass:
            path === "variable-incomes"
              ? "stock"
              : path === "funds"
                ? "fund"
                : path === "treasure-titles"
                  ? "treasury"
                  : "fixed-income",
          transactions: [],
          partial: !currency || (kind === "investment" && !b),
        } as FinanceResource;
      },
      checkpoint.cursor,
    );
    return {
      data: result.data,
      nextCursor: result.nextCursor
        ? JSON.stringify({ ...checkpoint, cursor: result.nextCursor })
        : checkpoint.index + 1 < paths[product].length
          ? JSON.stringify({ index: checkpoint.index + 1, cursor: null })
          : null,
    };
  }
  transactions(resource: FinanceResource, cursor?: string | null) {
    const [path = "", externalId] = resource.externalId.split(":");
    if (
      !Object.values(paths).flat().includes(path) ||
      !externalId ||
      resource.externalId !== `${path}:${externalId}`
    )
      throw new FinanceFailure("invalid-response");
    // Investment movements have distinct contracts: do not coerce quantities or tax events into cash entries.
    if (resource.kind === "investment")
      return this.page(
        `${path}/${encodeURIComponent(externalId)}/transactions`,
        (row) => {
          const parentField: Record<string, string> = {
            "bank-fixed-incomes": "bank_fixed_income_id",
            "credit-fixed-incomes": "credit_fixed_income_id",
            funds: "fund_id",
            "treasure-titles": "treasure_title_id",
            "variable-incomes": "variable_income_id",
          };
          const raw = z.record(z.string(), z.unknown()).parse(row);
          if (raw[parentField[path]!] !== externalId) throw new Error();
          const v = z
            .object({
              id,
              type: text.nullish(),
              transaction_type: text.nullish(),
              transaction_date: text.optional(),
              transaction_conversion_date: text.optional(),
              transaction_quantity: money.nullish(),
              transaction_quota_quantity: money.nullish(),
              transaction_unit_price: nullableAmount,
              transaction_quota_price: nullableAmount,
              transaction_gross_value: nullableAmount,
              transaction_value: nullableAmount,
              income_tax: nullableAmount,
              financial_transaction_tax: nullableAmount,
              transaction_exit_fee: nullableAmount,
              price_factor: money.nullish(),
            })
            .parse(row);
          const price = v.transaction_unit_price ?? v.transaction_quota_price;
          const quantity =
            v.transaction_quantity ?? v.transaction_quota_quantity ?? null;
          const value = v.transaction_gross_value ?? v.transaction_value;
          const operation = ["APLICACAO", "COMPRA"].includes(
            v.transaction_type ?? "",
          )
            ? "buy"
            : ["RESGATE", "VENDA", "VENCIMENTO"].includes(
                  v.transaction_type ?? "",
                )
              ? "sell"
              : null;
          const knownCosts =
            v.income_tax &&
            v.financial_transaction_tax &&
            (path !== "funds" || v.transaction_exit_fee);
          const costs = knownCosts
            ? new Money(v.income_tax!.amount)
                .plus(v.financial_transaction_tax!.amount)
                .plus(v.transaction_exit_fee?.amount ?? "0")
                .toString()
            : null;
          const review =
            !operation ||
            !quantity ||
            !price ||
            costs === null ||
            (v.price_factor != null && !new Money(v.price_factor).eq(1));
          return {
            externalId: v.id,
            date: (
              v.transaction_date ??
              v.transaction_conversion_date ??
              ""
            ).slice(0, 10),
            amount: value?.amount ?? null,
            currency: value?.currency ?? resource.currency,
            description: v.transaction_type ?? "investment",
            credit: operation === "sell",
            status: "posted",
            categoryHint: null,
            cycle: null,
            installments: 1,
            installmentNumber: null,
            review,
            investment: {
              type: operation,
              quantity,
              unitPrice: price?.amount ?? null,
              costs,
            },
          } as FinanceTransaction;
        },
        cursor,
      );
    return this.page(
      `${path}/${encodeURIComponent(externalId)}/transactions`,
      (row) => {
        const v = transactionSchema.parse(row);
        if (
          (resource.kind === "account" ? v.account_id : v.credit_card_id) !==
          externalId
        )
          throw new Error();
        const value =
          resource.kind === "account"
            ? v.transaction_amount
            : (v.brazilian_amount ?? v.amount);
        const status =
          resource.kind === "card" && v.bill_post_date === "0001-01-01"
            ? "pending"
            : "posted";
        return {
          externalId: v.id,
          date: v.transaction_date_time.slice(0, 10),
          amount: value?.amount ?? null,
          currency: value?.currency ?? resource.currency,
          description: v.transaction_name.slice(0, 160),
          credit: v.credit_debit_type === "CREDITO",
          status,
          categoryHint: v.category_ref ?? null,
          cycle: v.bill_forecast_date ?? null,
          installments: v.charge_number ?? 1,
          installmentNumber: v.charge_identificator ?? null,
          review:
            v.transaction_type === "PAGAMENTO_FATURA" ||
            (resource.kind === "card" && !v.transaction_type) ||
            (resource.kind === "account" &&
              ((v.category_ref ?? "").startsWith("TRANSFER_") ||
                v.category_ref === "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" ||
                [
                  "APLICACAO_FINANCEIRA",
                  "RESGATE_APLIC_FINANCEIRA",
                  "TRANSFERENCIA_SALDO_RESERVADO",
                ].includes(v.type ?? ""))),
        } as FinanceTransaction;
      },
      cursor,
    );
  }
  async revoke(externalId: string) {
    const response = await this.call(
      `consents/${encodeURIComponent(externalId)}`,
      "DELETE",
    );
    this.parse(() =>
      z
        .object({ message: z.literal("Consentimento revogado.") })
        .parse(response),
    );
  }
}
