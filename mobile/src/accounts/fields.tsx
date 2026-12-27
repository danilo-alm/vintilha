import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { useAccountDetail } from "@/lib/entity-selectors";
import { TextField } from "~/forms/fields";
import { PendingSheet } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { LoadError, Notice } from "~/ui/layout";

type Detail = NonNullable<ReturnType<typeof useAccountDetail>["data"]>;
export type AccountPage = Extract<Detail, { page: unknown }>["page"];

/** Only the last digits: they tell apart accounts of the same bank. */
export function AccountEnding({
  value,
  error,
  onChange,
}: {
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  return (
    <TextField
      label={t("endingLine")}
      accessibilityHint={extras("identifierHint")}
      placeholder={t("noEnding")}
      keyboardType="numbers-and-punctuation"
      autoCorrect={false}
      maxLength={8}
      returnKeyType="done"
      value={value}
      onChangeText={onChange}
      error={error}
    />
  );
}

/** A sheet about one account: its form only starts once the account is known. */
export function AccountSheet({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: (page: AccountPage) => ReactNode;
}) {
  const t = useTranslations("PersistentAccounts");
  const { data, error, retry } = useAccountDetail(id, "all", 1);
  if (error)
    return (
      <Sheet title={title}>
        <LoadError retry={retry} />
      </Sheet>
    );
  if (!data) return <PendingSheet title={title} />;
  if (data.missing)
    return (
      <Sheet title={title}>
        <Notice tone="warning">{t("notFoundNote")}</Notice>
      </Sheet>
    );
  return children(data.page);
}
