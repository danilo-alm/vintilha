const get = (summary: string, scope: string, parameters: object[] = []) => ({
  get: {
    summary,
    description: `Requires the \`${scope}\` scope.`,
    parameters,
    security: [{ bearer: [] }],
    responses: {
      "200": { description: "`{ data: ... }`" },
      "401": { description: "Missing, invalid, expired or revoked token" },
      "403": { description: "Token without this scope" },
    },
  },
});
const query = (name: string, description: string) => ({
  name,
  in: "query",
  required: false,
  schema: { type: "string" },
  description,
});
const period = [
  query("from", "First day, YYYY-MM-DD"),
  query("to", "Last day, YYYY-MM-DD"),
];
/** Read-only contract (RF-30). Money is always an exact decimal string; null means unknown. */
export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Vintilha API",
    version: "1",
    description:
      "Read-only access to one user's own data. Amounts are decimal strings in the stated currency. A null value means the application does not know it, and is never zero.",
  },
  components: {
    securitySchemes: {
      bearer: { type: "http", scheme: "bearer" },
    },
  },
  paths: {
    "/api/v1/accounts": get("Accounts", "accounts"),
    "/api/v1/balances": get("Calculated balances", "accounts"),
    "/api/v1/transactions": get("Movements and totals", "ledger", [
      ...period,
      query("q", "Text search"),
      query("accountId", "One account"),
      query("categoryId", "One category"),
      query("kind", "income, expense, transfer, adjustment or reimbursement"),
      query("status", "posted or pending"),
    ]),
    "/api/v1/categories": get("Categories and tags", "ledger"),
    "/api/v1/cards": get("Cards and pending invoices", "cards"),
    "/api/v1/budgets": get("Budgets of a month", "planning", [
      query("month", "YYYY-MM"),
    ]),
    "/api/v1/agenda": get("Upcoming bills and income", "planning", period),
    "/api/v1/net-worth": get("Net worth composition", "investments"),
    "/api/v1/portfolio": get("Investment positions", "investments", [
      query("date", "YYYY-MM-DD"),
    ]),
  },
} as const;
