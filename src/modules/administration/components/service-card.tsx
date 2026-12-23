import { useTranslations } from "next-intl";
import {
  Check,
  CircleAlert,
  CircleCheck,
  Construction,
  Database,
  HardDrive,
  KeyRound,
  ListChecks,
  Mail,
  Minus,
  Settings2,
} from "lucide-react";
import {
  AccountsIcon,
  AssistantIcon,
  InvestmentsIcon,
  type IconComponent,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import type {
  ServiceCheck,
  ServiceId,
  ServiceState,
} from "../application/platform";

const stateLook: Record<ServiceState, { icon: IconComponent; tone: Tone }> = {
  operational: { icon: CircleCheck, tone: "success" },
  unavailable: { icon: CircleAlert, tone: "danger" },
  notConfigured: { icon: Settings2, tone: "warning" },
  // Work still ahead, not a failure: it must not read as one.
  notImplemented: { icon: Construction, tone: "neutral" },
};
const serviceIcons: Record<ServiceId, IconComponent> = {
  database: Database,
  "object-storage": HardDrive,
  "key-provider": KeyRound,
  "job-queue": ListChecks,
  "open-finance": AccountsIcon,
  "market-data": InvestmentsIcon,
  ai: AssistantIcon,
  email: Mail,
};

export function ServiceStateBadge({ state }: { state: ServiceState }) {
  const t = useTranslations("Administration");
  const { icon: Icon, tone } = stateLook[state];
  return (
    <Badge tone={tone}>
      <Icon aria-hidden="true" />
      {t(`serviceStates.${state}`)}
    </Badge>
  );
}

export function ServiceIcon({ id }: { id: ServiceId }) {
  return <IconTile icon={serviceIcons[id]} size="sm" />;
}

/** Names of the variables and whether each is set. Their values never leave the server. */
export function ServiceConfiguration({
  name,
  variables,
}: {
  name: string;
  variables: ServiceCheck["configuration"];
}) {
  const t = useTranslations("Administration");
  if (variables.length === 0) return null;
  return (
    <ul
      aria-label={t("configurationOf", { name })}
      className="mt-auto space-y-1 border-t border-divider pt-2"
    >
      {variables.map(({ name: variable, present }) => (
        <li
          key={variable}
          className="flex items-start justify-between gap-2 text-xs leading-4"
        >
          <code className="min-w-0 font-mono text-xs leading-4 break-all">
            {variable}
          </code>
          <span
            className={
              present
                ? "flex shrink-0 items-center gap-1 text-success"
                : "flex shrink-0 items-center gap-1 text-muted-foreground"
            }
          >
            {present ? (
              <Check aria-hidden="true" className="size-3" />
            ) : (
              <Minus aria-hidden="true" className="size-3" />
            )}
            {t(present ? "variableSet" : "variableMissing")}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ServiceCard({ service }: { service: ServiceCheck }) {
  const t = useTranslations("Administration");
  const name = t(`services.${service.id}.name`);
  return (
    <Card className="flex h-full min-w-0 flex-col gap-2.5 p-3.5">
      <div className="flex min-w-0 items-start gap-2.5">
        <ServiceIcon id={service.id} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 text-sm leading-5 font-semibold">{name}</h3>
            <ServiceStateBadge state={service.state} />
          </div>
          <p className="text-xs leading-4 text-muted-foreground">
            {service.provider}
            {service.latencyMs !== null && (
              <>
                {" · "}
                <span className="tabular-nums">
                  {t("latency", { ms: service.latencyMs })}
                </span>
              </>
            )}
          </p>
        </div>
      </div>
      <p className="text-[13px] leading-5 text-muted-foreground">
        {t(`services.${service.id}.depends`)}
      </p>
      {service.failure && (
        <Notice tone="danger" role="note">
          {t(`serviceFailures.${service.failure}`)}
        </Notice>
      )}
      <ServiceConfiguration name={name} variables={service.configuration} />
    </Card>
  );
}
