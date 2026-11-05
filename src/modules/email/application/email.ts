import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import {
  EmailDeliveryFailure,
  type ConnectorStatus,
  type EmailConnector,
  type EmailFailureCode,
  type EmailSenderStatus,
} from "@/modules/connectors/ports";
import { decideAfterFailure, type EmailErrorCode } from "../domain/policy";
import {
  emailContent,
  emailRequest,
  type EmailRenderer,
  type EmailTemplateId,
} from "../domain/templates";

export type EmailState =
  "queued" | "sending" | "retrying" | "accepted" | "failed";
export interface EmailClaim {
  id: string;
  /** Only the attempt that holds this id may record a result. */
  attemptId: string;
  attempts: number;
  /** An earlier attempt may have reached the provider. */
  ambiguous: boolean;
  /** Decrypted JSON. Lives only in memory, for the duration of the attempt. */
  content: string;
}
/** Repository of one space's messages. Each call is its own authorized unit of work. */
export interface EmailOutbox {
  enqueue(
    context: AccessContext,
    message: {
      kind: EmailTemplateId;
      idempotencyKey: string;
      content: string;
    },
  ): Promise<{ id: string; state: EmailState; created: boolean }>;
  claim(context: AccessContext, id: string): Promise<EmailClaim | null>;
  accept(
    context: AccessContext,
    claim: EmailClaim,
    providerMessageId: string | null,
  ): Promise<void>;
  retry(
    context: AccessContext,
    claim: EmailClaim,
    outcome: {
      code: EmailErrorCode;
      delaySeconds: number;
      ambiguous: boolean;
    },
  ): Promise<void>;
  fail(
    context: AccessContext,
    claim: EmailClaim,
    outcome: { code: EmailErrorCode; retryable: boolean },
  ): Promise<void>;
}

/**
 * How a future flow asks for an e-mail: authorizes in the space, then persists. It knows no
 * provider and sends nothing, and no flow calls it yet. It works when the provider is not
 * configured too: the message waits, within the pending limit, and the panel shows it waiting.
 */
export class TransactionalEmails {
  constructor(
    private readonly access: IdentityAccess,
    private readonly outbox: EmailOutbox,
  ) {}
  async request(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "email:write");
    const parsed = emailRequest.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { idempotencyKey, ...content } = parsed.data;
    return this.outbox.enqueue(context, {
      kind: content.template,
      idempotencyKey,
      content: JSON.stringify(content),
    });
  }
}

export type DeliveryOutcome =
  "accepted" | "retrying" | "failed" | "held" | "skipped";
/** One attempt at one message, in the worker. Outcomes go to the outbox, never to a log. */
export class EmailDelivery {
  constructor(
    private readonly access: IdentityAccess,
    private readonly outbox: EmailOutbox,
    private readonly connector: EmailConnector,
    private readonly render: EmailRenderer,
  ) {}
  async deliver(id: string): Promise<DeliveryOutcome> {
    if (!this.connector.configured) return "held";
    const context = await this.access.authorize(undefined, "email:write");
    const claim = await this.outbox.claim(context, id);
    if (!claim) return "skipped";
    let message;
    try {
      const content = emailContent.parse(JSON.parse(claim.content));
      message = {
        reference: claim.id,
        category: content.template,
        to: { address: content.to.address, name: content.to.name },
        ...this.render(content),
      };
    } catch {
      // Retrying cannot repair it. Not sent, so nothing is ambiguous, and nothing to repeat either.
      await this.outbox.fail(context, claim, {
        code: "content-unreadable",
        retryable: false,
      });
      return "failed";
    }
    let providerMessageId: string | null;
    try {
      ({ providerMessageId } = await this.connector.send(message));
    } catch (error) {
      return this.record(context, claim, error);
    }
    // Outside the try: a failed commit is not a provider failure. The job fails, the lease expires
    // and the next claim marks the attempt ambiguous. Documented at-least-once window.
    await this.outbox.accept(context, claim, providerMessageId);
    return "accepted";
  }
  private async record(
    context: AccessContext,
    claim: EmailClaim,
    error: unknown,
  ): Promise<DeliveryOutcome> {
    // An unknown error may have happened after the provider took the message.
    const code: EmailFailureCode =
      error instanceof EmailDeliveryFailure ? error.code : "network";
    const retryAfter =
      error instanceof EmailDeliveryFailure ? error.retryAfterSeconds : null;
    const decision = decideAfterFailure(code, claim, retryAfter);
    if (decision.action === "retry") {
      await this.outbox.retry(context, claim, {
        code,
        delaySeconds: decision.delaySeconds,
        ambiguous: decision.ambiguous,
      });
      return "retrying";
    }
    await this.outbox.fail(context, claim, {
      code,
      retryable: decision.retryable,
    });
    return "failed";
  }
}

export interface EmailProviderReport {
  provider: string;
  state: "operational" | "not-configured" | "failed";
  sender: EmailSenderStatus | null;
  /** Names and presence only. */
  configuration: { name: string; present: boolean }[];
}
export interface DueEmail extends AccessContext {
  id: string;
  attempts: number;
}
/** Cross-space work with operational metadata only: never opens a message's content. */
export interface EmailOperations {
  publish(report: EmailProviderReport): Promise<void>;
  /** Expires, closes and purges what the retention limits say, in bounded batches. */
  sweep(): Promise<void>;
  /** Empty while the queue is paused. */
  due(): Promise<DueEmail[]>;
}
const providerCheckInterval = 5 * 60_000;
const reportState = (status: ConnectorStatus): EmailProviderReport["state"] =>
  status.available
    ? "operational"
    : status.reason === "provider-error"
      ? "failed"
      : "not-configured";
/** One round of the worker's discovery. The outbox is the source of work, as with report files. */
export class EmailDispatch {
  private checkedAt: number | null = null;
  private state: EmailProviderReport["state"] = "not-configured";
  constructor(
    private readonly connector: EmailConnector,
    private readonly operations: EmailOperations,
    private readonly enqueue: (message: DueEmail) => Promise<void>,
    private readonly details: Pick<
      EmailProviderReport,
      "provider" | "configuration"
    >,
    private readonly now: () => number = () => Date.now(),
  ) {}
  private async report() {
    if (
      this.checkedAt !== null &&
      this.now() - this.checkedAt < providerCheckInterval
    )
      return;
    const status = await this.connector.status();
    this.state = reportState(status);
    await this.operations.publish({
      ...this.details,
      state: this.state,
      sender: status.available ? await this.connector.sender() : null,
    });
    this.checkedAt = this.now();
  }
  async run() {
    await this.report();
    await this.operations.sweep();
    // A failed check does not stop delivery: the attempt itself will tell what is wrong.
    if (this.state === "not-configured") return;
    for (const message of await this.operations.due())
      await this.enqueue(message);
  }
}
