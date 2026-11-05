import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  KeyRound,
  ShieldAlert,
  UserRoundCog,
  type LucideIcon,
} from "lucide-react";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import {
  auditCategory,
  type AuditCategory,
  type AuditEvent,
} from "../domain/audit";

export const categoryLook: Record<
  AuditCategory,
  { icon: LucideIcon; tone: Tone }
> = {
  accounts: { icon: UserRoundCog, tone: "primary" },
  security: { icon: ShieldAlert, tone: "rose" },
  access: { icon: KeyRound, tone: "teal" },
};

/** A person in a sentence. A deleted account keeps only its identifier, as the trail does. */
function PersonReference({
  id,
  name,
  administratorId,
  children,
}: {
  id: string;
  name: string | null;
  administratorId: string;
  children: ReactNode;
}) {
  const t = useTranslations("Administration");
  if (name === null)
    return (
      <span className="font-medium text-muted-foreground">
        {children}{" "}
        <span aria-hidden="true" className="font-mono text-xs font-normal">
          #{id.slice(0, 8)}
        </span>
        <span className="sr-only">{t("auditIdentifier", { id })}</span>
      </span>
    );
  // The administrator has no account page: only participants are managed here.
  if (id === administratorId)
    return <span className="font-medium">{children}</span>;
  return (
    <Link
      href={`/admin/users/${id}`}
      className="relative z-0 font-medium [overflow-wrap:anywhere] hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {children}
    </Link>
  );
}

export function AuditSentence({
  event,
  administratorId,
}: {
  event: AuditEvent;
  administratorId: string;
}) {
  const t = useTranslations("Administration");
  const deleted = t("deletedAccount");
  const values = {
    actor: event.actorName ?? deleted,
    target: event.targetName ?? deleted,
    actorRef: (chunks: ReactNode) => (
      <PersonReference
        id={event.actorId}
        name={event.actorName}
        administratorId={administratorId}
      >
        {chunks}
      </PersonReference>
    ),
    targetRef: (chunks: ReactNode) => (
      <PersonReference
        id={event.targetId}
        name={event.targetName}
        administratorId={administratorId}
      >
        {chunks}
      </PersonReference>
    ),
  };
  // Only the operational provisioning creates an account with itself as the actor.
  return event.action === "participant.created" &&
    event.actorId === event.targetId
    ? t.rich("sentences.participant.created_self", values)
    : t.rich(`sentences.${event.action}`, values);
}

function EventRow({
  event,
  administratorId,
  time,
}: {
  event: AuditEvent;
  administratorId: string;
  time: string;
}) {
  const t = useTranslations("Administration");
  const category = auditCategory(event.action);
  return (
    <li className="flex items-start gap-2.5 px-4 py-2.5">
      <IconTile
        icon={categoryLook[category].icon}
        tone={categoryLook[category].tone}
        size="sm"
      />
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
        <p className="min-w-0 flex-[1_1_14rem] text-[13px] leading-5 [overflow-wrap:anywhere]">
          <span className="sr-only">
            {t(`categories.${category}`)}
            {": "}
          </span>
          <AuditSentence event={event} administratorId={administratorId} />
        </p>
        <time
          dateTime={event.occurredAt}
          className="shrink-0 text-xs leading-5 text-muted-foreground tabular-nums"
        >
          {time}
        </time>
      </div>
    </li>
  );
}

/** Newest first, as given. `grouped` adds day headings; otherwise each row carries its own date. */
export function AuditTimeline({
  events,
  administratorId,
  grouped = false,
}: {
  events: readonly AuditEvent[];
  administratorId: string;
  grouped?: boolean;
}) {
  const format = useFormatter();
  if (!grouped)
    return (
      <ol className="divide-y divide-divider">
        {events.map((event) => (
          <EventRow
            key={event.id}
            event={event}
            administratorId={administratorId}
            time={format.dateTime(new Date(event.occurredAt), {
              dateStyle: "short",
              timeStyle: "short",
            })}
          />
        ))}
      </ol>
    );
  const days = new Map<string, AuditEvent[]>();
  for (const event of events) {
    const day = format.dateTime(new Date(event.occurredAt), {
      dateStyle: "full",
    });
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  return (
    <div className="divide-y divide-divider">
      {[...days].map(([day, items]) => (
        <section key={day} aria-label={day}>
          <h2 className="bg-subtle/50 px-4 py-1.5 text-xs leading-4 font-semibold text-muted-foreground first-letter:uppercase">
            {day}
          </h2>
          <ol className="divide-y divide-divider">
            {items.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                administratorId={administratorId}
                time={format.dateTime(new Date(event.occurredAt), {
                  timeStyle: "short",
                })}
              />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
