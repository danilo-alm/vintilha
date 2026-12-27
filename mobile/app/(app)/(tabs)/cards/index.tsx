import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { CardsCollection } from "~/cards/collection";
import { FloatingAdd } from "~/ui/floating-add";
import { AreaTitle, HeaderActions } from "~/ui/header-actions";

export default function Cards() {
  const t = useTranslations("Cards");
  return (
    <>
      <Stack.Screen options={{ title: t("title") }} />

      <AreaTitle>{t("title")}</AreaTitle>
      <HeaderActions />
      <CardsCollection />
      <FloatingAdd tab add={{ label: t("new"), href: "/sheet/cards/new" }} />
    </>
  );
}
