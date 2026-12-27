import { createContext, use, type ReactNode } from "react";
import { Stack } from "expo-router";

const Strip = createContext<ReactNode>(null);

/** The areas inside the tab: what goes on top of each one is the way to the others. */
export const PlanningArea = Strip.Provider;

/** The way to the other areas; an area opened on its own page has none. */
export const useAreaStrip = () => use(Strip);

/** The name of an area opened on its own page. In the tab, the name is the one of the tab. */
export function PlanningTitle({ children }: { children: string }) {
  return useAreaStrip() ? null : <Stack.Screen options={{ title: children }} />;
}
