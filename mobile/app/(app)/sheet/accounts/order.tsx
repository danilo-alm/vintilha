import { useState } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing, targets } from "@/design/tokens";
import { useAccounts, useBalances } from "@/lib/entity-selectors";
import { useAccountPlace } from "@/modules/accounts/components/account-place";
import { accountsPage } from "@/modules/accounts/read-models/accounts-page";
import { useWrite } from "~/data/use-write";
import { PendingSheet } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { InstitutionMark, Sign } from "~/ui/icon";
import { Card } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

type Accounts = NonNullable<ReturnType<typeof useAccounts>["data"]>;

export default function OrderAccounts() {
  const extras = useTranslations("AccountsExtras");
  const accounts = useAccounts().data;
  const balances = useBalances().data;
  if (!accounts || !balances)
    return <PendingSheet title={extras("orderTitle")} />;
  return (
    <Order
      accounts={accountsPage(accounts, balances, { archived: false }).list}
    />
  );
}

/** Moving is by button, so that it works the same by touch and with a screen reader. */
function Order({ accounts }: { accounts: Accounts }) {
  const extras = useTranslations("AccountsExtras");
  const colors = useColors();
  const router = useRouter();
  const placeOf = useAccountPlace();
  const { pending, error, send } = useWrite();
  const [items, setItems] = useState(accounts);
  const move = (index: number, offset: -1 | 1) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + offset, 0, item!);
    setItems(next);
    AccessibilityInfo.announceForAccessibility(
      extras("moved", {
        name: item!.nickname,
        position: index + offset + 1,
        total: next.length,
      }),
    );
  };
  const save = async () => {
    const saved = await send(
      "/api/accounts/order",
      "PUT",
      items.map(({ id, version }) => ({ id, version })),
    );
    if (saved) router.back();
  };
  return (
    <Sheet
      title={extras("orderTitle")}
      onSave={() => void save()}
      saving={pending}
      canSave={items.some((item, index) => item.id !== accounts[index]?.id)}
      error={error}
    >
      <Text size="small" tone="muted-foreground">
        {extras("orderHint")}
      </Text>
      <Card flush>
        {items.map((account, index) => (
          <View
            key={account.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              minHeight: 60,
              paddingLeft: spacing[4],
              paddingRight: spacing[2],
              borderTopWidth: index > 0 ? 1 : 0,
              borderTopColor: colors.divider,
            }}
          >
            <InstitutionMark
              institutionId={account.institutionId}
              type={account.type}
              size={32}
            />
            <View
              accessible
              accessibilityLabel={`${account.nickname}. ${extras("position", {
                position: index + 1,
                total: items.length,
              })}`}
              style={{ flex: 1, minWidth: 0, paddingVertical: spacing[2] }}
            >
              <Text weight="medium" numberOfLines={2}>
                {account.nickname}
              </Text>
              <Text size="small" tone="muted-foreground" numberOfLines={1}>
                {placeOf(account).place}
              </Text>
            </View>
            {([-1, 1] as const).map((offset) => {
              const off =
                pending || !items[index + offset] || index + offset < 0;
              return (
                <Pressable
                  key={offset}
                  accessibilityRole="button"
                  accessibilityLabel={extras(
                    offset < 0 ? "moveUp" : "moveDown",
                    {
                      name: account.nickname,
                    },
                  )}
                  accessibilityState={{ disabled: off }}
                  disabled={off}
                  onPress={() => move(index, offset)}
                  style={({ pressed }) => ({
                    width: targets.touch,
                    height: targets.touch,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: off ? 0.35 : pressed ? 0.6 : 1,
                  })}
                >
                  <Sign
                    name={
                      offset < 0
                        ? { ios: "arrow.up", android: "arrow_upward" }
                        : { ios: "arrow.down", android: "arrow_downward" }
                    }
                    size={18}
                    tone="primary"
                  />
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>
    </Sheet>
  );
}
