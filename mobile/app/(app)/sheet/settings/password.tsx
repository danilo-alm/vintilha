import { useState } from "react";
import { useTranslations } from "use-intl";
import { FieldGroup, TextField } from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { postJson } from "~/session/api";
import { useSession } from "~/session/session";
import { Notice } from "~/ui/layout";

const fields = ["currentPassword", "newPassword", "confirmation"] as const;

/** Changing the password ends every session, this one included: success goes back to the login. */
export default function PasswordSheet() {
  const t = useTranslations("Settings");
  const { leave } = useSession();
  const [values, setValues] = useState({
    currentPassword: "",
    newPassword: "",
    confirmation: "",
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"mismatch" | "invalid" | "failure" | null>(
    null,
  );
  const save = async () => {
    const { currentPassword, newPassword, confirmation } = values;
    if (newPassword !== confirmation) return setError("mismatch");
    setPending(true);
    setError(null);
    try {
      const response = await postJson("/api/access/change-password", {
        currentPassword,
        newPassword,
      });
      if (response.ok) return await leave();
      setError(response.status === 400 ? "invalid" : "failure");
    } catch {
      setError("failure");
    }
    setPending(false);
  };
  return (
    <Sheet
      title={t("changePassword")}
      onSave={() => void save()}
      saving={pending}
      canSave={
        !!values.currentPassword &&
        values.newPassword.length >= 12 &&
        !!values.confirmation
      }
      errorText={error && t(`password_${error}`)}
    >
      <Notice tone="warning">{t("passwordWarning")}</Notice>
      <FieldGroup note={t("passwordHint")}>
        {fields.map((name) => (
          <TextField
            key={name}
            label={t(name)}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={
              name === "currentPassword" ? "current-password" : "new-password"
            }
            maxLength={128}
            value={values[name]}
            onChangeText={(value) =>
              setValues((current) => ({ ...current, [name]: value }))
            }
          />
        ))}
      </FieldGroup>
    </Sheet>
  );
}
