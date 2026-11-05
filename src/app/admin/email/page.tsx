import { getFormatter, getTranslations } from "next-intl/server";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { identityPage } from "@/entrypoints/identity";
import {
  EmailActivityStats,
  EmailHistory,
  EmailProviderPanel,
} from "@/modules/administration/components/email-panel";
import { EmailActivityPanel } from "@/modules/administration/components/email-controls";
import { RecheckButton } from "@/modules/administration/components/recheck-button";
import { emailMaxPendingHours } from "@/modules/email/domain/policy";

export default async function AdminEmail() {
  const { administration, cookie } = await identityPage(true);
  const [panel, t, format] = await Promise.all([
    administration.emailPanel(cookie),
    getTranslations("Administration.emailPanel"),
    getFormatter(),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("hint")}
        actions={<RecheckButton />}
        meta={
          // Sized by the title, not by this line: otherwise it pushes the action to a row of its own.
          <span className="w-0 min-w-full text-xs leading-4 text-muted-foreground">
            {t("updatedAt", {
              date: format.dateTime(new Date(panel.checkedAt), {
                dateStyle: "medium",
                timeStyle: "medium",
              }),
            })}
          </span>
        }
      />
      <div className="mb-3 space-y-2">
        {panel.paused && (
          <Notice tone="warning" role="note">
            {panel.pausedSince
              ? t("pausedSince", {
                  date: format.dateTime(new Date(panel.pausedSince), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                  hours: emailMaxPendingHours,
                })
              : t("pausedNow", { hours: emailMaxPendingHours })}
          </Notice>
        )}
        <Notice role="note">{t("noFlow")}</Notice>
      </div>
      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <EmailProviderPanel provider={panel.provider} />
        <EmailActivityPanel
          paused={panel.paused}
          repeatableFailures={panel.repeatableFailures}
        >
          <EmailActivityStats
            totals={panel.totals}
            lastAcceptedAt={panel.lastAcceptedAt}
          />
        </EmailActivityPanel>
      </div>
      <EmailHistory items={panel.recent} total={panel.totals.requested} />
    </>
  );
}
