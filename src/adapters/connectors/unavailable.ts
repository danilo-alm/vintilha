import { ApplicationFailure } from "@/modules/access/application/access";
import type {
  AiConnector,
  ConnectorStatus,
  Connectors,
  EmailConnector,
  MarketDataConnector,
  OpenFinanceConnector,
} from "@/modules/connectors/ports";

const status = async (): Promise<ConnectorStatus> => ({
  available: false,
  reason: "not-implemented",
});
const unavailable = async (): Promise<never> => {
  throw new ApplicationFailure("serviceUnavailable");
};

/** The only adapters until the provider implementations are written; never fakes a response. */
const openFinance: OpenFinanceConnector = {
  id: "open-finance",
  status,
  configured: false,
  provider: "polp",
  linkage: "consent",
  mode: "sandbox",
  institutions: unavailable,
  createConsent: unavailable,
  consent: unavailable,
  findConsent: unavailable,
  resources: unavailable,
  transactions: unavailable,
  revoke: unavailable,
};
/** Used when no provider is configured: the screens say so and nothing is looked up. */
const marketData: MarketDataConnector = {
  id: "market-data",
  source: "none",
  configured: false,
  status: async () => ({ available: false, reason: "not-configured" }),
  quote: unavailable,
  dailyHistory: unavailable,
  events: unavailable,
};
const ai: AiConnector = {
  id: "ai",
  status,
  suggestCategories: unavailable,
  answer: unavailable,
  insights: unavailable,
  usage: unavailable,
};
export const unavailableConnectors: Connectors = {
  openFinance,
  marketData,
  ai,
};

/** Used when e-mail is off or misconfigured: it says so, and nothing can be sent through it. */
export const unconfiguredEmail: EmailConnector = {
  id: "email",
  configured: false,
  status: async () => ({ available: false, reason: "not-configured" }),
  sender: async () => null,
  send: unavailable,
};
