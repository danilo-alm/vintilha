import { getFormatter, getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { todayInBrazil } from "@/lib/brazil-date";
import { NotificationTabs } from "@/modules/notifications/components/notification-tabs";
import { PreferencesForm } from "@/modules/notifications/components/preferences-form";

export default async function NotificationPreferencesPage() {
  const { notifications, cookie } = await privatePage();
  const t = await getTranslations("Notifications");
  const format = await getFormatter();
  const { preferences } = await notifications.center(cookie);
  // 2023-01-01 was a Sunday, the domain's weekday 0.
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    format.dateTime(new Date(Date.UTC(2023, 0, 1 + index, 12)), {
      weekday: "long",
      timeZone: "UTC",
    }),
  );
  return (
    <>
      <NotificationTabs current="preferences" />
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice role="note" className="mb-3">
        {t("onlyInApp")}
      </Notice>
      <PreferencesForm
        key={preferences.version}
        preferences={preferences}
        today={todayInBrazil()}
        weekdays={weekdays}
      />
    </>
  );
}
