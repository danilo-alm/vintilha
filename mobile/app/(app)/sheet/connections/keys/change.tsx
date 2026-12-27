import { useTranslations } from "use-intl";
import { useFinanceRequest } from "~/connections/data";
import { KeysForm } from "~/connections/keys-form";
import { PluggyButton } from "~/connections/parts";
import { Sheet } from "~/forms/sheet";
import { useCloseSheet } from "~/planning/parts";
import { Text } from "~/ui/text";

/** Another pair, checked before it takes the place of the one in use. */
export default function ChangeKeys() {
  const t = useTranslations("Connections");
  const request = useFinanceRequest();
  const close = useCloseSheet();
  return (
    <Sheet title={t("keys")}>
      <Text tone="muted-foreground">{t("newKeysNote")}</Text>
      <KeysForm request={request} onSaved={close} />
      <PluggyButton variant="ghost" />
    </Sheet>
  );
}
