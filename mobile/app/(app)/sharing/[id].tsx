import type { ReactNode } from "react";
import { View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useSharingDetail } from "@/lib/entity-selectors";
import { me, type Settlement } from "@/modules/sharing/domain/sharing";
import { isPositive } from "@/modules/transactions/read-models/amounts";
import { useWrite } from "~/data/use-write";
import { confirmRemoval } from "~/forms/record";
import {
  Figure,
  Figures,
  OwesLine,
  usePersonName,
  useSharingDay,
} from "~/sharing/parts";
import { barIcons } from "~/ui/bar-icons";
import { Help } from "~/ui/help";
import {
  Anchor,
  Badge,
  Button,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text } from "~/ui/text";

type Detail = Extract<
  NonNullable<ReturnType<typeof useSharingDetail>["data"]>,
  { missing: false }
>["page"];

export default function SharingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("Sharing");
  const { data, error, retry } = useSharingDetail(id);
  if (error || data?.missing)
    return (
      <>
        <Stack.Screen options={{ title: t("title") }} />
        <LoadError retry={retry} />
      </>
    );
  if (!data)
    return (
      <>
        <Stack.Screen options={{ title: t("title") }} />
        <Loading blocks={[150, 220, 140]} />
      </>
    );
  const { expense, obligation } = data.page;
  if (expense) return <Expense item={expense} />;
  return obligation ? <Obligation item={obligation} /> : null;
}

/** The title, who paid and the state, with deletion in the menu while nothing was reimbursed. */
function Frame({
  id,
  kind,
  title,
  note,
  badge,
  open,
  state,
  settlements,
  children,
}: {
  id: string;
  kind: "split" | "obligation";
  title: string;
  note: string;
  badge: string;
  open: boolean;
  state: string;
  settlements: readonly Settlement[];
  children: ReactNode;
}) {
  const t = useTranslations("Sharing");
  const flow = useTranslations("LedgerFlow");
  const router = useRouter();
  const { pending, error, send } = useWrite();
  const direct = kind === "obligation";
  const erase = t(direct ? "deleteObligation" : "delete");
  const remove = () =>
    confirmRemoval({
      title: t(direct ? "deleteObligationTitle" : "deleteTitle"),
      note: t(direct ? "deleteObligationNote" : "deleteNote"),
      confirm: erase,
      cancel: flow("cancel"),
      onConfirm: async () => {
        if (await send(`/api/sharing/${id}`, "DELETE", {})) router.back();
      },
    });
  return (
    <>
      <Stack.Screen options={{ title }} />
      {settlements.length === 0 && (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={barIcons.remove}
            iconRenderingMode="template"
            accessibilityLabel={erase}
            disabled={pending}
            onPress={remove}
          />
        </Stack.Toolbar>
      )}
      <Screen>
        {error && <Notice tone="danger">{flow(error)}</Notice>}
        <View style={{ gap: spacing[2], paddingHorizontal: spacing[1] }}>
          <View style={{ flexDirection: "row", gap: spacing[2] }}>
            <Badge tone="neutral">{badge}</Badge>
            <Badge tone={open ? "warning" : "success"}>{state}</Badge>
          </View>
          <Text size="small" tone="muted-foreground">
            {note}
          </Text>
        </View>
        {children}
        <Settlements
          list={settlements}
          empty={t(direct ? "obligationSettlementsEmpty" : "settlementsEmpty")}
          kept={t(direct ? "obligationCannotDelete" : "cannotDelete")}
        />
      </Screen>
    </>
  );
}

function Settlements({
  list,
  empty,
  kept,
}: {
  list: readonly Settlement[];
  empty: string;
  kept: string;
}) {
  const t = useTranslations("Sharing");
  const day = useSharingDay();
  return (
    <Panel title={t("settlements")}>
      {list.length === 0 ? (
        <Text tone="muted-foreground">{empty}</Text>
      ) : (
        <>
          {list.map((item, index) => (
            <Row
              key={item.id}
              inset={false}
              title={item.person}
              note={day(item.date)}
              value={<Money value={item.amount} weight="semibold" />}
              href={`/transactions/${item.entryId}`}
              last={index === list.length - 1}
            />
          ))}
          <Text
            size="small"
            tone="muted-foreground"
            style={{ paddingTop: spacing[2] }}
          >
            {kept}
          </Text>
        </>
      )}
    </Panel>
  );
}

function Expense({ item }: { item: NonNullable<Detail["expense"]> }) {
  const t = useTranslations("Sharing");
  const router = useRouter();
  const day = useSharingDay();
  const name = usePersonName();
  const iPaid = item.paidBy === me;
  const open = item.open.filter(({ amount }) => isPositive(amount));
  const pendingOf = (person: string) =>
    iPaid || person === item.paidBy
      ? open.find((each) => each.person === person)?.amount
      : undefined;
  return (
    <Frame
      id={item.id}
      kind="split"
      title={item.description}
      note={`${day(item.date)} · ${t("paidByName", { name: name(item.paidBy) })} · ${t(`method_${item.method}`)}`}
      badge={t("splitBadge")}
      open={open.length > 0}
      state={t(open.length ? "stateOpen" : "stateSettled")}
      settlements={item.settlements}
    >
      <Anchor>
        <Figures>
          <Figure label={t("total")} value={item.total} />
          <Figure
            label={t("disbursed")}
            help={<Help label={t("disbursed")}>{t("disbursedHint")}</Help>}
            value={item.disbursed}
            tone="auto"
          />
          <Figure
            label={t("myShare")}
            help={<Help label={t("myShare")}>{t("myShareHint")}</Help>}
            value={item.myShare}
            tone="auto"
            strong
          />
        </Figures>
      </Anchor>
      <Panel title={t("shares")}>
        {item.people.map((person, index) => {
          const pending = pendingOf(person);
          return (
            <View key={person} style={{ paddingBottom: pending ? 10 : 0 }}>
              <Row
                inset={false}
                title={name(person)}
                note={
                  pending && (
                    <OwesLine person={person} amount={pending} iPaid={iPaid} />
                  )
                }
                value={
                  <Money
                    value={item.shares[person] ?? "0.00"}
                    weight="semibold"
                  />
                }
                last={!!pending || index === item.people.length - 1}
              />
              {pending && (
                <Button
                  title={t("settle")}
                  variant="soft"
                  onPress={() =>
                    router.push(
                      `/sheet/sharing/settle?id=${item.id}&person=${encodeURIComponent(person)}` as never,
                    )
                  }
                />
              )}
            </View>
          );
        })}
      </Panel>
      {item.entryId && (
        <Panel title={t("linkedEntry")}>
          <Row
            inset={false}
            title={t("openEntry")}
            href={`/transactions/${item.entryId}`}
            last
          />
        </Panel>
      )}
    </Frame>
  );
}

function Obligation({ item }: { item: NonNullable<Detail["obligation"]> }) {
  const t = useTranslations("Sharing");
  const router = useRouter();
  const day = useSharingDay();
  const iReceive = item.creditor === me;
  const open = isPositive(item.open);
  return (
    <Frame
      id={item.id}
      kind="obligation"
      title={item.description}
      note={`${day(item.date)} · ${t(iReceive ? "receiveFrom" : "payTo", { name: iReceive ? item.debtor : item.creditor })}`}
      badge={t("obligationBadge")}
      open={open}
      state={t(open ? "stateOpen" : "obligationSettled")}
      settlements={item.settlements}
    >
      <Anchor>
        <Figures>
          <Figure
            label={t(iReceive ? "remainingReceive" : "remainingPay")}
            help={
              <Help label={t("obligationBadge")}>{t("obligationNote")}</Help>
            }
            value={item.open}
            tone="auto"
            strong
          />
          <Figure label={t("originalAmount")} value={item.amount} />
        </Figures>
      </Anchor>
      {open && (
        <Button
          title={t("settle")}
          onPress={() =>
            router.push(`/sheet/sharing/settle?id=${item.id}` as never)
          }
        />
      )}
    </Frame>
  );
}
