import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  FileUp,
  Landmark,
  PlugZap,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import {
  ServiceUnavailableAction,
  ServiceUnavailableNotice,
} from "@/components/ui/service-unavailable";

export default async function ConnectionsPage() {
  await privatePage();
  const t = await getTranslations("Connections");
  const steps = [
    { icon: ShieldCheck, title: t("step1Title"), note: t("step1Note") },
    { icon: RefreshCw, title: t("step2Title"), note: t("step2Note") },
    { icon: Landmark, title: t("step3Title"), note: t("step3Note") },
  ];
  return (
    <>
      <PageHeader
        back={{ href: "/app/accounts", label: t("back") }}
        title={t("title")}
        description={t("description")}
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="p-4">
          <div className="flex items-start gap-3">
            <IconTile icon={PlugZap} tone="primary" size="lg" />
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] leading-5 font-semibold">
                {t("whatTitle")}
              </h2>
              <p className="mt-1 max-w-prose text-[13px] leading-5 text-muted-foreground">
                {t("whatNote")}
              </p>
            </div>
          </div>
          <ul className="mt-4 grid gap-4 border-t border-divider pt-4 sm:grid-cols-3 sm:gap-3">
            {steps.map(({ icon: Icon, title, note }) => (
              <li
                key={title}
                className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 sm:block"
              >
                <Icon
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                />
                <p className="text-[13px] leading-5 font-medium sm:mt-1.5">
                  {title}
                </p>
                <p className="col-start-2 text-xs leading-4 text-muted-foreground">
                  {note}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-4 text-muted-foreground">
            {t("providerNote")}
          </p>
          <ServiceUnavailableNotice service="open-finance" className="mt-4" />
          <div className="mt-4">
            <ServiceUnavailableAction
              service="open-finance"
              label={t("connect")}
              icon={<PlugZap aria-hidden="true" />}
            />
          </div>
        </Card>
        <Panel title={t("meanwhileTitle")} description={t("meanwhileNote")}>
          <ul className="flex flex-col gap-1">
            <li>
              <Link
                href="/app/imports"
                className="flex min-h-11 items-center gap-2 rounded-lg text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-8"
              >
                <FileUp aria-hidden="true" className="size-4 shrink-0" />
                {t("meanwhileImport")}
              </Link>
            </li>
            <li>
              <Link
                href="/app/transactions"
                className="flex min-h-11 items-center gap-2 rounded-lg text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-8"
              >
                <Landmark aria-hidden="true" className="size-4 shrink-0" />
                {t("meanwhileManual")}
              </Link>
            </li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
