import { Alert, Linking, View } from "react-native";
import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import {
  AccountsIcon,
  ConnectionsIcon,
  ImportsIcon,
  InvestmentsIcon,
  NotificationsIcon,
  OrganizationIcon,
  ReconciliationIcon,
  ReportsIcon,
  ReviewIcon,
  SharingIcon,
  type IconComponent,
} from "@/components/icons";
import { spacing } from "@/design/tokens";
import { useNotificationCenter } from "@/lib/entity-selectors";
import { apiOrigin } from "~/session/api";
import { useSession } from "~/session/session";
import { AreaTitle } from "~/ui/header-actions";
import { IconTile, Sign } from "~/ui/icon";
import { Button, Card, Row, Screen } from "~/ui/layout";
import { Text } from "~/ui/text";

const SettingsIcon = () => (
  <Sign name={{ ios: "gearshape", android: "settings" }} size={18} />
);

function Group({
  title,
  note,
  items,
}: {
  title?: string;
  note?: string;
  items: readonly {
    icon: IconComponent;
    title: string;
    href?: string;
    /** A page that only the website has. */
    web?: string;
    value?: string;
  }[];
}) {
  const t = useTranslations("Mobile");
  return (
    <View style={{ gap: 6 }}>
      {title && (
        <Text
          size="small"
          weight="medium"
          tone="muted-foreground"
          accessibilityRole="header"
          style={{ paddingHorizontal: spacing[4] }}
        >
          {title}
        </Text>
      )}
      <Card flush>
        {items.map((item, index) => (
          <Row
            key={item.title}
            lead={<IconTile icon={item.icon} />}
            title={item.title}
            last={index === items.length - 1}
            href={item.href}
            chevron={!item.web}
            accessibilityLabel={
              item.web
                ? `${item.title}. ${t("openOnWeb")}`
                : [item.title, item.value].filter(Boolean).join(", ")
            }
            onPress={
              item.web
                ? () => void Linking.openURL(`${apiOrigin}${item.web}`)
                : undefined
            }
            value={
              item.web ? (
                <Sign
                  name={{ ios: "arrow.up.right", android: "open_in_new" }}
                  size={13}
                />
              ) : (
                item.value && <Text tone="muted-foreground">{item.value}</Text>
              )
            }
          />
        ))}
      </Card>
      {note && (
        <Text
          size="small"
          tone="muted-foreground"
          style={{ paddingHorizontal: spacing[4] }}
        >
          {note}
        </Text>
      )}
    </View>
  );
}

export default function More() {
  const a = useTranslations("Areas");
  const t = useTranslations("Mobile");
  const common = useTranslations("Common");
  const access = useTranslations("IdentityFlow");
  const { leave } = useSession();
  const unread = useNotificationCenter().data?.unread ?? 0;
  return (
    <>
      <Stack.Screen options={{ title: a("more") }} />
      <AreaTitle>{a("more")}</AreaTitle>
      <Screen>
        <Group
          title={a("section_daily")}
          items={[
            { icon: AccountsIcon, title: a("accounts"), href: "/accounts" },
            { icon: ReviewIcon, title: a("review"), href: "/review" },
            { icon: SharingIcon, title: a("sharing"), href: "/sharing" },
            {
              icon: NotificationsIcon,
              title: t("notifications"),
              href: "/notifications",
              value: unread ? String(unread) : undefined,
            },
          ]}
        />
        <Group
          title={a("section_plans")}
          items={[
            {
              icon: InvestmentsIcon,
              title: a("investments"),
              href: "/investments",
            },
          ]}
        />
        <Group
          items={[
            {
              icon: OrganizationIcon,
              title: a("organization"),
              href: "/organization",
            },
            { icon: SettingsIcon, title: t("settings"), href: "/settings" },
          ]}
        />
        <Group
          title={t("onWeb")}
          items={[
            {
              icon: ConnectionsIcon,
              title: a("connections"),
              web: "/app/connections",
            },
            { icon: ImportsIcon, title: a("imports"), web: "/app/imports" },
            {
              icon: ReconciliationIcon,
              title: a("reconciliation"),
              web: "/app/reconciliation",
            },
            { icon: ReportsIcon, title: a("reports"), web: "/app/reports" },
          ]}
        />
        <Button
          variant="danger"
          title={access("logout")}
          onPress={() =>
            Alert.alert(t("leaveTitle"), t("leaveNote"), [
              { text: common("cancel"), style: "cancel" },
              {
                text: access("logout"),
                style: "destructive",
                onPress: () => void leave(),
              },
            ])
          }
        />
      </Screen>
    </>
  );
}
