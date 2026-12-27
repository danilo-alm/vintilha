import { useState } from "react";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "use-intl";
import { useWrite } from "~/data/use-write";
import { FieldGroup, TextField } from "~/forms/fields";
import { PendingSheet } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { profileKey, useProfile } from "~/settings/profile";

export default function NameSheet() {
  const t = useTranslations("Settings");
  const { data } = useProfile();
  return data ? (
    <NameForm name={data.name} />
  ) : (
    <PendingSheet title={t("name")} />
  );
}

function NameForm({ name: current }: { name: string }) {
  const t = useTranslations("Settings");
  const router = useRouter();
  const client = useQueryClient();
  const { pending, error, send } = useWrite();
  const [name, setName] = useState(current);
  const save = async () => {
    if (!(await send("/api/access/profile", "PATCH", { name: name.trim() })))
      return;
    await client.invalidateQueries({ queryKey: profileKey });
    router.back();
  };
  return (
    <Sheet
      title={t("name")}
      onSave={() => void save()}
      saving={pending}
      canSave={!!name.trim()}
      error={error}
    >
      <FieldGroup>
        <TextField
          label={t("name")}
          autoFocus
          autoComplete="name"
          maxLength={120}
          returnKeyType="done"
          value={name}
          onChangeText={setName}
        />
      </FieldGroup>
    </Sheet>
  );
}
