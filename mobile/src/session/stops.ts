export type StopState = "done" | "today" | "plan";

/** The first thing still missing is where one is; the last stop is the button, never behind. */
export function stopStates(filled: readonly boolean[]): StopState[] {
  const missing = filled.indexOf(false);
  const here = missing < 0 ? filled.length : missing;
  return [...filled, false].map((_, index) =>
    index < here ? "done" : index === here ? "today" : "plan",
  );
}
