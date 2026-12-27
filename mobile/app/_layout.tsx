import "~/polyfills";
import { useEffect, useMemo } from "react";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SessionProvider, useSession } from "~/session/session";
import {
  PreferencesProvider,
  useColors,
  usePreferences,
} from "~/ui/preferences";

void SplashScreen.preventAutoHideAsync();

function Routes() {
  const { status } = useSession();
  const { scheme } = usePreferences();
  const colors = useColors();
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
    void SplashScreen.hideAsync();
  }, [colors.background]);
  // The native bars take light or dark glass from this theme, not from the system.
  const theme = useMemo(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        text: colors.foreground,
      },
    };
  }, [scheme, colors]);
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Protected guard={status === "in"}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={status !== "in"}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreferencesProvider>
        <SessionProvider>
          <Routes />
        </SessionProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );
}
