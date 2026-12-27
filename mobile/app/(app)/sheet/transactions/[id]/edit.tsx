import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import { useEntryDetail, useLedgerSupport } from "@/lib/entity-selectors";
import { MovementForm } from "~/entries/movement-form";
import { PendingSheet } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { Notice } from "~/ui/layout";

export default function EditEntry() {
  const t = useTranslations("LedgerFlow");
  const extras = useTranslations("OverviewExtras");
  const { id } = useLocalSearchParams<{ id: string }>();
  const support = useLedgerSupport();
  const detail = useEntryDetail(id, "");
  if (support.error || detail.error)
    return (
      <Sheet title={t("edit")}>
        <Notice
          tone="danger"
          action={{
            title: extras("retry"),
            onPress: () => {
              support.retry();
              detail.retry();
            },
          }}
        >
          {extras("loadError")}
        </Notice>
      </Sheet>
    );
  if (!support.data || !detail.data) return <PendingSheet title={t("edit")} />;
  if (detail.data.missing)
    return (
      <Sheet title={t("edit")}>
        <Notice tone="warning">{t("notFound")}</Notice>
      </Sheet>
    );
  return (
    <MovementForm
      accounts={support.data.accounts}
      labels={support.data.labels}
      today={todayInBrazil()}
      entry={detail.data.page.entry}
    />
  );
}
