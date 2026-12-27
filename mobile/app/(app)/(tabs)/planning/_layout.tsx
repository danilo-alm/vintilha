import { Stack } from "expo-router";
import { useStackOptions } from "~/ui/navigation-options";

export default function AreaLayout() {
  return <Stack screenOptions={useStackOptions({ area: true })} />;
}
