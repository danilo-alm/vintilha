import { Stack } from "expo-router";
import { useStackOptions } from "~/ui/navigation-options";

/** The sheet has its own bar and its own steps, such as choosing from a list. */
export default function SheetLayout() {
  return <Stack screenOptions={useStackOptions()} />;
}
