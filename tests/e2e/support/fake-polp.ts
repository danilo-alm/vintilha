import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
export const syntheticFinanceInstitution =
  "e1000000-0000-4000-a000-000000000001";
export async function startFakePolp() {
  const consents = new Map<
    string,
    {
      id: string;
      institution_id: string;
      status: string;
      products: string[];
      owner: string;
    }
  >();
  const calls: string[] = [];
  const advanced = new Set<string>();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, "http://127.0.0.1");
    const path = url.pathname.replace(/^\/api\/v2(?:\/sandbox)?\//u, "");
    response.setHeader("Content-Type", "application/json");
    const send = (value: unknown, status = 200) => {
      response.statusCode = status;
      response.end(JSON.stringify(value));
    };
    const page = (data: unknown[]) =>
      send({ data, meta: { next_cursor: null } });
    if (path === "__calls") return send(calls);
    calls.push(`${request.method} ${url.pathname}`);
    if (url.pathname === "/api/v2/institutions")
      return page([
        {
          id: syntheticFinanceInstitution,
          name: "Instituição Sintética Open Finance",
          type: "PERSONAL",
        },
      ]);
    if (!url.pathname.startsWith("/api/v2/sandbox/")) return send({}, 500);
    if (
      request.headers["x-api-client"] !== "synthetic-polp-client" ||
      request.headers["x-api-secret"] !== "synthetic-polp-secret"
    )
      return send({}, 401);
    if (path === "consents" && request.method === "POST") {
      let text = "";
      for await (const chunk of request) text += chunk;
      const input = JSON.parse(text);
      const id = randomUUID();
      const consent = {
        id,
        institution_id: input.institution_id,
        status: "AUTHORISED",
        products: input.products,
        owner: input.cliente_user_id,
      };
      consents.set(id, consent);
      return send({ data: { ...consent, execution_status: "SUCCESS" } }, 201);
    }
    if (path === "consents" && request.method === "GET")
      return page(
        [...consents.values()].map((c) => ({ ...c, cliente_user_id: c.owner })),
      );
    const segments = path.split("/");
    const consent =
      segments[0] === "consents" ? consents.get(segments[1]!) : undefined;
    if (segments[0] === "consents" && !consent) return send({}, 404);
    if (consent && segments.length === 2) {
      if (request.method === "DELETE") {
        consent.status = "REVOKED";
        return send({ message: "Consentimento revogado." });
      }
      return send({ data: { ...consent, execution_status: "SUCCESS" } });
    }
    if (consent && segments[2] === "accounts")
      return page(
        consent.products.includes("ACCOUNT")
          ? [
              {
                id: `${consent.id}-account`,
                consent_id: consent.id,
                type: "CONTA_DEPOSITO_A_VISTA",
                currency: "BRL",
                balance: {
                  available_amount: { amount: "1234.56", currency: "BRL" },
                  update_date_time: "2026-11-01T12:00:00Z",
                },
                updated_at: "2026-11-01T12:00:00Z",
              },
            ]
          : [],
      );
    if (consent && segments[2] === "credit-cards")
      return page(
        consent.products.includes("CREDIT_CARD_ACCOUNT")
          ? [
              {
                id: `${consent.id}-card`,
                consent_id: consent.id,
                name: "Cartão Sintético",
                currency: "BRL",
              },
            ]
          : [],
      );
    if (consent && segments[2] === "funds")
      return page(
        consent.products.includes("INVESTMENTS")
          ? [
              {
                id: `${consent.id}-fund`,
                consent_id: consent.id,
                name: "Fundo Sintético Open Finance",
                balance: {
                  quota_quantity: "10.12345678",
                  reference_date: "2026-11-01",
                  gross_amount: { amount: "1012.35", currency: "BRL" },
                  quota_gross_price_value: {
                    amount: "100.00",
                    currency: "BRL",
                  },
                },
              },
            ]
          : [],
      );
    if (consent && segments.length === 3) return page([]);
    const parent = segments[1];
    const investmentOwner = [...consents.values()].find(
      (c) => parent === `${c.id}-fund`,
    );
    if (
      segments[0] === "funds" &&
      segments[2] === "transactions" &&
      investmentOwner
    )
      return page([
        {
          id: `${parent}-purchase`,
          fund_id: parent,
          type: "ENTRADA",
          transaction_type: "APLICACAO",
          transaction_conversion_date: "2026-10-01",
          transaction_quota_quantity: "10.12345678",
          transaction_quota_price: { amount: "100.00", currency: "BRL" },
          transaction_gross_value: { amount: "1012.35", currency: "BRL" },
          income_tax: { amount: "0.00", currency: "BRL" },
          financial_transaction_tax: { amount: "0.00", currency: "BRL" },
          transaction_exit_fee: { amount: "0.00", currency: "BRL" },
        },
      ]);
    const owner = [...consents.values()].find(
      (c) => parent === `${c.id}-account` || parent === `${c.id}-card`,
    );
    if (
      segments[2] === "transactions" &&
      owner &&
      owner.status === "AUTHORISED"
    ) {
      const card = segments[0] === "credit-cards";
      const second =
        !card && advanced.has(owner.id)
          ? [
              {
                id: `${parent}-next`,
                account_id: parent,
                transaction_name: "Nova compra sintética",
                transaction_date_time: "2026-11-02T12:00:00Z",
                credit_debit_type: "DEBITO",
                transaction_amount: { amount: "5.20", currency: "BRL" },
              },
            ]
          : [];
      return page([
        {
          id: `${parent}-transaction`,
          ...(card ? { credit_card_id: parent } : { account_id: parent }),
          transaction_name: "Compra sintética Open Finance",
          transaction_date_time: "2026-11-01T12:00:00Z",
          credit_debit_type: "DEBITO",
          ...(card
            ? {
                brazilian_amount: { amount: "42.10", currency: "BRL" },
                transaction_type: "PAGAMENTO",
                bill_post_date: "2026-11-01",
                bill_forecast_date: "2026-11",
              }
            : { transaction_amount: { amount: "42.10", currency: "BRL" } }),
        },
        ...second,
      ]);
    }
    return send({}, 404);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Fake provider unavailable");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    calls,
    advance: (consentId: string) => {
      advanced.add(consentId);
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
/** Test-only injection. The real adapter still constructs and validates fixed official URLs. */
export function fakePolpTransport(origin: string): typeof fetch {
  const loopback = new URL(origin);
  if (loopback.hostname !== "127.0.0.1" || loopback.protocol !== "http:")
    throw new Error("Test provider must use loopback");
  return (input, init) => {
    const url = new URL(String(input));
    if (url.origin !== "https://api.polp.com.br")
      throw new Error("Unexpected provider");
    return fetch(`${origin}${url.pathname}${url.search}`, init);
  };
}
