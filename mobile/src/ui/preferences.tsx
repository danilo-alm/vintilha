import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AccessibilityInfo, Appearance, useColorScheme } from "react-native";
import { getLocales } from "expo-localization";
import * as SecureStore from "expo-secure-store";
import { IntlProvider } from "use-intl";
import { isLocale, type Locale } from "@/i18n/config";
import { getMessagesForLocale } from "@/i18n/messages";
import {
  mainOnDarkColors,
  entranceColors,
  nightColors,
  pageColors,
  type ColorToken,
  type Contrast,
} from "@/design/tokens";

export type ThemeChoice = "system" | "light" | "dark";
export type ContrastChoice = "system" | "standard" | "more";
/** How the app looks on this device: neither financial nor part of the account. */
interface Preferences {
  theme: ThemeChoice;
  contrast: ContrastChoice;
  hidden: boolean;
  locale: Locale;
}
export type Palette = Record<ColorToken, string>;

const key = "vintilha.display";
function stored(): Preferences {
  const system = getLocales()[0]?.languageCode === "en" ? "en" : "pt-BR";
  const base: Preferences = {
    theme: "system",
    contrast: "system",
    hidden: false,
    locale: system,
  };
  try {
    const saved = JSON.parse(SecureStore.getItem(key) ?? "{}");
    return {
      ...base,
      ...saved,
      locale: isLocale(saved.locale) ? saved.locale : system,
    };
  } catch {
    return base;
  }
}

const PreferencesContext = createContext<
  | (Preferences & {
      set: (change: Partial<Preferences>) => void;
      scheme: "light" | "dark";
      page: Palette;
      night: Palette;
      anchor: Palette;
      entrance: Palette;
    })
  | null
>(null);
/** Colors of the surface that something is on; the main block changes them for its content. */
const SurfaceContext = createContext<Palette | null>(null);
export const Surface = SurfaceContext.Provider;

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(stored);
  const system = useColorScheme();
  const [systemMore, setSystemMore] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isDarkerSystemColorsEnabled?.().then(setSystemMore);
    const listener = AccessibilityInfo.addEventListener(
      "darkerSystemColorsChanged",
      setSystemMore,
    );
    return () => listener.remove();
  }, []);
  useEffect(() => {
    // Native parts (bars, keyboards, menus) follow the same choice.
    Appearance.setColorScheme(
      preferences.theme === "system" ? "unspecified" : preferences.theme,
    );
  }, [preferences.theme]);
  const scheme =
    preferences.theme === "system"
      ? system === "dark"
        ? "dark"
        : "light"
      : preferences.theme;
  const contrast: Contrast =
    preferences.contrast === "more" ||
    (preferences.contrast === "system" && systemMore)
      ? "more"
      : "standard";
  const value = useMemo(
    () => ({
      ...preferences,
      scheme: scheme as "light" | "dark",
      page: pageColors(scheme, contrast),
      night: nightColors(scheme, contrast),
      entrance: entranceColors(contrast),
      anchor:
        scheme === "dark"
          ? mainOnDarkColors(contrast)
          : nightColors("light", contrast),
      set(change: Partial<Preferences>) {
        const next = { ...preferences, ...change };
        setPreferences(next);
        SecureStore.setItem(key, JSON.stringify(next));
      },
    }),
    [preferences, scheme, contrast],
  );
  const messages = useMemo(
    () => getMessagesForLocale(preferences.locale),
    [preferences.locale],
  );
  return (
    <PreferencesContext.Provider value={value}>
      <IntlProvider
        locale={preferences.locale}
        messages={messages}
        timeZone="America/Maceio"
      >
        {children}
      </IntlProvider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const preferences = useContext(PreferencesContext);
  if (!preferences) throw new Error("PreferencesProvider required");
  return preferences;
}
/** Colors for where this component is: the page, or the main block. */
export function useColors(): Palette {
  const surface = useContext(SurfaceContext);
  const { page } = usePreferences();
  return surface ?? page;
}
