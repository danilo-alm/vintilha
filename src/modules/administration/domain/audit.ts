/** Closed vocabulary of the audit trail. Free payloads, secrets and financial content never enter it. */
export const auditActions = [
  "administrator.provisioned",
  "participant.created",
  "participant.updated",
  "participant.blocked",
  "participant.reactivated",
  "participant.password_reset",
  "participant.sessions_revoked",
  "participant.deleted",
  "password.changed",
  "session.started",
  "email.paused",
  "email.resumed",
  "email.retried",
] as const;
export type AuditAction = (typeof auditActions)[number];

export const auditCategories = ["accounts", "security", "access"] as const;
export type AuditCategory = (typeof auditCategories)[number];

const categoryOf: Record<AuditAction, AuditCategory> = {
  "administrator.provisioned": "accounts",
  "participant.created": "accounts",
  "participant.updated": "accounts",
  "participant.deleted": "accounts",
  "participant.blocked": "security",
  "participant.reactivated": "security",
  "participant.password_reset": "security",
  "participant.sessions_revoked": "security",
  "password.changed": "access",
  "session.started": "access",
  // Operator decisions about the platform: reviewed along with the other sensitive actions.
  "email.paused": "security",
  "email.resumed": "security",
  "email.retried": "security",
};
export const auditCategory = (action: AuditAction) => categoryOf[action];
export const actionsIn = (category: AuditCategory) =>
  auditActions.filter((action) => categoryOf[action] === category);

export interface AuditEvent {
  id: string;
  actorId: string;
  targetId: string;
  action: AuditAction;
  occurredAt: string;
  /** Resolved while the account exists. Null after its deletion: the trail keeps only the id. */
  actorName: string | null;
  targetName: string | null;
}

/** One line per event; every value is an enumeration, an identifier or a date, so none can inject. */
export function auditCsv(events: readonly AuditEvent[]) {
  return [
    "occurred_at,action,category,actor_id,target_id",
    ...events.map((event) =>
      [
        event.occurredAt,
        event.action,
        auditCategory(event.action),
        event.actorId,
        event.targetId,
      ].join(","),
    ),
  ].join("\r\n");
}
