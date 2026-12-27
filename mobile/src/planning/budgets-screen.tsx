import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { Chips } from "./parts";
import { PlanningTitle, useAreaStrip } from "~/planning/area";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import { LoadError, Loading, Screen } from "~/ui/layout";
import { MonthSwitcher } from "~/ui/month-switcher";
import { usePlanningPage } from "@/lib/entity-selectors";
import { Envelopes } from "./envelopes";
import { Limits } from "./limits";

type Method = "limits" | "envelopes";

/** Limits and envelopes are two optional ways of budgeting, on the same month. */
export function BudgetsScreen({ start }: { start: Method }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const x = useTranslations("PlanningExtras");
  const params = useLocalSearchParams<{ month?: string }>();
  const [method, setMethod] = useState(start);
  const [month, setMonth] = useState(params.month);
  const query = month ? `month=${month}` : "";
  const limits = usePlanningPage("budgets", query);
  const envelopes = usePlanningPage("envelopes", query);
  const strip = useAreaStrip();
  const title = <PlanningTitle>{p("limitsTitle")}</PlanningTitle>;
  const failed = limits.error ? limits : envelopes.error ? envelopes : null;
  if (failed)
    return (
      <>
        {title}
        <LoadError head={strip} retry={failed.retry} />
      </>
    );
  if (!limits.data || !envelopes.data)
    return (
      <>
        {title}
        <Loading head={strip} blocks={[32, 44, 200, 320]} />
      </>
    );
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        {strip}
        <View style={{ gap: spacing[2] }}>
          <Chips
            label={x("methodLabel")}
            options={[
              { value: "limits", label: x("methodLimits") },
              { value: "envelopes", label: x("methodEnvelopes") },
            ]}
            value={method}
            onChange={setMethod}
          />
          <MonthSwitcher month={limits.data.month} onChange={setMonth} />
        </View>
        {method === "limits" ? (
          <Limits view={limits.data} />
        ) : (
          <Envelopes view={envelopes.data} />
        )}
      </Screen>
      <FloatingAdd
        add={
          method === "limits"
            ? { label: t("newBudget"), href: "/sheet/planning/budgets/new" }
            : {
                label: x("envelopeNew"),
                href: `/sheet/planning/envelopes/new?month=${envelopes.data.month}`,
              }
        }
      />
    </>
  );
}
