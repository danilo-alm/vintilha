import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { identityPage } from "@/entrypoints/identity";
import type { ServiceState } from "@/modules/administration/application/platform";
import { RecheckButton } from "@/modules/administration/components/recheck-button";
import { ServiceCard } from "@/modules/administration/components/service-card";

const states: ServiceState[] = [
  "operational",
  "unavailable",
  "notConfigured",
  "notImplemented",
];

export default async function AdminIntegrations() {
  const { administration, cookie } = await identityPage(true);
  const [platform, t, format] = await Promise.all([
    administration.status(cookie),
    getTranslations("Administration"),
    getFormatter(),
  ]);
  const infrastructure = platform.services.filter(
    (service) => service.group === "infrastructure",
  );
  const external = platform.services.filter(
    (service) => service.group === "external",
  );
  return (
    <>
      <PageHeader
        title={t("integrations")}
        description={t("integrationsHint")}
        actions={<RecheckButton />}
        meta={
          <span className="text-xs leading-4 text-muted-foreground">
            {t("checkedAt", {
              date: format.dateTime(new Date(platform.checkedAt), {
                dateStyle: "medium",
                timeStyle: "medium",
              }),
            })}
          </span>
        }
      />
      <Card className="p-3.5">
        <StatGrid className="grid-cols-2 sm:grid-cols-4">
          {states.map((state) => (
            <Stat key={state} emphasis label={t(`serviceStates.${state}`)}>
              {format.number(
                platform.services.filter((service) => service.state === state)
                  .length,
              )}
            </Stat>
          ))}
        </StatGrid>
      </Card>
      <Section title={t("groupInfrastructure")} className="mt-5">
        <div className="grid gap-3 md:grid-cols-2">
          {infrastructure.map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      </Section>
      <Section title={t("groupExternal")} className="mt-5">
        {external.some((service) => service.state === "notImplemented") && (
          <Notice role="note" className="mb-3">
            {t("connectorsNote")}
          </Notice>
        )}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {external.map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      </Section>
    </>
  );
}
