import { View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFormatter, useLocale, useTranslations } from "use-intl";
import { useEntryDetail, useOpeningDates } from "@/lib/entity-selectors";
import { useMonthName, usePeriod } from "@/lib/use-day-month";
import {
  entryFacts,
  relatedHref,
} from "@/modules/transactions/presentation/entry-detail";
import { labelHref } from "@/modules/transactions/presentation/filters-query";
import { payeeHref } from "@/modules/transactions/presentation/payee-href";
import { ledgerRows } from "@/modules/transactions/read-models/ledger-rows";
import { hasPayee } from "@/modules/transactions/read-models/payees";
import { Attachments } from "~/entries/attachments";
import { EntryRow } from "~/entries/entry-row";
import { useEntryWrites } from "~/entries/entry-writes";
import { PayeeCard } from "~/entries/payee-parts";
import { FactRow, labelMark } from "~/entries/pieces";
import { appPath } from "~/navigation";
import { barIcons } from "~/ui/bar-icons";
import { StateDot } from "~/ui/charts";
import { HeaderActions } from "~/ui/header-actions";
import { InstitutionMark, Sign } from "~/ui/icon";
import {
  Anchor,
  BlockTitle,
  Button,
  Card,
  EmptyState,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text } from "~/ui/text";

type Page = Extract<
  NonNullable<ReturnType<typeof useEntryDetail>["data"]>,
  { missing: false }
>["page"];

export default function EntryDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const query = useEntryDetail(id, "");
  const writes = useEntryWrites();
  const monthName = useMonthName();
  const title = <Stack.Screen options={{ title: t("entryShort") }} />;
  if (query.error)
    return (
      <>
        {title}
        <LoadError retry={query.retry} />
      </>
    );
  if (!query.data || (query.data.missing && writes.removing))
    return (
      <>
        {title}
        <Loading blocks={[190, 260, 120]} />
      </>
    );
  if (query.data.missing)
    return (
      <>
        {title}
        <Screen>
          <EmptyState title={t("entryNotFound")} note={t("notFound")} />
        </Screen>
      </>
    );
  const { page } = query.data;
  const { entry, files } = page;
  return (
    <>
      {title}
      <HeaderActions>
        <Stack.Toolbar.Menu
          icon={barIcons.more}
          iconRenderingMode="template"
          accessibilityLabel={l("more")}
        >
          <Stack.Toolbar.MenuAction
            icon="pencil"
            onPress={() =>
              router.push(`/sheet/transactions/${entry.id}/edit` as never)
            }
          >
            {t("edit")}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="trash"
            destructive
            disabled={writes.pending}
            onPress={() =>
              writes.remove(
                {
                  id: entry.id,
                  version: entry.version,
                  reconciled: !!entry.reconciliationId,
                  merged: !!entry.mergedFrom,
                },
                () => router.back(),
              )
            }
          >
            {x("deleteConfirm")}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </HeaderActions>
      <Screen typing={false}>
        {writes.error && <Notice tone="danger">{t(writes.error)}</Notice>}
        <Hero page={page} />
        {entry.cardPayment && (
          <Notice
            tone="info"
            action={{
              title: t("cardPaymentLink", {
                cycle: monthName(entry.cardPayment.cycle),
              }),
              onPress: () =>
                router.push(
                  appPath(
                    `/app/cards/${entry.cardPayment!.cardId}?invoice=${entry.cardPayment!.cycle}`,
                  ),
                ),
            }}
          >
            {t("cardPaymentNote")}
          </Notice>
        )}
        {page.legs.some((leg) => leg.converted.value === null) && (
          <Notice
            tone="warning"
            action={{
              title: x("rateAction"),
              onPress: () => router.push(appPath("/app/accounts/rates")),
            }}
          >
            {x("noRateNote")}
          </Notice>
        )}
        <Facts page={page} />
        <Splits page={page} />
        <Transfer page={page} writes={writes} />
        <Attachments entryId={entry.id} files={files} />
        <Related page={page} />
      </Screen>
    </>
  );
}

/** How much, what it was, when it moved and whether it already counts. */
function Hero({ page: { entry } }: { page: Page }) {
  const l = useTranslations("Ledger");
  const x = useTranslations("LedgerExtras");
  const format = useFormatter();
  const openings = useOpeningDates();
  const { transfer, outward, value, state, weekend } = entryFacts(
    entry,
    openings.get(entry.accountId),
  );
  return (
    <Anchor style={{ gap: 8 }}>
      <Text size="heading" weight="semibold" accessibilityRole="header">
        {entry.description}
      </Text>
      <Money
        size="total"
        weight="semibold"
        value={value}
        currency={entry.currency}
      />
      <Text tone="muted-foreground">
        {l(transfer ? "movedOn" : outward ? "leftOn" : "enteredOn", {
          weekend: String(weekend),
          date: format
            .dateTime(new Date(`${entry.date}T12:00:00Z`), {
              dateStyle: "full",
              timeZone: "UTC",
            })
            .replace("-feira", ""),
        })}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <StateDot state={entry.status === "pending" ? "plan" : "done"} />
        <Text tone="muted-foreground" style={{ flex: 1 }}>
          {l(state)}
        </Text>
      </View>
      {!!entry.reconciliationId && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Sign
            name={{ ios: "checkmark.shield", android: "verified_user" }}
            size={14}
            tone="success"
          />
          <Text tone="success">{x("reconciled")}</Text>
        </View>
      )}
    </Anchor>
  );
}

function Facts({ page }: { page: Page }) {
  const { entry, accounts, labels, legs } = page;
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const x = useTranslations("LedgerExtras");
  const accountT = useTranslations("AccountFlow");
  const locale = useLocale();
  const { day } = usePeriod();
  const { renamedFrom } = entryFacts(entry);
  const category = labels.find((label) => label.id === entry.categoryId);
  const tags = labels.filter((label) => entry.tagIds.includes(label.id));
  const moved = entry.kind === "adjustment" || entry.kind === "reimbursement";
  const classifiable =
    (entry.kind === "income" || entry.kind === "expense") &&
    !entry.cardPayment &&
    !entry.splits?.length;
  const { original } = entry.origin;
  const rate = (text: string) =>
    locale.startsWith("pt") ? text.replace(".", ",") : text;
  return (
    <Card flush>
      {legs.map((leg, index) => {
        const account = accounts.find((item) => item.id === leg.accountId);
        const foreign = leg.currency !== "BRL";
        const converted = foreign && leg.converted.value !== null;
        return (
          <FactRow
            key={leg.accountId}
            label={legs.length > 1 ? l(index ? "to" : "from") : l("account")}
            value={account?.nickname ?? accountT("noInstitution")}
            href={account && `/app/accounts/${account.id}`}
            lead={
              account && (
                <InstitutionMark
                  size={22}
                  institutionId={account.institutionId}
                  type={account.type}
                />
              )
            }
            hint={
              [
                legs.length > 1 && day(leg.date),
                converted &&
                  x("rateApplied", {
                    rate: rate(leg.converted.rate ?? ""),
                    date: day(leg.converted.rateDate ?? leg.date),
                  }),
                converted && leg.converted.source,
              ]
                .filter(Boolean)
                .join(", ") || undefined
            }
            aside={
              (legs.length > 1 || foreign) && (
                <View style={{ alignItems: "flex-end" }}>
                  <Money
                    signed
                    weight="medium"
                    value={leg.amount}
                    currency={leg.currency}
                  />
                  {converted && (
                    <Money
                      size="small"
                      tone="muted-foreground"
                      value={leg.converted.value}
                    />
                  )}
                </View>
              )
            }
          />
        );
      })}
      {classifiable && (
        <FactRow
          label={t("categoryId")}
          value={category?.name ?? t("uncategorized")}
          tone={category ? undefined : "warning"}
          lead={labelMark(category)}
          href={labelHref(category)}
        />
      )}
      {!!entry.payee && (
        <FactRow
          label={t("payee")}
          value={entry.payee}
          hint={
            renamedFrom ? x("originalName", { name: renamedFrom }) : undefined
          }
          href={hasPayee(entry) ? payeeHref(entry.payee) : undefined}
        />
      )}
      {tags.map((tag) => (
        <FactRow
          key={tag.id}
          label={t("tag")}
          value={tag.name}
          lead={labelMark(tag)}
          href={labelHref(tag)}
        />
      ))}
      {!!entry.notes && <FactRow label={t("notes")} value={entry.notes} />}
      {entry.origin.method && (
        <FactRow
          label={x("method")}
          value={x(`method_${entry.origin.method}`)}
          hint={
            original.description !== entry.description
              ? x("statementText", { text: original.description })
              : undefined
          }
        />
      )}
      <FactRow
        last
        label={t("kind")}
        value={l("kindIn", {
          kind: t(`kindOne_${entry.kind}`),
          currency: entry.currency,
          name:
            new Intl.DisplayNames(locale, { type: "currency" })
              .of(entry.currency)
              ?.toLocaleLowerCase(locale) ?? entry.currency,
        })}
        hint={
          moved
            ? `${x(entry.direction === "out" ? "directionOut" : "directionIn")}. ${x("kindNote")}`
            : undefined
        }
      />
    </Card>
  );
}

function Splits({ page: { entry, labels } }: { page: Page }) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const parts = entry.splits;
  if (!parts?.length) return null;
  return (
    <Panel title={x("splitInto", { count: parts.length })}>
      {parts.map((part, index) => {
        const label = labels.find(({ id }) => id === part.categoryId);
        return (
          <Row
            key={part.id}
            inset={false}
            last={index === parts.length - 1}
            lead={labelMark(label)}
            title={label?.name ?? t("uncategorized")}
            note={part.note || undefined}
            href={labelHref(label)}
            value={
              <Money
                weight="semibold"
                value={part.amount}
                currency={entry.currency}
              />
            }
          />
        );
      })}
    </Panel>
  );
}

/** Two records that may be, or already are, the two ends of one transfer. */
function Transfer({
  page: { entry, accounts, match, other },
  writes,
}: {
  page: Page;
  writes: ReturnType<typeof useEntryWrites>;
}) {
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const { day } = usePeriod();
  const end = (
    item: {
      id: string;
      description: string;
      accountId: string;
      date: string;
      amount: string;
      currency: string;
    },
    caption: string,
    last: boolean,
  ) => (
    <Row
      inset={false}
      last={last}
      title={item.description}
      note={`${caption}, ${accounts.find(({ id }) => id === item.accountId)?.nickname ?? ""}`}
      href={item.id === entry.id ? undefined : `/app/transactions/${item.id}`}
      value={
        <Money weight="semibold" value={item.amount} currency={item.currency} />
      }
      valueNote={day(item.date)}
    />
  );
  if (match && other) {
    const [outflow, inflow] =
      entry.id === match.outflowId ? [entry, other] : [other, entry];
    return (
      <Panel title={x("transferHypothesis")}>
        <Text size="small" tone="muted-foreground">
          {x("transferHypothesisNote")}
        </Text>
        {end(outflow, x("transferOutEnd"), false)}
        {end(inflow, x("transferInEnd"), true)}
        <Text size="small" tone="muted-foreground" style={{ marginBottom: 10 }}>
          {x("transferDays", { days: match.daysApart })}
        </Text>
        <Button
          variant="soft"
          title={x("transferLink")}
          pending={writes.pending}
          onPress={() =>
            writes.link({ outflow, inflow }, (id) => {
              if (id !== entry.id)
                router.replace(`/transactions/${id}` as never);
            })
          }
        />
      </Panel>
    );
  }
  if (!entry.mergedFrom || !entry.mergedEnd) return null;
  return (
    <Panel title={x("transferMerged")}>
      <Text size="small" tone="muted-foreground">
        {x("transferMergedNote")}
      </Text>
      {end(
        {
          ...entry.mergedFrom,
          id: entry.id,
          accountId: entry.accountId,
          date: entry.date,
        },
        x("transferOutEnd"),
        false,
      )}
      {/* It lives inside this record now: there is no page of its own. */}
      {end({ ...entry.mergedEnd, id: entry.id }, x("transferInEnd"), true)}
      <Button
        variant="soft"
        title={x("transferUnlink")}
        pending={writes.pending}
        onPress={() => writes.unlink(entry.id)}
        style={{ marginTop: 6 }}
      />
    </Panel>
  );
}

/** The other movements of the same payee, category or account. */
function Related({
  page: { entry, accounts, labels, related },
}: {
  page: Page;
}) {
  const x = useTranslations("LedgerExtras");
  const monthName = useMonthName();
  if (!related) return null;
  if (related.by === "payee" && hasPayee(entry))
    return <PayeeCard name={related.name} except={[entry.id]} />;
  const { result } = related;
  const rows = ledgerRows(result.entries, [
    ...result.evidence,
    ...result.pending,
    ...result.unconverted,
  ]);
  return (
    <Card flush>
      <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6 }}>
        <BlockTitle
          title={
            related.by === "payee"
              ? x("relatedPayee", { name: related.name })
              : related.by === "account"
                ? x("relatedAccount", { name: related.name })
                : x("relatedCategory", {
                    name: related.name,
                    month: monthName(related.month ?? entry.date, "bare"),
                  })
          }
          href={relatedHref(entry, related)}
          action={x("relatedAll")}
        />
      </View>
      {rows.map((row, index) => (
        <EntryRow
          key={row.entry.id}
          row={row}
          first={index === 0}
          accounts={new Map(accounts.map((item) => [item.id, item]))}
          labels={new Map(labels.map((item) => [item.id, item]))}
        />
      ))}
    </Card>
  );
}
