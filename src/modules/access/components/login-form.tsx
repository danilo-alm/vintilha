"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { LoaderCircle } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";
import { clearPrivateQueryCache } from "@/lib/private-query-client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const t = useTranslations("IdentityFlow"),
    ready = useHydrated();
  const [challenge, setChallenge] = useState(false),
    [recovery, setRecovery] = useState(false),
    [pending, setPending] = useState(false),
    [redirecting, setRedirecting] = useState(false),
    [failed, setFailed] = useState(false);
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
        setFailed(false);
        const data = new FormData(event.currentTarget);
        try {
          const response = await fetch(
            `/api/auth/${challenge ? (recovery ? "two-factor/verify-backup-code" : "two-factor/verify-totp") : "sign-in/email"}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                challenge
                  ? { code: data.get("code") }
                  : {
                      email: data.get("email"),
                      password: data.get("password"),
                    },
              ),
            },
          );
          if (!response.ok) throw new Error();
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
          clearPrivateQueryCache();
          // A full navigation discards state from the previous identity.
          window.location.assign(
            new URL("/access", window.location.origin).href,
          );
          return;
        } catch {
          setFailed(true);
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
                name="email"
                type="email"
                maxLength={254}
                required
                autoComplete="username"
              />
            </Field>
            <Field id="password" label={t("password")}>
              <PasswordInput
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
            {t("failure")}
          </p>
        )}
        <Button
          type="submit"
          aria-busy={pending}
          className="min-h-12 w-full text-[0.9375rem] pointer-fine:min-h-11"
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
