import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { CardsCollection } from "~/cards/collection";

export default function ArchivedCards() {
  const extras = useTranslations("CardsExtras");
  return (
    <>
      <Stack.Screen options={{ title: extras("archivedTitle") }} />
      <CardsCollection archived />
    </>
  );
}
