import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { AccountsCollection } from "~/accounts/collection";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";

export default function Accounts() {
  const t = useTranslations("PersistentAccounts");
  return (
    <>
      <Stack.Screen options={{ title: t("title") }} />

      <HeaderActions />
      <AccountsCollection />
      <FloatingAdd add={{ label: t("new"), href: "/sheet/accounts/new" }} />
    </>
  );
}
