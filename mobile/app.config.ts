import type { ExpoConfig } from "expo/config";

/** Address of the server the app talks to. Its origin must be the server's `APP_URL`. */
const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";
const local = apiUrl.startsWith("http://");

const config: ExpoConfig = {
  name: "Vintilha",
  slug: "vintilha",
  scheme: "vintilha",
  version: "0.1.0",
  orientation: "default",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "com.vintilha.app",
    supportsTablet: true,
    infoPlist: {
      CFBundleDevelopmentRegion: "pt-BR",
      CFBundleLocalizations: ["pt-BR", "en"],
      NSFaceIDUsageDescription: "Desbloquear o Vintilha com o Face ID.",
      // Only a local server is reached without TLS.
      ...(local && {
        NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
      }),
    },
  },
  android: {
    package: "com.vintilha.app",
    // The local copy never leaves the device; the server is the original.
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#0b1222",
    },
  },
  plugins: [
    "expo-router",
    "expo-status-bar",
    [
      "expo-splash-screen",
      {
        image: "./assets/splash.png",
        imageWidth: 120,
        backgroundColor: "#0b1222",
      },
    ],
    [
      "expo-font",
      {
        fonts: [
          "400Regular/IBMPlexSans_400Regular.ttf",
          "500Medium/IBMPlexSans_500Medium.ttf",
          "600SemiBold/IBMPlexSans_600SemiBold.ttf",
        ].map(
          (file) => `./node_modules/@expo-google-fonts/ibm-plex-sans/${file}`,
        ),
      },
    ],
    "expo-image",
    ["expo-secure-store", { configureAndroidBackup: true }],
    // D-55: the local copy is a SQLCipher database, with its key in the Keychain or Keystore.
    ["expo-sqlite", { useSQLCipher: true }],
    "expo-localization",
    [
      "expo-image-picker",
      {
        cameraPermission:
          "Fotografar comprovantes para anexar aos seus lançamentos.",
        photosPermission: "Escolher fotos de comprovantes para anexar.",
        microphonePermission: false,
      },
    ],
    "expo-web-browser",
    "@react-native-community/datetimepicker",
  ],
  // The paths of tsconfig are for types; metro.config.js resolves the modules.
  experiments: { typedRoutes: false, tsconfigPaths: false },
};

export default config;
