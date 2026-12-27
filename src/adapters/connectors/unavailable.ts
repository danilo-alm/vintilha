import { ApplicationFailure } from "@/modules/access/application/access";
import type {
  Connectors,
  EmailConnector,
  MarketDataConnector,
} from "@/modules/connectors/ports";

const unavailable = async (): Promise<never> => {
  throw new ApplicationFailure("serviceUnavailable");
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
export const unavailableConnectors: Connectors = {
  marketData,
};

/** Used when e-mail is off or misconfigured: it says so, and nothing can be sent through it. */
export const unconfiguredEmail: EmailConnector = {
  id: "email",
  configured: false,
  status: async () => ({ available: false, reason: "not-configured" }),
  sender: async () => null,
  send: unavailable,
};
