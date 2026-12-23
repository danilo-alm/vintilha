"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { LoaderCircle } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";
import { enterApplication, minutesToWait, postAccess } from "./access-request";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { accessField } from "./access-field";

export function LoginForm() {
  const t = useTranslations("IdentityFlow"),
    ready = useHydrated();
  const [challenge, setChallenge] = useState(false),
    [recovery, setRecovery] = useState(false),
    [pending, setPending] = useState(false),
    [redirecting, setRedirecting] = useState(false),
    [failed, setFailed] = useState<"wrong" | "unavailable" | null>(null),
    [waitMinutes, setWaitMinutes] = useState<number | null>(null);
  const alert = useRef<HTMLParagraphElement>(null),
    lock = useRef(false);
  // After the commit that shows it: focusing from the submit handler could run first.
  useEffect(() => {
    if (failed) alert.current?.focus();
  }, [failed]);
  return (
    <form
      method="post"
      className="mt-7"
      onSubmit={async (event) => {
        event.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setPending(true);
        setFailed(null);
        setWaitMinutes(null);
        const data = new FormData(event.currentTarget);
        try {
          const response = await postAccess(
            `/api/auth/${challenge ? (recovery ? "two-factor/verify-backup-code" : "two-factor/verify-totp") : "sign-in/email"}`,
            challenge
              ? { code: data.get("code") }
              : { email: data.get("email"), password: data.get("password") },
          );
          setWaitMinutes(minutesToWait(response));
          if (!response.ok) {
            // The same answer for an unknown address and a wrong password.
            setFailed(
              response.status >= 400 && response.status < 500
                ? "wrong"
                : "unavailable",
            );
            lock.current = false;
            setPending(false);
            return;
          }
          const result = await response.json();
          if (result.twoFactorRedirect) {
            setChallenge(true);
            lock.current = false;
            setPending(false);
            return;
          }
          // Stay busy until the browser leaves this page: re-enabling the form here made it look
          // like nothing happened while the server prepared the first screen, inviting a second try.
          setRedirecting(true);
          enterApplication();
          return;
        } catch {
          setFailed("unavailable");
        }
        lock.current = false;
        setPending(false);
      }}
    >
      <fieldset
        disabled={!ready || pending || redirecting}
        className="space-y-4"
      >
        <legend className="sr-only">
          {t(challenge ? "secondFactor" : "login")}
        </legend>
        {challenge ? (
          <Field id="code" label={t(recovery ? "recoveryCode" : "code")}>
            <Input
              className={accessField}
              autoFocus

              name="code"
              maxLength={recovery ? 128 : 6}
              required
              autoComplete="one-time-code"
              inputMode={recovery ? "text" : "numeric"}
            />
          </Field>
        ) : (
          <>
            <Field id="email" label={t("email")}>
              <Input
                className={accessField}
                name="email"
                type="email"
                maxLength={254}
                required
                autoComplete="username"
              />
            </Field>
            <Field id="password" label={t("password")}>
              <PasswordInput
                className={accessField}
                maxLength={128}
                name="password"
                required
                autoComplete="current-password"
              />
            </Field>
          </>
        )}
        {failed && (
          <p
            role="alert"
            ref={alert}
            tabIndex={-1}
            className="text-sm text-danger"
          >
            {waitMinutes === null
              ? t(
                  failed === "unavailable"
                    ? "failure"
                    : challenge
                      ? "wrongCode"
                      : "wrongLogin",
                )
              : t("tooMany", { minutes: waitMinutes })}
          </p>
        )}
        <Button
          type="submit"
          aria-busy={pending}
          className="min-h-12 w-full text-base pointer-fine:min-h-12"
        >
          {pending && (
            <LoaderCircle
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          )}
          {t(
            redirecting
              ? "redirecting"
              : pending
                ? "pending"
                : challenge
                  ? "verify"
                  : "login",
          )}
        </Button>
        <p role="status" className="sr-only">
          {redirecting ? t("redirecting") : ""}
        </p>
        {challenge && (
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => setRecovery(!recovery)}
          >
            {t(recovery ? "useAuthenticator" : "useRecovery")}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
