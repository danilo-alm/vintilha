import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { Segmented } from "~/forms/fields";
import { AgendaScreen } from "~/planning/agenda-screen";
import { PlanningArea } from "~/planning/area";
import { BudgetsScreen } from "~/planning/budgets-screen";
import { GoalsScreen } from "~/planning/goals-screen";
import { ProjectionScreen } from "~/planning/projection-screen";
import { AreaTitle } from "~/ui/header-actions";

const areas = [
  ["agenda", "nav_agenda"],
  ["budgets", "tab_budgets"],
  ["goals", "nav_goals"],
  ["projection", "nav_projection"],
] as const;
type Area = (typeof areas)[number][0];

/** The four areas of the planning, as on the web: the agenda first, the others one touch away. */
export default function Planning() {
  const t = useTranslations("Planning");
  const router = useRouter();
  const asked = useLocalSearchParams<{ area?: string }>().area;
  const area: Area = areas.find(([id]) => id === asked)?.[0] ?? "agenda";
  return (
    <>
      <Stack.Screen options={{ title: t("title") }} />
      <AreaTitle>{t("title")}</AreaTitle>
      <PlanningArea
        value={
          <Segmented
            label={t("sections")}
            options={areas.map(([value, name]) => ({ value, label: t(name) }))}
            value={area}
            onChange={(next) => router.setParams({ area: next })}
          />
        }
      >
        {area === "agenda" ? (
          <AgendaScreen />
        ) : area === "budgets" ? (
          <BudgetsScreen start="limits" />
        ) : area === "goals" ? (
          <GoalsScreen />
        ) : (
          <ProjectionScreen />
        )}
      </PlanningArea>
    </>
  );
}
