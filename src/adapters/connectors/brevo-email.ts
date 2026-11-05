import {
  EmailDeliveryFailure,
  type ConnectorStatus,
  type EmailConnector,
  type EmailFailureCode,
  type OutboundEmail,
} from "@/modules/connectors/ports";

/**
 * REST API v3, without an SDK: only documented fields of the few endpoints used. Payloads, status
 * codes and field names stop here. Consulted on 05/11/2026; see docs/email-transacional.md.
 */
export interface BrevoConfiguration {
  apiKey: string;
  baseUrl: string;
  sender: { address: string; name: string };
  replyTo: string | null;
}
type Fetcher = typeof fetch;
const nameLimit = 70;
const accountCodes = new Set([
  "not_enough_credits",
  "account_under_validation",
]);
const authenticationCodes = new Set(["unauthorized", "permission_denied"]);

function failureCode(status: number, code: unknown): EmailFailureCode {
  if (status === 429) return "rate-limited";
  if (status >= 500) return "provider-unavailable";
  if (status === 401 || status === 403) return "authentication";
  if (status === 402) return "account-blocked";
  // The reference lists credit, permission and duplicate failures under 400 as well.
  if (typeof code === "string") {
    if (accountCodes.has(code)) return "account-blocked";
    if (authenticationCodes.has(code)) return "authentication";
    if (code === "duplicate_request") return "duplicate-request";
  }
  return "invalid-request";
}
/** Relative wait in seconds. Brevo does not document a Retry-After for this API. */
function resetSeconds(headers: Headers) {
  const value = headers.get("x-sib-ratelimit-reset");
  if (!value || !/^\d+$/u.test(value)) return null;
  const seconds = Number(value);
  return seconds > 0 ? Math.min(seconds, 3600) : null;
}
const bodyOf = async (response: Response) => {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
};

export class BrevoEmailConnector implements EmailConnector {
  readonly id = "email" as const;
  readonly configured = true;
  constructor(
    private readonly config: BrevoConfiguration,
    private readonly fetcher: Fetcher = fetch,
    private readonly timeoutMs = 15000,
  ) {}
  private request(path: string, init: RequestInit = {}) {
    return this.fetcher(`${this.config.baseUrl}${path}`, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        accept: "application/json",
        "api-key": this.config.apiKey,
        ...init.headers,
      },
    });
  }
  async status(): Promise<ConnectorStatus> {
    try {
      const response = await this.request("/senders");
      return response.ok
        ? { available: true }
        : { available: false, reason: "provider-error" };
    } catch {
      return { available: false, reason: "provider-error" };
    }
  }
  private async senderVerified() {
    try {
      const response = await this.request("/senders");
      if (!response.ok) return null;
      const { senders } = await bodyOf(response);
      if (!Array.isArray(senders)) return null;
      return senders.some(
        (sender) =>
          String(sender?.email).toLowerCase() === this.config.sender.address &&
          sender?.active === true,
      );
    } catch {
      return null;
    }
  }
  private async domainVerified() {
    try {
      const response = await this.request("/senders/domains");
      if (!response.ok) return null;
      const { domains, total_pages: pages } = await bodyOf(response);
      if (!Array.isArray(domains)) return null;
      const name = this.config.sender.address.split("@")[1];
      const found = domains.find(
        (domain) => String(domain?.domain_name).toLowerCase() === name,
      );
      if (found) return found.authenticated === true && found.verified === true;
      // Absent from the first page of several says nothing about the others.
      return typeof pages === "number" && pages > 1 ? null : false;
    } catch {
      return null;
    }
  }
  async sender() {
    const [senderVerified, domainVerified] = await Promise.all([
      this.senderVerified(),
      this.domainVerified(),
    ]);
    return {
      address: this.config.sender.address,
      senderVerified,
      domainVerified,
    };
  }
  async send(message: OutboundEmail) {
    const name = message.to.name;
    const usableName = name && name.length <= nameLimit ? { name } : {};
    let response: Response;
    try {
      response = await this.request("/smtp/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sender: {
            email: this.config.sender.address,
            name: this.config.sender.name,
          },
          to: [{ email: message.to.address, ...usableName }],
          ...(this.config.replyTo
            ? { replyTo: { email: this.config.replyTo } }
            : {}),
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
          tags: [message.category],
          // Appears in the reference's example, with no documented semantics: never relied upon.
          headers: { IdempotencyKey: message.reference },
        }),
      });
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      throw new EmailDeliveryFailure(timedOut ? "timeout" : "network");
    }
    if (response.ok) {
      const { messageId } = await bodyOf(response);
      return {
        providerMessageId: typeof messageId === "string" ? messageId : null,
      };
    }
    const { code } = await bodyOf(response);
    throw new EmailDeliveryFailure(
      failureCode(response.status, code),
      response.status === 429 ? resetSeconds(response.headers) : null,
    );
  }
}
