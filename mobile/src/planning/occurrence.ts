import { useLocalSearchParams } from "expo-router";
import { usePlanningPage } from "@/lib/entity-selectors";
import { addDays } from "@/modules/planning/domain/calendar";

/** One date of a series, named by the address: `[id]` is the series and `date` its day in it. */
export function useOccurrence() {
  const { id, date } = useLocalSearchParams<{ id: string; date: string }>();
  // The money may move some days after the date of the series, so the reading takes both.
  const query = usePlanningPage(
    "agenda",
    date
      ? new URLSearchParams({
          from: addDays(date, -1),
          to: addDays(date, 10),
        }).toString()
      : "",
  );
  const { data } = query;
  const item = data?.agenda.items.find(
    (one) => one.type === "occurrence" && one.refId === id && one.date === date,
  );
  const version = data?.recurrences.find(
    ({ recurrence }) => recurrence.id === id,
  )?.recurrence.version;
  return {
    data,
    failed: !!query.error,
    found:
      item?.occurrence && version
        ? { item, occurrence: item.occurrence, version }
        : null,
    url: `/api/planning/recurrences/${id}`,
    id,
    date,
  };
}
