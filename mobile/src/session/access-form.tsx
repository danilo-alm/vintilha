import { useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { radii, spacing } from "@/design/tokens";
import { FieldGroup, TextField, type InputRef } from "~/forms/fields";
import { Button, Notice } from "~/ui/layout";
import { Surface, useColors, usePreferences } from "~/ui/preferences";
import { Text } from "~/ui/text";
import { postJson } from "./api";
import { useSession } from "./session";

type Step = "sign-in" | "code" | "recovery";

/** Sign in, with the second factor when the account has one, and sign up. */
export function AccessForm({ register = false }: { register?: boolean }) {
  const t = useTranslations("IdentityFlow");
  const common = useTranslations("Common");
  const mobile = useTranslations("Mobile");
  const { night } = usePreferences();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { enter } = useSession();
  const [step, setStep] = useState<Step>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const passwordInput = useRef<InputRef>(null);
  const emailInput = useRef<InputRef>(null);

  const refusal = (response: Response, text: string) =>
    response.status === 429
      ? t("tooMany", {
          minutes: Math.max(
            1,
            Math.ceil(Number(response.headers.get("Retry-After")) / 60) || 1,
          ),
        })
      : response.status >= 500
        ? t("failure")
        : text;

  /** Returns what went wrong, or null when the person is in or has one more step. */
  async function attempt(): Promise<string | null> {
    const credentials = { email: email.trim(), password };
    if (register) {
      const created = await postJson("/api/access/registration", {
        name: name.trim(),
        ...credentials,
      });
      if (!created.ok)
        return refusal(
          created,
          t(
            created.status === 400
              ? "registerInvalid"
              : created.status === 409
                ? "registerExists"
                : "failure",
          ),
        );
    }
    const response =
      step === "sign-in"
        ? await postJson("/api/auth/sign-in/email", credentials)
        : await postJson(
            `/api/auth/two-factor/${step === "code" ? "verify-totp" : "verify-backup-code"}`,
            { code: code.trim() },
          );
    if (!response.ok)
      return refusal(
        response,
        t(
          register
            ? "registerSignIn"
            : step === "sign-in"
              ? "wrongLogin"
              : "wrongCode",
        ),
      );
    if ((await response.json()).twoFactorRedirect) {
      setStep("code");
      return null;
    }
    const page = await enter();
    return page === "ok"
      ? null
      : page === "admin"
        ? mobile("adminOnly")
        : page === "password"
          ? mobile("passwordOnWeb")
          : t("failure");
  }
  async function submit() {
    if (pending) return;
    setPending(true);
    setProblem(null);
    setProblem(await attempt().catch(() => t("failure")));
    setPending(false);
  }
  const ready =
    step === "sign-in"
      ? !!email.trim() && !!password && (!register || !!name.trim())
      : !!code.trim();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* The night block reaches the top of the screen: the system would veil it in grey. */}
      <Stack.Screen
        options={{ headerShown: false, scrollEdgeEffects: { top: "hidden" } }}
      />
      <StatusBar style="light" />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing[6] }}
        // The night goes on above the content when it is pulled down.
        style={{ backgroundColor: colors.background }}
      >
        <Surface value={night}>
          <View
            style={[
              styles.night,
              { backgroundColor: night.card, paddingTop: insets.top + 28 },
            ]}
          >
            <View
              style={[styles.above, { backgroundColor: night.card }]}
              pointerEvents="none"
            />
            <Image
              source={require("../../../public/branding/vintilha-horizontal-night.svg")}
              contentFit="contain"
              contentPosition="left"
              style={styles.logo}
              accessibilityLabel={common("brand")}
            />
            <Text size="title" weight="semibold" accessibilityRole="header">
              {t(
                register
                  ? "registerTitle"
                  : step === "sign-in"
                    ? "title"
                    : "secondFactor",
              )}
            </Text>
            <Text size="field" tone="muted-foreground">
              {common("tagline")}
            </Text>
          </View>
        </Surface>
        <View style={styles.form}>
          {problem && <Notice tone="danger">{problem}</Notice>}
          {step === "sign-in" ? (
            <FieldGroup note={register ? t("passwordHint") : undefined}>
              {register && (
                <TextField
                  label={t("name")}
                  value={name}
                  onChangeText={setName}
                  maxLength={80}
                  textContentType="name"
                  autoComplete="name"
                  returnKeyType="next"
                  onSubmitEditing={() => emailInput.current?.focus()}
                />
              )}
              <TextField
                inputRef={emailInput}
                label={t("email")}
                value={email}
                onChangeText={setEmail}
                maxLength={254}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="username"
                autoComplete="email"
                returnKeyType="next"
                onSubmitEditing={() => passwordInput.current?.focus()}
              />
              <TextField
                inputRef={passwordInput}
                label={t("password")}
                value={password}
                onChangeText={setPassword}
                maxLength={128}
                secureTextEntry
                autoCapitalize="none"
                textContentType={register ? "newPassword" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                returnKeyType="go"
                onSubmitEditing={() => ready && void submit()}
              />
            </FieldGroup>
          ) : (
            <FieldGroup>
              <TextField
                key={step}
                label={t(step === "code" ? "code" : "recoveryCode")}
                value={code}
                onChangeText={setCode}
                autoFocus
                maxLength={step === "code" ? 6 : 128}
                keyboardType={step === "code" ? "number-pad" : "default"}
                autoCapitalize="none"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
              />
            </FieldGroup>
          )}
          <Button
            title={t(
              register ? "register" : step === "sign-in" ? "login" : "verify",
            )}
            pending={pending}
            disabled={!ready}
            onPress={() => void submit()}
          />
          {step !== "sign-in" ? (
            <Button
              variant="ghost"
              title={t(step === "code" ? "useRecovery" : "useAuthenticator")}
              onPress={() => {
                setCode("");
                setStep(step === "code" ? "recovery" : "code");
              }}
            />
          ) : (
            <View style={{ gap: 2 }}>
              <Text tone="muted-foreground" style={{ textAlign: "center" }}>
                {t(register ? "haveAccount" : "noAccount")}
              </Text>
              <Button
                variant="ghost"
                title={t(register ? "login" : "goRegister")}
                onPress={() =>
                  register ? router.back() : router.push("/register")
                }
              />
            </View>
          )}
          {register && (
            <Text size="small" tone="muted-foreground">
              {t("registerNote")}
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  night: {
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[8],
    gap: spacing[2],
    borderBottomLeftRadius: radii["2xl"],
    borderBottomRightRadius: radii["2xl"],
  },
  above: { position: "absolute", left: 0, right: 0, top: -600, height: 601 },
  logo: { width: 150, height: 35, marginBottom: spacing[6] },
  form: {
    padding: spacing[4],
    paddingTop: spacing[6],
    gap: spacing[4],
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
});
