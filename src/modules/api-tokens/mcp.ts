import { z } from "zod";
import type { TokenScope } from "./application/tokens";

/** Read-only tools; each one states the scope it requires and validates its own arguments. */
export interface McpServices {
  accounts: { list(session: string): Promise<unknown> };
  balances: { summaries(session: string): Promise<unknown> };
  ledger: { query(session: string, input: unknown): Promise<unknown> };
  cards: { overview(session: string): Promise<unknown> };
  planning: {
    budgets(session: string, input: unknown): Promise<unknown>;
    agenda(session: string, input: unknown): Promise<unknown>;
  };
  investments: {
    netWorth(session: string): Promise<unknown>;
    portfolio(session: string, input: unknown): Promise<unknown>;
  };
}
const day = { type: "string", description: "YYYY-MM-DD" };
const tools: {
  name: string;
  description: string;
  scope: TokenScope;
  inputSchema: Record<string, unknown>;
  run(
    services: McpServices,
    session: string,
    args: Record<string, unknown>,
  ): Promise<unknown>;
}[] = [
  {
    name: "list_accounts",
    description:
      "Lists the user's accounts with their institution, type and currency.",
    scope: "accounts",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    run: (s, session) => s.accounts.list(session),
  },
  {
    name: "account_balances",
    description:
      "Calculated balance of each account. A null balance means there is no reference yet; it is not zero.",
    scope: "accounts",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    run: (s, session) => s.balances.summaries(session),
  },
  {
    name: "query_transactions",
    description:
      "Movements and totals of a period. Totals count only posted movements; transfers are neither income nor expense.",
    scope: "ledger",
    inputSchema: {
      type: "object",
      properties: {
        from: day,
        to: day,
        q: { type: "string" },
        accountId: { type: "string" },
        categoryId: { type: "string" },
      },
      additionalProperties: false,
    },
    run: (s, session, args) => s.ledger.query(session, args),
  },
  {
    name: "card_invoices",
    description:
      "Open and pending invoices of each card, with the local limit estimate.",
    scope: "cards",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    run: (s, session) => s.cards.overview(session),
  },
  {
    name: "budgets",
    description:
      "Budgets of a month: limit, realized, committed and available.",
    scope: "planning",
    inputSchema: {
      type: "object",
      properties: { month: { type: "string", description: "YYYY-MM" } },
      additionalProperties: false,
    },
    run: (s, session, args) => s.planning.budgets(session, args),
  },
  {
    name: "agenda",
    description: "Upcoming bills, income, invoice dates and goal deadlines.",
    scope: "planning",
    inputSchema: {
      type: "object",
      properties: { from: day, to: day },
      additionalProperties: false,
    },
    run: (s, session, args) => s.planning.agenda(session, args),
  },
  {
    name: "net_worth",
    description:
      "Net worth composition, with what is limited by missing quotes or references.",
    scope: "investments",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    run: (s, session) => s.investments.netWorth(session),
  },
  {
    name: "portfolio",
    description:
      "Investment positions on a date, valued by the latest known quote.",
    scope: "investments",
    inputSchema: {
      type: "object",
      properties: { date: day },
      additionalProperties: false,
    },
    run: (s, session, args) => s.investments.portfolio(session, args),
  },
];
const requestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]).nullable().optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});
export const mcpProtocolVersion = "2025-06-18";
const failure = (id: unknown, code: number, message: string) => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});
/**
 * Minimal Streamable HTTP server: JSON responses, no session and no server-initiated messages. The
 * same permissions as the API apply, and nothing here can write.
 */
export async function handleMcp(
  body: unknown,
  services: McpServices,
  session: string,
  scopes: readonly TokenScope[],
) {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return failure(null, -32600, "Invalid request");
  const { id, method, params } = parsed.data;
  // Notifications carry no id and receive no response.
  if (id === undefined) return null;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  switch (method) {
    case "initialize":
      return ok({
        protocolVersion: mcpProtocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "vintilha", version: "0.1.0" },
        instructions:
          "Read-only access to one user's finances. Every number comes from the application's own calculations. A null value means unknown, not zero.",
      });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({
        tools: tools
          .filter((tool) => scopes.includes(tool.scope))
          .map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          })),
      });
    case "tools/call": {
      const tool = tools.find((item) => item.name === params?.name);
      if (!tool || !scopes.includes(tool.scope))
        return failure(id, -32602, "Unknown tool");
      try {
        const result = await tool.run(
          services,
          session,
          (params?.arguments as Record<string, unknown>) ?? {},
        );
        return ok({
          content: [{ type: "text", text: JSON.stringify(result) }],
          isError: false,
        });
      } catch {
        return ok({
          content: [
            { type: "text", text: "The request could not be completed." },
          ],
          isError: true,
        });
      }
    }
    default:
      return failure(id, -32601, "Method not found");
  }
}
