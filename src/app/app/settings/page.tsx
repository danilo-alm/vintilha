import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Download } from "lucide-react";
import { ConnectionsIcon, NotificationsIcon } from "@/components/icons";
import { privatePage } from "@/entrypoints/application";
import { Badge } from "@/components/ui/badge";
import { FormDialog } from "@/components/ui/form-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { PasswordForm } from "@/modules/settings/components/password-form";
import { DisplayPreferences } from "@/modules/settings/components/display-preferences";
import { ProfileForm } from "@/modules/settings/components/profile-form";
import { SettingsTabs } from "@/modules/settings/components/settings-tabs";
import {
  DisableTwoFactor,
  EnableTwoFactor,
} from "@/modules/settings/components/two-factor";

export default async function SettingsPage() {
  const { auth, cookie, external } = await privatePage();
  const services = await external.status(cookie).catch(() => null);
  const t = await getTranslations("Settings");
  const session = await auth.api.getSession({
    headers: new Headers({ cookie: cookie ?? "" }),
  });
  const user = session?.user as
    | { name: string; email: string; twoFactorEnabled?: boolean | null }
    | undefined;
  const enabled = user?.twoFactorEnabled === true;
  const shortcuts = [
    {
      href: "/app/imports",
      label: t("shortcutExport"),
      note: t("shortcutExportNote"),
      icon: Download,
    },
    {
      href: "/app/notifications/preferences",
      label: t("shortcutNotifications"),
      note: t("shortcutNotificationsNote"),
      icon: NotificationsIcon,
    },
    ...(services?.["open-finance"] === false
      ? []
      : [
          {
            href: "/app/connections",
            label: t("shortcutConnections"),
            note: t("shortcutConnectionsNote"),
            icon: ConnectionsIcon,
          },
        ]),
  ];
  return (
    <>
      <SettingsTabs current="general" />
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={t("profile")}>
          <ProfileForm name={user?.name ?? ""} email={user?.email ?? ""} />
        </Panel>
        <div className="grid content-start gap-3">
          <Panel title={t("security")} flush>
            <div className="rows">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-[13px] leading-5 font-medium">
                    {t("password")}
                  </p>
                  <p className="text-xs leading-4 text-muted-foreground">
                    {t("passwordNote")}
                  </p>
                </div>
                <FormDialog
                  title={t("changePassword")}
                  triggerLabel={t("changePassword")}
                  triggerVariant="outline"
                  triggerIcon="none"
                >
                  <PasswordForm />
                </FormDialog>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="flex flex-wrap items-center gap-1.5 text-[13px] leading-5 font-medium">
                    {t("twoFactor")}
                    <Badge tone={enabled ? "success" : "neutral"}>
                      {t(enabled ? "twoFactorActive" : "twoFactorInactive")}
                    </Badge>
                  </p>
                  <p className="text-xs leading-4 text-muted-foreground">
                    {t(enabled ? "twoFactorOnNote" : "twoFactorOffNote")}
                  </p>
                </div>
                {enabled ? (
                  <FormDialog
                    title={t("twoFactorDisableTitle")}
                    triggerLabel={t("twoFactorDisable")}
                    triggerVariant="outline"
                    triggerIcon="none"
                  >
                    <DisableTwoFactor />
                  </FormDialog>
                ) : (
                  <FormDialog
                    title={t("twoFactorEnableTitle")}
                    triggerLabel={t("twoFactorEnable")}
                    triggerVariant="outline"
                    triggerIcon="none"
                  >
                    <EnableTwoFactor />
                  </FormDialog>
                )}
              </div>
            </div>
          </Panel>
          <Panel title={t("display")} flush>
            <DisplayPreferences />
          </Panel>
        </div>
        <Panel title={t("more")} flush>
          <ul className="rows">
            {shortcuts.map(({ href, label, note, icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex min-h-11 items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <IconTile icon={icon} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] leading-5 font-medium">
                      {label}
                    </span>
                    <span className="block text-xs leading-4 text-muted-foreground">
                      {note}
                    </span>
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
