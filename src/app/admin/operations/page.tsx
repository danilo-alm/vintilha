import { getFormatter, getTranslations } from "next-intl/server";
import { CircleCheck, CircleDashed, ListChecks, Server } from "lucide-react";
import { Meter } from "@/components/ui/meter";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { identityPage } from "@/entrypoints/identity";
import type { ReadinessItem } from "@/modules/administration/application/platform";

export default async function AdminOperations() {
  const { administration, cookie } = await identityPage(true);
  const [operations, t, format] = await Promise.all([
    administration.operations(cookie),
    getTranslations("Administration"),
    getFormatter(),
  ]);
  const done = operations.readiness.filter((item) => item.state === "done");
  const pending = operations.readiness.filter(
    (item) => item.state === "pending",
  );
  const group = (
    title: string,
    items: readonly ReadinessItem[],
    finished: boolean,
  ) => (
    <section aria-label={title}>
      <h3 className="bg-subtle/50 px-4 py-1.5 text-xs leading-4 font-semibold text-muted-foreground">
        {title} · {format.number(items.length)}
      </h3>
      <ul className="divide-y divide-divider">
        {items.map(({ id }) => (
          <li key={id} className="flex items-start gap-2.5 px-4 py-2.5">
            {finished ? (
              <CircleCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-success"
              />
            ) : (
              <CircleDashed
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-warning"
              />
            )}
            <div className="min-w-0">
              <p className="text-[13px] leading-5 font-medium">
                {t(`readiness.${id}.title`)}
              </p>
              <p className="text-xs leading-4 text-muted-foreground">
                {t(`readiness.${id}.detail`)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <>
      <PageHeader title={t("operations")} description={t("operationsHint")} />
      <Notice tone="warning" role="note" className="mb-3">
        {t("productionBlocked")}
      </Notice>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Panel title={t("systemFacts")} icon={Server} tone="sky">
          <StatGrid className="grid-cols-2 lg:grid-cols-1">
            <Stat label={t("version")}>{operations.version}</Stat>
            <Stat label={t("environment")}>{operations.environment}</Stat>
            <Stat label={t("runtime")}>{operations.runtime}</Stat>
            <Stat label={t("keyProvider")}>
              {t(`keyProviders.${operations.keyProvider}`)}
            </Stat>
            <Stat label={t("startedAt")}>
              {format.dateTime(new Date(operations.startedAt), {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </Stat>
          </StatGrid>
        </Panel>
        <Panel
          flush
          title={t("readinessTitle")}
          icon={ListChecks}
          tone="primary"
        >
          <div className="px-4 py-3">
            <p className="mb-1.5 text-[13px] leading-5 font-medium">
              {t("readinessProgress", {
                done: done.length,
                total: operations.readiness.length,
              })}
            </p>
            <Meter
              tone="primary"
              value={(done.length / operations.readiness.length) * 100}
              label={t("readinessTitle")}
            />
          </div>
          <div className="divide-y divide-divider border-t border-divider">
            {group(t("readinessPending"), pending, false)}
            {group(t("readinessDone"), done, true)}
          </div>
        </Panel>
      </div>
    </>
  );
}
