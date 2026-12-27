import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { AccountsCollection } from "~/accounts/collection";

export default function ArchivedAccounts() {
  const extras = useTranslations("AccountsExtras");
  return (
    <>
      <Stack.Screen options={{ title: extras("archivedTitle") }} />
      <AccountsCollection archived />
    </>
  );
}
