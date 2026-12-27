import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import { useLedgerSupport } from "@/lib/entity-selectors";
import { useMonthName } from "@/lib/use-day-month";
import { institutions } from "@/modules/institutions/catalog";
import {
  filtersSchema,
  uncategorizedCategory,
} from "@/modules/transactions/contracts/validation";
import { categoriesInOrder } from "@/modules/transactions/domain/categories";
import { kinds, statuses } from "@/modules/transactions/domain/ledger";
import { filtersFromQuery } from "@/modules/transactions/presentation/filters-query";
import {
  inEveryDate,
  inMonth,
  wholeMonth,
} from "@/modules/transactions/presentation/ledger-period";
import { offeredFilters, type FilterKey } from "~/entries/filters";
import { labelMark } from "~/entries/pieces";
import {
  DateField,
  FieldGroup,
  MoneyField,
  Segmented,
  SelectField,
} from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { InstitutionMark } from "~/ui/icon";
import { Button } from "~/ui/layout";

/** Which movements the list shows. */
export default function Filters() {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const l = useTranslations("Ledger");
  const flow = useTranslations("EntryFlow");
  const router = useRouter();
  const monthName = useMonthName();
  const support = useLedgerSupport().data;
  const today = todayInBrazil();
  const [choice] = useState(offeredFilters);
  const [text, setText] = useState(choice?.query ?? "");
  const [tried, setTried] = useState(false);
  const query = new URLSearchParams(text);
  const value = (key: string) => query.get(key) ?? "";
  const put = (next: URLSearchParams) => setText(next.toString());
  const set = (key: FilterKey, wanted: string) => {
    const next = new URLSearchParams(query);
    if (wanted) next.set(key, wanted);
    else next.delete(key);
    put(next);
  };
  const month = wholeMonth(value("from"), value("to"));
  const [lastMonth] = useState(month ?? today.slice(0, 7));
  const span = month
    ? "month"
    : value("from") || value("to")
      ? "dates"
      : "every";
  // A whole month typed day by day stays on the days until the person leaves them.
  const [picking, setPicking] = useState(span === "dates");
  const by = picking ? "dates" : span;
  const invalid = !filtersSchema.safeParse(filtersFromQuery(query)).success;
  const labels = support?.labels ?? [];
  const tags = labels.filter(({ type }) => type === "tag");
  const any = (key: "all" | "allFeminine") => ({ value: "", label: t(key) });
  const accountIds = query.getAll("accountIds");

  return (
    <Sheet
      title={l("filters")}
      errorText={tried && invalid ? t("fieldError") : null}
      onSave={() => {
        if (invalid) return setTried(true);
        choice?.onApply(query);
        router.back();
      }}
    >
      <FieldGroup title={l("period")}>
        <View style={{ padding: spacing[3] }}>
          <Segmented
            label={l("period")}
            value={by}
            onChange={(next) => {
              setPicking(next === "dates");
              if (next === "every") put(inEveryDate(query));
              else if (next === "month" || !(value("from") && value("to")))
                put(inMonth(query, lastMonth));
            }}
            options={[
              { value: "month", label: capital(monthName(lastMonth)) },
              { value: "every", label: t("all") },
              { value: "dates", label: flow("otherDate") },
            ]}
          />
        </View>
        {by === "dates" && (
          <>
            <DateField
              label={t("from")}
              value={value("from") || today}
              onChange={(day) => set("from", day)}
            />
            <DateField
              label={t("to")}
              value={value("to") || today}
              onChange={(day) => set("to", day)}
            />
          </>
        )}
      </FieldGroup>
      <FieldGroup>
        <SelectField
          label={t("kind")}
          value={value("kind")}
          onChange={(kind) => set("kind", kind)}
          options={[
            any("all"),
            ...kinds.map((kind) => ({
              value: kind,
              label: t(`kindOne_${kind}`),
            })),
          ]}
        />
        <SelectField
          label={t("status")}
          value={value("status")}
          onChange={(status) => set("status", status)}
          options={[
            any("all"),
            ...statuses.map((status) => ({ value: status, label: t(status) })),
          ]}
        />
        <SelectField
          label={x("account")}
          // With several accounts none of the options is the answer.
          value={
            accountIds.length > 1
              ? null
              : value("accountId") || (accountIds[0] ?? "")
          }
          placeholder={
            accountIds.length > 1
              ? `${accountIds.length} ${x("accountsUnit")}`
              : undefined
          }
          onChange={(id) => {
            const next = new URLSearchParams(query);
            next.delete("accountIds");
            next.delete("accountId");
            if (id) next.set("accountId", id);
            put(next);
          }}
          options={[
            { value: "", label: x("allAccounts") },
            ...(support?.accounts ?? []).map((account) => ({
              value: account.id,
              label: account.nickname,
              note: account.archived ? t("archived") : undefined,
              mark: (
                <InstitutionMark
                  size={24}
                  institutionId={account.institutionId}
                  type={account.type}
                />
              ),
            })),
          ]}
        />
        <SelectField
          label={t("categoryId")}
          value={value("categoryId")}
          onChange={(id) => set("categoryId", id)}
          options={[
            any("allFeminine"),
            {
              value: uncategorizedCategory,
              label: t("uncategorized"),
              mark: labelMark(),
            },
            ...categoriesInOrder(
              labels.filter(({ type }) => type === "category"),
            ).map((label) => ({
              value: label.id,
              label: label.path,
              mark: labelMark(label),
            })),
          ]}
        />
        {tags.length > 0 && (
          <SelectField
            label={t("tag")}
            value={value("tagId")}
            onChange={(id) => set("tagId", id)}
            options={[
              any("allFeminine"),
              ...tags.map((tag) => ({
                value: tag.id,
                label: tag.name,
                mark: labelMark(tag),
              })),
            ]}
          />
        )}
      </FieldGroup>
      <FieldGroup>
        <MoneyField
          label={t("min")}
          value={value("min")}
          onChange={(min) => set("min", min)}
        />
        <MoneyField
          label={t("max")}
          value={value("max")}
          onChange={(max) => set("max", max)}
        />
        <SelectField
          label={t("institutionId")}
          value={value("institutionId")}
          onChange={(id) => set("institutionId", id)}
          options={[
            any("allFeminine"),
            ...institutions.map((bank) => ({
              value: bank.id,
              label: bank.name,
              mark: <InstitutionMark size={24} institutionId={bank.id} />,
            })),
          ]}
        />
        <SelectField
          label={t("origin")}
          value={value("origin")}
          onChange={(origin) => set("origin", origin)}
          options={[
            any("allFeminine"),
            { value: "manual", label: t("manual") },
            { value: "import", label: x("originImport") },
            { value: "reconciliation", label: x("originReconciliation") },
          ]}
        />
      </FieldGroup>
      <Button
        variant="ghost"
        title={t("reset")}
        onPress={() => {
          setPicking(false);
          put(inMonth(new URLSearchParams(), today.slice(0, 7)));
        }}
      />
    </Sheet>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
