import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { usePlanningPage } from "@/lib/entity-selectors";

/** The goal in the address, with what the page knows about it. */
export function useGoal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = usePlanningPage("goals", "");
  const live = data?.view.items.find(({ goal }) => goal.id === id);
  // Archiving takes it off the list while the sheet is still closing.
  const [kept, setKept] = useState(live);
  if (live && live !== kept) setKept(live);
  return { data, item: live ?? kept, failed: !!error };
}
