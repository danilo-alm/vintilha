import { openWeb } from "~/session/web";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import {
  useAccounts,
  useBalances,
  useGoalAllocations,
} from "@/lib/entity-selectors";
import { useAccountPlace } from "@/modules/accounts/components/account-place";
import { accountsPage } from "@/modules/accounts/read-models/accounts-page";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { appPath } from "~/navigation";
import { ShareBar, ShareMark, stepTone } from "~/ui/charts";
import { Chevron, InstitutionMark } from "~/ui/icon";
import {
  Anchor,
  BlockTitle,
  Button,
  Card,
  EmptyState,
  LoadError,
  Loading,
  Notice,
  Row,
  Screen,
} from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";

type Account = NonNullable<ReturnType<typeof useAccounts>["data"]>[number];
type Summary = NonNullable<ReturnType<typeof useBalances>["data"]>[number];
type Page = ReturnType<typeof accountsPage<Account, Summary>>;

/** The accounts in use, or the archived ones: how much there is, and where. */
export function AccountsCollection({
  archived = false,
}: {
  archived?: boolean;
}) {
  const accounts = useAccounts();
  const balances = useBalances();
  const kept = useGoalAllocations();
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const router = useRouter();
  if (accounts.error || balances.error)
    return (
      <LoadError
        retry={() => {
          accounts.retry();
          balances.retry();
        }}
      />
    );
  if (!accounts.data || !balances.data)
    return <Loading blocks={[220, 260, 160]} />;
  const page = accountsPage(accounts.data, balances.data, { archived, kept });
  if (page.list.length === 0)
    return (
      <Screen>
        {archived ? (
          <EmptyState
            title={t("emptyArchived")}
            note={t("emptyArchivedNote")}
          />
        ) : (
          <EmptyState
            title={t("empty")}
            note={t("emptyNote")}
            action={{
              title: t("new"),
              onPress: () => router.push("/sheet/accounts/new"),
            }}
          />
        )}
        {!archived && <Related count={0} />}
      </Screen>
    );
  const { missingCurrencies } = page;
  return (
    <Screen>
      {!archived && (
        <Anchor>
          <Total page={page} />
        </Anchor>
      )}
      {!archived &&
        page.unmatched.map((item) => (
          <Unmatched key={item.account.id} item={item} />
        ))}
      {!archived && page.withoutRate > 0 && (
        <Notice
          tone="warning"
          action={{
            title: extras("setRate"),
            onPress: () =>
              router.push(
                appPath(
                  `/sheet/accounts/rate${missingCurrencies.length === 1 ? `?currency=${missingCurrencies[0]}` : ""}`,
                ),
              ),
          }}
        >
          {extras("noRateNote", { count: page.withoutRate })}
        </Notice>
      )}
      {page.groups.map((group) => (
        <Group
          key={group.key}
          group={group}
          archived={archived}
          summaryOf={page.summaryOf}
        />
      ))}
      {!archived && <Related count={page.list.length} />}
    </Screen>
  );
}

function Total({ page }: { page: Page }) {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const { groups, list, total, missing, hasConverted } = page;
  // Every color of the bar is named beside it, with its value.
  const drawn = groups
    .filter(({ share }) => share > 0)
    .map(({ key, share }, index) => ({ key, share, tone: stepTone(index) }));
  return (
    <>
      <Text tone="muted-foreground">
        {extras("countToday", { count: list.length })}
      </Text>
      <Money size="total" weight="semibold" value={total} tone="auto" />
      {missing > 0 && <Text>{t("missingBalance", { count: missing })}</Text>}
      {hasConverted && (
        <Text size="small" tone="muted-foreground">
          {extras("convertedNote")}
        </Text>
      )}
      {groups.length > 1 && drawn.length > 0 && (
        <View style={{ marginTop: spacing[4], gap: spacing[3] }}>
          <ShareBar size="xl" parts={drawn} />
          <View style={{ gap: spacing[2] }}>
            {groups.map(({ key, amount }) => {
              const part = drawn.find((item) => item.key === key);
              return (
                <View
                  key={key}
                  accessible
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  {part && <ShareMark tone={part.tone} />}
                  <Text style={{ flex: 1 }}>{extras(`group_${key}`)}</Text>
                  <Money weight="semibold" value={amount} tone="auto" />
                </View>
              );
            })}
          </View>
        </View>
      )}
    </>
  );
}

/** The last statement of the bank says something else. */
function Unmatched({ item }: { item: Page["unmatched"][number] }) {
  const extras = useTranslations("AccountsExtras");
  const colors = useColors();
  const router = useRouter();
  const { account, currency } = item;
  return (
    <Pressable
      accessible
      accessibilityRole="link"
      onPress={() => router.push(appPath(`/app/accounts/${account.id}`))}
      style={({ pressed }) => pressed && { opacity: 0.8 }}
    >
      <Card
        style={{
          backgroundColor: colors["warning-soft"],
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[3],
        }}
      >
        <InstitutionMark
          institutionId={account.institutionId}
          type={account.type}
          size={32}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="semibold">
            {extras("unmatched", { name: account.nickname })}
          </Text>
          <Text size="small">
            {extras.rich(`unmatched_${item.result}`, {
              bank: () => (
                <Money
                  key="bank"
                  inline
                  value={item.bank}
                  currency={currency}
                />
              ),
              difference: () => (
                <Money
                  key="difference"
                  inline
                  value={item.difference}
                  currency={currency}
                />
              ),
            })}
          </Text>
        </View>
        <Chevron />
      </Card>
    </Pressable>
  );
}

function Group({
  group: { key, accounts, amount, kept },
  archived,
  summaryOf,
}: {
  group: Page["groups"][number];
  archived: boolean;
  summaryOf: Page["summaryOf"];
}) {
  const extras = useTranslations("AccountsExtras");
  return (
    <Card>
      <BlockTitle title={extras(`group_${key}`)}>
        {amount !== null && (
          <Money
            size="heading"
            weight="semibold"
            value={amount}
            tone="auto"
            style={{ flexShrink: 0 }}
          />
        )}
      </BlockTitle>
      <View>
        {!archived && (key !== "saved" || kept) && (
          <Text size="small" tone="muted-foreground">
            {key === "saved"
              ? extras.rich("keptNote", {
                  amount: () => <Money key="kept" inline value={kept} />,
                })
              : extras(`group_${key}Note`)}
          </Text>
        )}
        <View style={{ marginBottom: -10 }}>
          {accounts.map((account, index) => (
            <AccountRow
              key={account.id}
              account={account}
              summary={summaryOf(account.id)}
              last={index === accounts.length - 1}
            />
          ))}
        </View>
      </View>
    </Card>
  );
}

/** An account in its group: the whole line leads to it, and the only button is the next step. */
function AccountRow({
  account,
  summary,
  last,
}: {
  account: Account;
  summary?: Summary;
  last: boolean;
}) {
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const router = useRouter();
  const colors = useColors();
  const { place } = useAccountPlace()(account);
  const foreign = account.currency !== presentationCurrency;
  // Foreign balance without a known rate: it stays out of the total and says why.
  const withoutRate = foreign && !!summary?.balance && !summary.presentation;
  const own = (
    <Money
      size={foreign && summary?.presentation ? "small" : "field"}
      weight={foreign && summary?.presentation ? "regular" : "semibold"}
      value={summary?.balance ?? null}
      currency={summary?.currency}
      tone={foreign && summary?.presentation ? "muted-foreground" : "auto"}
    />
  );
  const warning = summary?.positions?.partial
    ? extras("positionsPartial")
    : withoutRate
      ? extras("noRateShort")
      : null;
  const action =
    account.archived || summary?.positions
      ? null
      : !summary?.reference
        ? {
            title: b("setReference"),
            href: `/sheet/accounts/${account.id}/balance`,
          }
        : withoutRate
          ? {
              title: extras("setRate"),
              href: `/sheet/accounts/rate?currency=${account.currency}`,
            }
          : null;
  return (
    <>
      <Row
        inset={false}
        last={last || !!action}
        href={`/app/accounts/${account.id}`}
        lead={
          <InstitutionMark
            institutionId={account.institutionId}
            type={account.type}
          />
        }
        title={
          <Text weight="medium" numberOfLines={2}>
            {account.nickname}
          </Text>
        }
        note={
          <>
            <Text size="small" tone="muted-foreground" numberOfLines={2}>
              {[
                account.favorite && t("favorite"),
                place,
                !!summary?.pendingCount &&
                  extras("pendingCount", { count: summary.pendingCount }),
              ]
                .filter(Boolean)
                .join(", ")}
            </Text>
            {warning && (
              <Text size="small" tone="warning">
                {warning}
              </Text>
            )}
          </>
        }
        value={
          foreign && summary?.presentation ? (
            <Money
              size="field"
              weight="semibold"
              value={summary.presentation}
              tone="auto"
            />
          ) : (
            own
          )
        }
        valueNote={foreign && summary?.presentation ? own : undefined}
      />
      {action && (
        <Button
          variant="soft"
          title={action.title}
          style={{
            alignSelf: "flex-start",
            minHeight: 44,
            marginLeft: 48,
            marginBottom: spacing[3],
          }}
          onPress={() => router.push(appPath(action.href))}
        />
      )}
      {action && !last && (
        <View style={{ height: 1, backgroundColor: colors.divider }} />
      )}
    </>
  );
}

/** What is about the accounts and is not needed every day. */
function Related({ count }: { count: number }) {
  const extras = useTranslations("AccountsExtras");
  return (
    <Card flush>
      <Row title={extras("ratesLink")} href="/accounts/rates" />
      {count > 1 && (
        <Row title={extras("order")} href="/sheet/accounts/order" />
      )}
      <Row
        title={extras("reconciliationLink")}
        onPress={() => openWeb("/app/reconciliation")}
      />
      <Row title={extras("archivedTitle")} href="/accounts/archived" last />
    </Card>
  );
}
