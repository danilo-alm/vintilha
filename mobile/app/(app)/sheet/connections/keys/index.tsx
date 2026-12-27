import { useState } from "react";
import * as Haptics from "expo-haptics";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useConnectionsPage } from "~/connections/data";
import { FactRow } from "~/entries/pieces";
import { confirmRemoval } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { SheetWaiting, useCloseSheet } from "~/planning/parts";
import { Button, Card, Notice } from "~/ui/layout";
import { Text } from "~/ui/text";

/** The person's Pluggy keys: how they are, another pair, or none. The secret never comes back. */
export default function Keys() {
  const t = useTranslations("Connections");
  const common = useTranslations("Common");
  const router = useRouter();
  const close = useCloseSheet();
  const { view, failed, request } = useConnectionsPage();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  if (!view?.keys)
    return <SheetWaiting title={t("keys")} loading={!failed} failed={failed} />;
  const { keys } = view;
  const count = view.connections.filter(
    ({ status }) => status !== "revoked",
  ).length;
  async function remove() {
    setPending(true);
    setError(false);
    try {
      await request("/keys", "DELETE");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      close();
    } catch {
      setError(true);
      setPending(false);
    }
  }
  return (
    <Sheet title={t("keys")}>
      <Text size="figure" weight="semibold" accessibilityRole="header">
        {t(keys.refusedAt ? "refusedTitle" : "keysWorking")}
      </Text>
      {error && <Notice tone="danger">{t("requestError")}</Notice>}
      <Card flush>
        <FactRow label="Client ID" value={t("endsIn", { end: keys.hint })} />
        <FactRow label="Client Secret" value={t("secretKept")} />
        <FactRow label={t("banksUsing")} value={String(count)} last />
      </Card>
      <View style={{ gap: spacing[2] }}>
        <Button
          title={t("changeKeys")}
          disabled={pending}
          onPress={() => router.push("/sheet/connections/keys/change" as never)}
        />
        <Button
          title={t("removeKeys")}
          variant="danger"
          pending={pending}
          onPress={() =>
            confirmRemoval({
              title: t("removeKeysTitle"),
              note: t("removeKeysNote", { count }),
              confirm: t("remove"),
              cancel: common("cancel"),
              onConfirm: () => void remove(),
            })
          }
        />
      </View>
    </Sheet>
  );
}
