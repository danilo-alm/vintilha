import { Stack, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { Button, EmptyState, Screen } from "~/ui/layout";

/** An address the app does not have, such as an old link. */
export default function NotFound() {
  const t = useTranslations("Workspace");
  const router = useRouter();
  return (
    <>
      <Stack.Screen
        options={{
          title: "",
          headerShown: true,
          headerBackVisible: false,
        }}
      />
      <Screen>
        <EmptyState title={t("notAvailable")} note={t("notAvailableNote")} />
        <Button title={t("backHome")} onPress={() => router.replace("/")} />
      </Screen>
    </>
  );
}
