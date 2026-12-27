import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import { useLedgerSupport, useMovementSupport } from "@/lib/entity-selectors";
import { kinds } from "@/modules/transactions/domain/ledger";
import { MovementForm } from "~/entries/movement-form";
import { PendingSheet } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { EmptyState, Notice } from "~/ui/layout";

/** `accountId` takes an account or a card; without it, the usual place. */
export default function NewEntry() {
  const t = useTranslations("LedgerFlow");
  const extras = useTranslations("OverviewExtras");
  const a = useTranslations("Areas");
  const router = useRouter();
  const { accountId, kind } = useLocalSearchParams<{
    accountId?: string;
    kind?: string;
  }>();
  const { data, error, retry } = useLedgerSupport();
  const { cards } = useMovementSupport();
  if (error)
    return (
      <Sheet title={t("new")}>
        <Notice
          tone="danger"
          action={{ title: extras("retry"), onPress: retry }}
        >
          {extras("loadError")}
        </Notice>
      </Sheet>
    );
  if (!data) return <PendingSheet title={t("new")} />;
  if (!data.accounts.length && !cards.length)
    return (
      <Sheet title={t("new")}>
        <EmptyState
          title={t("firstAccountTitle")}
          note={t("firstAccountNote")}
          action={{
            title: a("firstAccount"),
            onPress: () => router.replace("/sheet/accounts/new"),
          }}
        />
      </Sheet>
    );
  return (
    <MovementForm
      accounts={data.accounts}
      labels={data.labels}
      today={todayInBrazil()}
      initialKind={kinds.find((item) => item === kind)}
      initialPlaceId={
        [...data.accounts, ...cards].find(({ id }) => id === accountId)?.id
      }
    />
  );
}
