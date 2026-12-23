import { useFormatter, useTranslations } from "next-intl";
import {
  CircleCheck,
  CircleAlert,
  CircleHelp,
  CircleX,
  Clock,
  Inbox,
  LoaderCircle,
  RotateCw,
} from "lucide-react";
import { type IconComponent } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { HelpPopover } from "@/components/ui/help-popover";
import type { Tone } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { TableFrame } from "@/components/ui/table-frame";
import { cn } from "@/lib/utils";
import type {
  EmailHistoryItem,
  EmailPanel,
  EmailState,
} from "@/modules/email/application/panel";
import { emailHistoryRetentionDays } from "@/modules/email/domain/policy";
import {
  emailTemplates,
  type EmailTemplateId,
} from "@/modules/email/domain/templates";
import {
  ServiceConfiguration,
  ServiceIcon,
  ServiceStateBadge,
} from "./service-card";

const verificationLook = {
  verified: { icon: CircleCheck, tone: "success" },
  notVerified: { icon: CircleAlert, tone: "warning" },
  // Not a reading at all: it must look like neither of the other two.
  unknown: { icon: CircleHelp, tone: "neutral" },
} satisfies Record<string, { icon: IconComponent; tone: Tone }>;

function Verification({ value }: { value: boolean | null }) {
  const t = useTranslations("Administration.emailPanel");
  const key = value === null ? "unknown" : value ? "verified" : "notVerified";
  const { icon: Icon, tone } = verificationLook[key];
  return (
    <Badge tone={tone}>
      <Icon aria-hidden="true" />
      {t(`verification.${key}`)}
    </Badge>
  );
}

export function EmailProviderPanel({
  provider,
}: {
  provider: EmailPanel["provider"];
}) {
  const admin = useTranslations("Administration");
  const t = useTranslations("Administration.emailPanel");
  const format = useFormatter();
  return (
    <section aria-labelledby="email-provider" className="min-w-0">
      <Card className="flex h-full min-w-0 flex-col gap-3 p-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <ServiceIcon id="email" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2
                id="email-provider"
                className="min-w-0 text-sm leading-5 font-semibold break-words"
              >
                {provider.name}
              </h2>
              <ServiceStateBadge state={provider.state} />
              <HelpPopover label={t("providerRole")}>
                {t("providerHelp")}
              </HelpPopover>
            </div>
            <p className="text-xs leading-4 text-muted-foreground">
              {provider.checkedAt
                ? t("providerCheckedAt", {
                    date: format.dateTime(new Date(provider.checkedAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  })
                : t("providerNeverChecked")}
            </p>
          </div>
        </div>
        {provider.failure && (
          <Notice tone="danger" role="note">
            {admin(`serviceFailures.${provider.failure}`)}
          </Notice>
        )}
        <StatGrid className="grid-cols-2">
          <Stat label={t("sender")} className="col-span-2">
            {provider.senderAddress ? (
              <span className="[overflow-wrap:anywhere]">
                {provider.senderAddress}
              </span>
            ) : (
              <span className="font-normal text-muted-foreground">
                {t("senderMissing")}
              </span>
            )}
          </Stat>
          <Stat label={t("senderVerification")}>
            <Verification value={provider.senderVerified} />
          </Stat>
          <Stat label={t("domainVerification")}>
            <Verification value={provider.domainVerified} />
          </Stat>
        </StatGrid>
        <ServiceConfiguration
          name={admin("services.email.name")}
          variables={provider.configuration}
        />
      </Card>
    </section>
  );
}

export function EmailActivityStats({
  totals,
  lastAcceptedAt,
}: Pick<EmailPanel, "totals" | "lastAcceptedAt">) {
  const t = useTranslations("Administration.emailPanel");
  const format = useFormatter();
  return (
    <StatGrid className="grid-cols-2 sm:grid-cols-3">
      <Stat emphasis label={t("requested")}>
        {format.number(totals.requested)}
      </Stat>
      <Stat emphasis label={t("accepted")}>
        {format.number(totals.accepted)}
      </Stat>
      <Stat emphasis label={t("failed")}>
        <span className={cn(totals.failed > 0 && "text-danger")}>
          {format.number(totals.failed)}
        </span>
      </Stat>
      <Stat emphasis label={t("pending")}>
        {format.number(totals.pending)}
      </Stat>
      <Stat emphasis label={t("retries")}>
        {format.number(totals.retries)}
      </Stat>
      <Stat label={t("lastAccepted")}>
        {lastAcceptedAt ? (
          format.dateTime(new Date(lastAcceptedAt), {
            dateStyle: "short",
            timeStyle: "short",
          })
        ) : (
          <span className="font-normal text-muted-foreground">
            {t("lastAcceptedNone")}
          </span>
        )}
      </Stat>
    </StatGrid>
  );
}

const stateLook: Record<EmailState, { icon: IconComponent; tone: Tone }> = {
  queued: { icon: Clock, tone: "neutral" },
  sending: { icon: LoaderCircle, tone: "info" },
  retrying: { icon: RotateCw, tone: "warning" },
  accepted: { icon: CircleCheck, tone: "success" },
  failed: { icon: CircleX, tone: "danger" },
};

export function EmailStateBadge({ state }: { state: EmailState }) {
  const t = useTranslations("Administration.emailPanel");
  const { icon: Icon, tone } = stateLook[state];
  return (
    <Badge tone={tone}>
      <Icon aria-hidden="true" />
      {t(`states.${state}`)}
    </Badge>
  );
}

/**
 * A table from `sm` up. On a phone each row becomes two lines, time and state, then type and
 * attempts, with the error below only when there is one: nothing scrolls and no empty label shows.
 */
export function EmailHistory({
  items,
  total,
}: {
  items: EmailHistoryItem[];
  total: number;
}) {
  const t = useTranslations("Administration.emailPanel");
  const format = useFormatter();
  const shown =
    items.length > 0 && items.length < total ? (
      <span className="text-xs leading-4 text-muted-foreground tabular-nums">
        {t("historyShown", { shown: items.length, total })}
      </span>
    ) : undefined;
  return (
    <Section
      title={t("historyTitle")}
      description={t("historyHelp", { days: emailHistoryRetentionDays })}
      actions={shown}
      className="mt-5"
    >
      {items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          heading="h3"
          title={t("historyEmptyTitle")}
          description={t("historyEmptyDescription")}
        />
      ) : (
        <Card className="overflow-hidden">
          <TableFrame label={t("historyTable")}>
            <table className="data-table max-sm:block">
              <thead className="max-sm:sr-only">
                <tr>
                  <th scope="col">{t("columnRequestedAt")}</th>
                  <th scope="col">{t("columnKind")}</th>
                  <th scope="col">{t("columnState")}</th>
                  <th scope="col" className="num">
                    {t("columnAttempts")}
                  </th>
                  <th scope="col">{t("columnError")}</th>
                </tr>
              </thead>
              <tbody className="max-sm:block">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-1 max-sm:border-t max-sm:border-divider max-sm:px-4 max-sm:py-2.5 max-sm:first:border-t-0"
                  >
                    <th
                      scope="row"
                      className="whitespace-nowrap tabular-nums max-sm:border-0! max-sm:p-0!"
                    >
                      <time dateTime={item.requestedAt}>
                        {format.dateTime(new Date(item.requestedAt), {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </time>
                    </th>
                    <td className="text-muted-foreground max-sm:order-1 max-sm:border-0! max-sm:p-0! max-sm:text-xs">
                      {Object.hasOwn(emailTemplates, item.kind)
                        ? t(`kinds.${item.kind as EmailTemplateId}`)
                        : t("unknownKind")}
                    </td>
                    <td className="max-sm:justify-self-end max-sm:border-0! max-sm:p-0!">
                      <EmailStateBadge state={item.state} />
                    </td>
                    <td className="num text-muted-foreground max-sm:order-2 max-sm:border-0! max-sm:p-0! max-sm:text-xs">
                      <span className="sm:hidden">
                        {t("attempts", { count: item.attempts })}
                      </span>
                      <span className="max-sm:hidden">
                        {format.number(item.attempts)}
                      </span>
                    </td>
                    <td
                      className={cn(
                        "max-sm:order-3 max-sm:col-span-2 max-sm:border-0! max-sm:p-0! max-sm:text-xs",
                        !item.error && "max-sm:hidden",
                      )}
                    >
                      {item.error ? (
                        t(`emailErrors.${item.error}`)
                      ) : (
                        <>
                          <span
                            aria-hidden="true"
                            className="text-muted-foreground"
                          >
                            —
                          </span>
                          <span className="sr-only">{t("noError")}</span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        </Card>
      )}
    </Section>
  );
}
