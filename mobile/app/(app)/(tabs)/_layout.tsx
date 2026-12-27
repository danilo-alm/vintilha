import { NativeTabs } from "expo-router/native-tabs";
import { useTranslations } from "use-intl";
import { useNotificationCenter } from "@/lib/entity-selectors";
import { useColors } from "~/ui/preferences";
import { face } from "~/ui/text";

/** The web's area icons, drawn by `npm run native-icons`: the system's symbols come too large. */
const icons = {
  overview: require("../../../assets/tabs/overview.png"),
  transactions: require("../../../assets/tabs/transactions.png"),
  cards: require("../../../assets/tabs/cards.png"),
  planning: require("../../../assets/tabs/planning.png"),
  more: require("../../../assets/tabs/more.png"),
};

/** The system's tab bar, with the same main areas as the web's on a phone. */
export default function TabsLayout() {
  const t = useTranslations("Areas");
  const colors = useColors();
  const unread = useNotificationCenter().data?.unread ?? 0;
  const { Trigger } = NativeTabs;
  return (
    <NativeTabs
      tintColor={colors.primary}
      iconColor={{ default: colors.foreground, selected: colors.primary }}
      minimizeBehavior="onScrollDown"
      labelStyle={{ fontFamily: face("medium"), fontSize: 11 }}
      backgroundColor={colors.card}
      indicatorColor={colors["primary-soft"]}
    >
      <Trigger name="(home)">
        <Trigger.Icon src={icons.overview} />
        <Trigger.Label>{t("overview")}</Trigger.Label>
      </Trigger>
      <Trigger name="transactions">
        <Trigger.Icon src={icons.transactions} />
        <Trigger.Label>{t("transactions")}</Trigger.Label>
      </Trigger>
      <Trigger name="cards">
        <Trigger.Icon src={icons.cards} />
        <Trigger.Label>{t("cards")}</Trigger.Label>
      </Trigger>
      <Trigger name="planning">
        <Trigger.Icon src={icons.planning} />
        <Trigger.Label>{t("planning")}</Trigger.Label>
      </Trigger>
      <Trigger name="more">
        <Trigger.Icon src={icons.more} />
        <Trigger.Label>{t("more")}</Trigger.Label>
        {/* With any text, even "0", the badge shows in spite of `hidden`. */}
        <Trigger.Badge hidden={!unread}>
          {unread > 99 ? "99+" : unread ? String(unread) : undefined}
        </Trigger.Badge>
      </Trigger>
    </NativeTabs>
  );
}
