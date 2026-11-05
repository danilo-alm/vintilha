import type {
  ServiceFailure,
  ServiceState,
} from "@/modules/administration/application/platform";
import type { EmailErrorCode } from "../domain/policy";
import type { EmailState } from "./email";

export type { EmailState };

/** What the operator sees. No recipient, subject, body, link, tenant or owner exists in here. */
export interface EmailHistoryItem {
  id: string;
  /** Generic type, from the closed catalog of templates. */
  kind: string;
  state: EmailState;
  attempts: number;
  error: EmailErrorCode | null;
  requestedAt: string;
  updatedAt: string;
}
export interface EmailPanel {
  checkedAt: string;
  paused: boolean;
  pausedSince: string | null;
  provider: {
    state: ServiceState;
    name: string;
    failure: ServiceFailure | null;
    checkedAt: string | null;
    senderAddress: string | null;
    senderVerified: boolean | null;
    domainVerified: boolean | null;
    configuration: { name: string; present: boolean }[];
  };
  /** Over the retained history, not all time: see `emailHistoryRetentionDays`. */
  totals: {
    requested: number;
    accepted: number;
    failed: number;
    pending: number;
    retries: number;
  };
  lastAcceptedAt: string | null;
  repeatableFailures: number;
  recent: EmailHistoryItem[];
}
export type EmailCommand = "pause" | "resume" | "retryFailed";
