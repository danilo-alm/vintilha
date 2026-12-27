import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { SharingIcon, TransactionsIcon } from "@/components/icons";
import { useSharingPage } from "@/lib/entity-selectors";
import { me } from "@/modules/sharing/domain/sharing";
import {
  absoluteAmount,
  isPositive,
} from "@/modules/transactions/read-models/amounts";
import {
  Figure,
  Figures,
  OwesLine,
  usePersonName,
  useSharingDay,
} from "~/sharing/parts";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import { Chevron, IconTile, Sign } from "~/ui/icon";
import {
  Anchor,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadError,
  Loading,
  Screen,
} from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";

type Page = NonNullable<ReturnType<typeof useSharingPage>["data"]>;

/** Who owes whom, direct amounts and split expenses; `person` narrows the lists. */
export default function Sharing() {
  const t = useTranslations("Sharing");
  const router = useRouter();
  const params = useLocalSearchParams<{ person?: string; split?: string }>();
  const { data, error, retry } = useSharingPage(params.person || null, null);
  // An expense just recorded comes here to be split.
  const opened = useRef<string>(undefined);
  const { split } = params;
  useEffect(() => {
    if (!split || opened.current === split) return;
    opened.current = split;
    router.push(`/sheet/sharing/new?split=${split}` as never);
  }, [router, split]);
  const title = <Stack.Screen options={{ title: t("title") }} />;
  if (error)
    return (
      <>
        {title}
        <LoadError retry={retry} />
      </>
    );
  if (!data)
    return (
      <>
        {title}
        <Loading blocks={[170, 220, 220]} />
      </>
    );
  const { person, obligations, expenses } = data;
  const choose = (name: string | null) =>
    router.setParams({ person: name ?? "" });
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        <Balances data={data} onChoose={choose} />
        {person && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("clearFilter", { name: person })}
            hitSlop={8}
            onPress={() => choose(null)}
            style={{ alignSelf: "flex-start", maxWidth: "100%" }}
          >
            <Filter name={person} />
          </Pressable>
        )}
        <Heading title={t("obligations")} help={t("obligationNote")} />
        {obligations.length === 0 ? (
          <EmptyState
            title={t("obligationsEmpty")}
            action={{
              title: t("new"),
              onPress: () =>
                router.push("/sheet/sharing/new?kind=obligation" as never),
            }}
          />
        ) : (
          obligations.map((item) => <Obligation key={item.id} item={item} />)
        )}
        <Heading title={t("expenses")} help={t("expensesNote")} />
        {expenses.length === 0 ? (
          <EmptyState
            title={t("empty")}
            note={t("emptyNote")}
            action={{
              title: t("new"),
              onPress: () => router.push("/sheet/sharing/new" as never),
            }}
          />
        ) : (
          expenses.map((item) => (
            <Expense key={item.id} item={item} person={person} />
          ))
        )}
      </Screen>
      <FloatingAdd add={{ label: t("new"), href: "/sheet/sharing/new" }} />
    </>
  );
}

function Filter({ name }: { name: string }) {
  const colors = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 32,
        paddingHorizontal: spacing[3],
        borderRadius: 16,
        backgroundColor: colors["primary-soft"],
      }}
    >
      <Text
        size="small"
        weight="medium"
        tone="primary"
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {name}
      </Text>
      <Sign
        name={{ ios: "xmark", android: "close" }}
        size={11}
        tone="primary"
      />
    </View>
  );
}

function Heading({ title, help }: { title: string; help: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: spacing[1],
        paddingTop: spacing[2],
      }}
    >
      <Text size="heading" weight="semibold" accessibilityRole="header">
        {title}
      </Text>
      <Help label={title}>{help}</Help>
    </View>
  );
}

/** Both sides of the balance; a name narrows the page to that person, and again shows everyone. */
function Balances({
  data,
  onChoose,
}: {
  data: Page;
  onChoose: (person: string | null) => void;
}) {
  const t = useTranslations("Sharing");
  return (
    <Anchor style={{ gap: spacing[4] }}>
      <Side
        label={t("owedToMe")}
        total={data.owedTotal}
        people={data.owed}
        empty={t("owedEmpty")}
        chosen={data.person}
        onChoose={onChoose}
      />
      <Rule />
      <Side
        label={t("iOwe")}
        total={data.owingTotal}
        people={data.owing}
        empty={t("owingEmpty")}
        chosen={data.person}
        onChoose={onChoose}
      />
    </Anchor>
  );
}
function Rule() {
  const colors = useColors();
  return <View style={{ height: 1, backgroundColor: colors.divider }} />;
}
function Side({
  label,
  total,
  people,
  empty,
  chosen,
  onChoose,
}: {
  label: string;
  total: string;
  people: Page["owed"];
  empty: string;
  chosen: string | null;
  onChoose: (person: string | null) => void;
}) {
  const colors = useColors();
  return (
    <View>
      <Text size="small" tone="muted-foreground">
        {label}
      </Text>
      <Money value={total} size="figure" weight="semibold" />
      {people.length === 0 ? (
        <Text size="small" tone="muted-foreground" style={{ marginTop: 2 }}>
          {empty}
        </Text>
      ) : (
        people.map(({ person, balance }) => (
          <Pressable
            key={person}
            accessible
            accessibilityRole="button"
            accessibilityState={{ selected: chosen === person }}
            onPress={() => onChoose(chosen === person ? null : person)}
            style={({ pressed }) => ({
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[3],
              marginHorizontal: -spacing[2],
              paddingHorizontal: spacing[2],
              borderRadius: 10,
              backgroundColor:
                pressed || chosen === person ? colors.subtle : undefined,
            })}
          >
            <Text style={{ flex: 1 }} numberOfLines={2}>
              {person}
            </Text>
            <Money value={absoluteAmount(balance)} weight="semibold" />
            <Chevron />
          </Pressable>
        ))
      )}
    </View>
  );
}

/** The whole card opens the record; settling is the one step it offers. */
function Record({
  id,
  icon,
  title,
  note,
  state,
  open,
  person,
  children,
}: {
  id: string;
  icon: typeof SharingIcon;
  title: string;
  note: string;
  state: string;
  open: boolean;
  person?: string | null;
  children: ReactNode;
}) {
  const t = useTranslations("Sharing");
  const router = useRouter();
  return (
    <Card style={{ gap: spacing[3] }}>
      <Pressable
        accessible
        accessibilityRole="link"
        onPress={() => router.push(`/sharing/${id}` as never)}
        style={({ pressed }) => [
          { gap: spacing[3] },
          pressed && { opacity: 0.6 },
        ]}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing[3],
          }}
        >
          <IconTile icon={icon} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text weight="semibold" numberOfLines={2}>
              {title}
            </Text>
            <Text size="small" tone="muted-foreground" numberOfLines={3}>
              {note}
            </Text>
          </View>
          <Badge tone={open ? "warning" : "success"}>{state}</Badge>
        </View>
        {children}
      </Pressable>
      {open && (
        <Button
          title={t("settle")}
          variant="soft"
          onPress={() =>
            router.push(
              `/sheet/sharing/settle?id=${id}${person ? `&person=${encodeURIComponent(person)}` : ""}` as never,
            )
          }
        />
      )}
    </Card>
  );
}

function Obligation({ item }: { item: Page["obligations"][number] }) {
  const t = useTranslations("Sharing");
  const day = useSharingDay();
  const iReceive = item.creditor === me;
  const open = isPositive(item.open);
  return (
    <Record
      id={item.id}
      icon={TransactionsIcon}
      title={item.description}
      note={`${day(item.date)} · ${t(iReceive ? "receiveFrom" : "payTo", { name: iReceive ? item.debtor : item.creditor })}`}
      state={t(open ? "stateOpen" : "obligationSettled")}
      open={open}
    >
      <Figures>
        <Figure label={t("originalAmount")} value={item.amount} />
        <Figure
          label={t(iReceive ? "remainingReceive" : "remainingPay")}
          value={item.open}
          tone="auto"
          strong
        />
      </Figures>
    </Record>
  );
}

function Expense({
  item,
  person,
}: {
  item: Page["expenses"][number];
  person: string | null;
}) {
  const t = useTranslations("Sharing");
  const day = useSharingDay();
  const name = usePersonName();
  const iPaid = item.paidBy === me;
  const open = item.open.filter(({ amount }) => isPositive(amount));
  return (
    <Record
      id={item.id}
      icon={SharingIcon}
      title={item.description}
      note={`${day(item.date)} · ${t("paidByName", { name: name(item.paidBy) })} · ${t(`method_${item.method}`)}`}
      state={t(open.length ? "stateOpen" : "stateSettled")}
      open={open.length > 0}
      person={person}
    >
      <Figures>
        <Figure label={t("total")} value={item.total} />
        <Figure label={t("disbursed")} value={item.disbursed} tone="auto" />
        <Figure label={t("myShare")} value={item.myShare} tone="auto" strong />
      </Figures>
      {open.length > 0 && (
        <View style={{ gap: 2 }}>
          {open.slice(0, 3).map((each) => (
            <OwesLine key={each.person} {...each} iPaid={iPaid} />
          ))}
          {open.length > 3 && (
            <Text size="small" tone="muted-foreground">
              {t("morePeople", { count: open.length - 3 })}
            </Text>
          )}
        </View>
      )}
    </Record>
  );
}
