import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import type { InputRef } from "~/forms/fields";
import { Button, Notice } from "~/ui/layout";
import { Surface, usePreferences } from "~/ui/preferences";
import { Text } from "~/ui/text";
import { AccessField, Stops, top, TrailBend, type Stop } from "./access-trail";
import { postJson } from "./api";
import { useSession } from "./session";
import { stopStates } from "./stops";

/** On a tablet the form does not follow the whole width. */
const widest = 480;
type Step = "sign-in" | "code" | "recovery";

/** Sign in, with the second factor when the account has one, and sign up. */
export function AccessForm({ register = false }: { register?: boolean }) {
  const t = useTranslations("IdentityFlow");
  const common = useTranslations("Common");
  const mobile = useTranslations("Mobile");
  const { entrance: colors, night } = usePreferences();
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
  const nameInput = useRef<InputRef>(null);
  const codeInput = useRef<InputRef>(null);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const { width, height } = useWindowDimensions();
  const left = Math.max(0, (width - widest) / 2) + spacing[6];
  // The keyboard moves the page only as much as it takes to leave the button in sight.
  const keyboard = useRef(0);
  const formTop = useRef(0);
  const stopsEnd = useRef(0);
  const reveal = useCallback(() => {
    if (!keyboard.current) return;
    const covered =
      formTop.current +
      stopsEnd.current +
      spacing[4] -
      (height - keyboard.current);
    page.current?.scrollTo({ y: Math.max(0, covered) });
  }, [height]);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const shown = Keyboard.addListener(
      ios ? "keyboardWillShow" : "keyboardDidShow",
      ({ endCoordinates }) => {
        keyboard.current = endCoordinates.height;
        reveal();
      },
    );
    const hidden = Keyboard.addListener(
      ios ? "keyboardWillHide" : "keyboardDidHide",
      () => {
        keyboard.current = 0;
      },
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [reveal]);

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
  const typed =
    step === "sign-in"
      ? [
          ...(register ? [["name", name.trim()]] : []),
          ["email", email.trim()],
          ["password", password],
        ]
      : [["code", code.trim()]];
  /** The button is never off: with something missing, it leads there. */
  function go() {
    const missing = typed.find(([, value]) => !value)?.[0];
    if (!missing) return void submit();
    const input = {
      name: nameInput,
      email: emailInput,
      password: passwordInput,
      code: codeInput,
    }[missing];
    input?.current?.focus();
  }
  const fields =
    step === "sign-in"
      ? [
          ...(register
            ? [
                {
                  key: "name",
                  field: (
                    <AccessField
                      inputRef={nameInput}
                      label={t("name")}
                      value={name}
                      onChangeText={setName}
                      maxLength={80}
                      textContentType="name"
                      autoComplete="name"
                      returnKeyType="next"
                      submitBehavior="submit"
                      onSubmitEditing={() => emailInput.current?.focus()}
                    />
                  ),
                },
              ]
            : []),
          {
            key: "email",
            field: (
              <AccessField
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
                submitBehavior="submit"
                onSubmitEditing={() => passwordInput.current?.focus()}
              />
            ),
          },
          {
            key: "password",
            field: (
              <AccessField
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
                onSubmitEditing={go}
              />
            ),
          },
        ]
      : [
          {
            key: step,
            field: (
              <AccessField
                inputRef={codeInput}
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
            ),
          },
        ];
  const states = stopStates(typed.map(([, value]) => !!value));
  const beside = problem ? (
    <Notice tone="danger">{problem}</Notice>
  ) : (
    register && (
      <Text size="small" tone="muted-foreground">
        {t("passwordHint")}
      </Text>
    )
  );
  const stops: Stop[] = [
    ...fields.map(({ key, field }, index) => ({
      key,
      state: states[index],
      content: field,
    })),
    ...(beside ? [{ key: "beside", content: beside }] : []),
    {
      key: "go",
      apart: true,
      state: states.at(-1),
      content: (
        <Button
          title={t(
            register ? "register" : step === "sign-in" ? "login" : "verify",
          )}
          pending={pending}
          style={styles.go}
          onPress={go}
        />
      ),
    },
  ];
  return (
    <Surface value={colors}>
      {/* The night block reaches the top of the screen: the system would veil it in grey. */}
      <Stack.Screen
        options={{ headerShown: false, scrollEdgeEffects: { top: "hidden" } }}
      />
      <StatusBar style="light" />
      <ScrollView
        ref={page}
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <Surface value={night}>
          <View
            style={{
              backgroundColor: night.card,
              paddingTop: insets.top + spacing[6],
            }}
          >
            {/* The night goes on above the content when it is pulled down. */}
            <View
              style={[styles.above, { backgroundColor: night.card }]}
              pointerEvents="none"
            />
            <View style={[styles.brand, { paddingLeft: left }]}>
              <Image
                source={require("../../../public/branding/vintilha-horizontal-night.svg")}
                contentFit="contain"
                contentPosition="left"
                style={styles.logo}
                accessibilityLabel={common("brand")}
              />
              <Text
                size="total"
                weight="semibold"
                accessibilityRole="header"
                style={styles.title}
              >
                {step !== "sign-in"
                  ? t("secondFactor")
                  : register
                    ? t("registerTitle")
                    : common("tagline")}
              </Text>
            </View>
            <TrailBend width={width} left={left} />
          </View>
        </Surface>
        <View
          onLayout={({ nativeEvent }) => {
            formTop.current = nativeEvent.layout.y;
          }}
          style={[styles.form, { paddingBottom: insets.bottom + spacing[4] }]}
        >
          <View
            onLayout={({ nativeEvent: { layout } }) => {
              // An error that comes in pushes the button down.
              stopsEnd.current = layout.y + layout.height;
              reveal();
            }}
          >
            <Stops stops={stops} />
          </View>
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
            <View>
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
        </View>
      </ScrollView>
      {/* What the keyboard pushes up does not run into the clock. */}
      <View
        pointerEvents="none"
        style={[
          styles.clock,
          { height: insets.top, backgroundColor: night.card },
        ]}
      />
    </Surface>
  );
}

const styles = StyleSheet.create({
  clock: { position: "absolute", left: 0, right: 0, top: 0 },
  above: { position: "absolute", left: 0, right: 0, top: -600, height: 601 },
  brand: { paddingRight: spacing[6], gap: spacing[6] },
  logo: { width: 150, height: 35 },
  title: { maxWidth: 270 },
  // The other way in stays at the foot of the screen.
  form: {
    flexGrow: 1,
    justifyContent: "space-between",
    padding: spacing[6],
    paddingTop: top,
    gap: spacing[6],
    width: "100%",
    maxWidth: widest,
    alignSelf: "center",
  },
  go: { minHeight: 54 },
});
