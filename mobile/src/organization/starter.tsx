import { useLocale, useTranslations } from "use-intl";
import { starterLocales } from "@/modules/transactions/domain/starter-labels";
import { useWrite } from "~/data/use-write";
import { Button, Notice } from "~/ui/layout";
import { Text } from "~/ui/text";

/** Offered while there is no category yet. */
export function StarterCategories() {
  const t = useTranslations("LedgerExtras");
  const flow = useTranslations("LedgerFlow");
  const locale = useLocale();
  const { pending, error, send } = useWrite();
  return (
    <>
      <Button
        title={t(pending ? "starterAdding" : "starterAdd")}
        pending={pending}
        onPress={() =>
          void send("/api/ledger/labels/starter", "POST", {
            locale: starterLocales.find((item) => item === locale) ?? "pt-BR",
          })
        }
      />
      <Text size="small" tone="muted-foreground">
        {t("starterNote")}
      </Text>
      {error && <Notice tone="danger">{flow(error)}</Notice>}
    </>
  );
}
