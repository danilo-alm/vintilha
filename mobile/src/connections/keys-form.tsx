import * as Haptics from "expo-haptics";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import type { FinanceRequest } from "@/modules/open-finance/finance-request";
import { useKeysForm } from "@/modules/open-finance/use-keys-form";
import { FieldGroup, TextField } from "~/forms/fields";
import { Button, Notice } from "~/ui/layout";

/** What the system must not keep, correct or suggest. */
export const pasted = {
  autoCapitalize: "none",
  autoCorrect: false,
  autoComplete: "off",
  spellCheck: false,
  textContentType: "none",
  clearButtonMode: "while-editing",
  stacked: true,
} as const;

/** The pair is checked with Pluggy before it is kept. The system's own menu pastes each one. */
export function KeysForm({
  request,
  framed = true,
  onSaved,
}: {
  request: FinanceRequest;
  /** On a card already, the fields need a line around them. */
  framed?: boolean;
  onSaved: () => void | Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const form = useKeysForm(request, async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await onSaved();
  });
  return (
    <View style={{ gap: spacing[3] }}>
      <FieldGroup outlined={!framed}>
        {/* The names Pluggy gives them, the same in every language. */}
        <TextField
          {...pasted}
          label="Client ID"
          value={form.clientId}
          onChangeText={form.setClientId}
          editable={!form.busy}
        />
        {/* Not a password field: iOS would offer to keep the secret as the password of this app. */}
        <TextField
          {...pasted}
          label="Client Secret"
          value={form.clientSecret}
          onChangeText={form.setClientSecret}
          editable={!form.busy}
          returnKeyType="done"
          onSubmitEditing={() => void form.save()}
        />
      </FieldGroup>
      {!!form.error && <Notice tone="danger">{form.error}</Notice>}
      <Button
        title={t(form.busy ? "checking" : "saveKeys")}
        pending={form.busy}
        disabled={!form.ready}
        onPress={() => void form.save()}
      />
    </View>
  );
}
