import { Stack } from "expo-router";
import { useStackOptions } from "~/ui/navigation-options";

/** A link to a detail still has the tabs behind it to go back to. */
export const unstable_settings = { anchor: "(tabs)" };

/**
 * Everything that needs a session. The details of any area go over the tabs; every file of `sheet`
 * opens as a sheet, closed with the X or by dragging it down. New files need no entry here.
 */
export default function AppLayout() {
  return (
    <Stack screenOptions={useStackOptions()}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="sheet"
        options={{ presentation: "modal", headerShown: false }}
      />
    </Stack>
  );
}
