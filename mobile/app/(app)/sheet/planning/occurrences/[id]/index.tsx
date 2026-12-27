import { useState } from "react";
import { Alert, View } from "react-native";
import { useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { IncomeIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { useDayMonth } from "@/lib/use-day-month";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import { useWrite } from "~/data/use-write";
import { BigMoney, DateField, FieldGroup, SelectField } from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { useOccurrence } from "~/planning/occurrence";
import {
  accountOption,
  ActionRow,
  SheetWaiting,
  useCloseSheet,
} from "~/planning/parts";
import { IconTile, labelIconOf } from "~/ui/icon";
import { Badge, Notice, Row } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

type State = ReturnType<typeof useOccurrence>;

/** One date of a series: register it, link it, change only this one or skip it. */
export default function Occurrence() {
  const t = useTranslations("Planning");
  const state = useOccurrence();
  const { found, data, failed } = state;
  if (!found || !data)
    return (
      <SheetWaiting title={t("nav_agenda")} loading={!data} failed={failed} />
    );
  return found.item.status === "realized" ? (
    <Realized {...state} found={found} data={data} />
  ) : (
    // A new amount for this date starts the form again.
    <Expected
      key={found.occurrence.amount}
      {...state}
      found={found}
      data={data}
    />
  );
}

type Ready = Omit<State, "found" | "data"> & {
  found: NonNullable<State["found"]>;
  data: NonNullable<State["data"]>;
};

function Head({ found, data }: Pick<Ready, "found" | "data">) {
  const p = useTranslations("Plans");
  const format = useFormatter();
  const { item, occurrence } = found;
  const income = occurrence.kind === "income";
  const icon = data.categories.find(({ id }) => id === item.categoryId)?.icon;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <IconTile
        icon={
          income && !icon ? IncomeIcon : labelIconOf(icon ?? "uncategorized")
        }
      />
      <View style={{ flex: 1 }}>
        <Text size="heading" weight="semibold">
          {item.title}
        </Text>
        <Text tone="muted-foreground">
          {p(income ? "expectedOn" : "dueOn", {
            date: format.dateTime(new Date(`${item.date}T12:00:00Z`), {
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            }),
          })}
        </Text>
      </View>
    </View>
  );
}

function Realized({ found, data, url, date }: Ready) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const x = useTranslations("PlanningExtras");
  const router = useRouter();
  const close = useCloseSheet();
  const { pending, error, send } = useWrite();
  const { item, occurrence, version } = found;
  const income = occurrence.kind === "income";
  return (
    <Sheet title={p(income ? "received" : "paid")} error={error}>
      <Head found={found} data={data} />
      <View style={{ alignItems: "center", gap: 6 }}>
        <Money size="total" weight="semibold" value={item.amount} />
        <Badge tone="success">{p(income ? "received" : "paid")}</Badge>
      </View>
      <FieldGroup>
        <ActionRow
          icon={{ ios: "arrow.up.forward.square", android: "open_in_new" }}
          title={x("openEntry")}
          onPress={() => {
            close();
            router.push(`/transactions/${occurrence.entryId}` as never);
          }}
        />
        <ActionRow
          last
          icon={{ ios: "personalhotspot.slash", android: "link_off" }}
          title={t("unlink")}
          pending={pending}
          onPress={async () => {
            if (await send(url, "PATCH", { action: "unlink", version, date }))
              close();
          }}
        />
      </FieldGroup>
    </Sheet>
  );
}

function Expected({ found, data, url, id, date }: Ready) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const x = useTranslations("PlanningExtras");
  const cards = useTranslations("Cards");
  const m = useTranslations("Mobile");
  const common = useTranslations("Common");
  const router = useRouter();
  const close = useCloseSheet();
  const day = useDayMonth();
  const { pending, error, send } = useWrite();
  const { item, occurrence, version } = found;
  const { today } = data;
  const income = occurrence.kind === "income";
  // Payments are recorded in BRL, so only these accounts are offered.
  const accounts = data.accounts.filter(
    ({ archived, currency }) => !archived && currency === "BRL",
  );
  const [requestId] = useState(() => crypto.randomUUID());
  // A future bill paid in advance left the account today, not on its due date.
  const [paidOn, setPaidOn] = useState(
    item.effectiveDate <= today ? item.effectiveDate : today,
  );
  const [value, setValue] = useState(occurrence.amount);
  const [accountId, setAccount] = useState(
    accounts.find((one) => one.id === occurrence.accountId)?.id ??
      accounts[0]?.id ??
      "",
  );
  const [refused, setRefused] = useState(false);
  const [action, setAction] = useState("");
  const paid = positiveAmount(value);
  const candidates = item.candidates ?? [];
  const run = async (name: string, body: object) => {
    setAction(name);
    if (await send(url, "PATCH", { action: name, version, date, ...body }))
      return true;
    return false;
  };
  const pay = async () => {
    if (!paid) return setRefused(true);
    setAction("pay");
    const saved = await send(`${url}/pay`, "POST", {
      requestId,
      date,
      paidOn,
      amount: paid,
      accountId,
    });
    if (saved) close();
  };
  return (
    <Sheet
      title={x(income ? "markReceived" : "markPaid")}
      onSave={accounts.length ? () => void pay() : undefined}
      saving={pending}
      error={error}
    >
      <Head found={found} data={data} />
      {accounts.length === 0 && (
        <Notice tone="warning">{cards("payNeedsAccount")}</Notice>
      )}
      {candidates.length > 0 && (
        <>
          <Notice tone="warning">{m("payCandidates")}</Notice>
          <FieldGroup title={t("linkEntry")}>
            {candidates.map((entry, index) => (
              <Row
                key={entry.id}
                chevron={false}
                last={index === candidates.length - 1}
                title={entry.description}
                note={day(entry.date)}
                value={<Money weight="semibold" value={entry.amount} />}
                onPress={async () => {
                  if (await run("link", { entryId: entry.id })) close();
                }}
              />
            ))}
          </FieldGroup>
        </>
      )}
      {accounts.length > 0 && (
        <>
          <BigMoney
            label={p(income ? "receivedQuestion" : "paidQuestion")}
            value={value}
            autoFocus={false}
            onChange={setValue}
            error={refused && !paid ? cards("amountError") : null}
          />
          <FieldGroup
            note={[
              occurrence.amountType === "estimated" && x("payEstimated"),
              p("payEffect"),
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <DateField
              label={cards("payWhen")}
              value={paidOn}
              onChange={setPaidOn}
            />
            <SelectField
              label={income ? p("arrivedIn") : cards("payFrom")}
              options={accounts.map(accountOption)}
              value={accountId}
              onChange={setAccount}
            />
          </FieldGroup>
        </>
      )}
      <FieldGroup>
        <ActionRow
          icon={{ ios: "pencil", android: "edit" }}
          title={t("changeAmount")}
          onPress={() =>
            router.push(
              `/sheet/planning/occurrences/${id}/amount?date=${date}` as never,
            )
          }
        />
        {occurrence.overridden && (
          <ActionRow
            icon={{ ios: "arrow.uturn.backward", android: "undo" }}
            title={t("restoreAmount")}
            pending={pending && action === "restoreOccurrence"}
            onPress={() => void run("restoreOccurrence", {})}
          />
        )}
        <ActionRow
          last
          icon={{ ios: "forward.end", android: "skip_next" }}
          title={t("skip")}
          pending={pending && action === "skip"}
          onPress={() =>
            // It leaves the agenda, and with it the way back.
            Alert.alert(m("skipTitle", { name: item.title }), m("skipNote"), [
              { text: common("cancel"), style: "cancel" },
              {
                text: t("skip"),
                style: "destructive",
                onPress: async () => {
                  if (await run("skip", {})) close();
                },
              },
            ])
          }
        />
      </FieldGroup>
      <View style={{ height: spacing[2] }} />
    </Sheet>
  );
}
