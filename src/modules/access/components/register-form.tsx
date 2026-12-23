"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { accessField } from "./access-field";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { enterApplication, minutesToWait, postAccess } from "./access-request";

type Problem =
  "registerInvalid" | "registerExists" | "registerSignIn" | "failure";

/** Creates the access and enters with it: the person typed the password once, a second ago. */
export function RegisterForm() {
  const t = useTranslations("IdentityFlow");
  const ready = useHydrated();
  const alert = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  useEffect(() => {
    if (problem) alert.current?.focus();
  }, [problem]);
  return (
    <form
      method="post"
      className="mt-7"
      onSubmit={async (event) => {
        event.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setPending(true);
        setProblem(null);
        setMinutes(null);
        const data = new FormData(event.currentTarget);
        const credentials = {
          email: String(data.get("email")).trim(),
          password: String(data.get("password")),
        };
        const stop = (reason: Problem, response?: Response) => {
          setMinutes(response ? minutesToWait(response) : null);
          setProblem(reason);
          setPending(false);
          lock.current = false;
        };
        try {
          const created = await postAccess("/api/access/registration", {
            name: data.get("name"),
            ...credentials,
          });
          if (!created.ok)
            return stop(
              created.status === 400
                ? "registerInvalid"
                : created.status === 409
                  ? "registerExists"
                  : "failure",
              created,
            );
        } catch {
          return stop("failure");
        }
        // The account exists from here on, so a failure must not suggest creating it again.
        const signedIn = await postAccess(
          "/api/auth/sign-in/email",
          credentials,
        ).catch(() => null);
        if (!signedIn?.ok) return stop("registerSignIn");
        enterApplication();
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-4">
        <legend className="sr-only">{t("registerTitle")}</legend>
        <Field id="name" label={t("name")}>
          <Input
            className={accessField}
            name="name"
            maxLength={80}
            required
            autoComplete="name"
          />
        </Field>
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
        <Field id="password" label={t("password")} hint={t("passwordHint")}>
          <PasswordInput
            className={accessField}
            name="password"
            minLength={12}
            maxLength={128}
            required
            autoComplete="new-password"
          />
        </Field>
        {problem && (
          <p
            role="alert"
            ref={alert}
            tabIndex={-1}
            className="text-sm text-danger"
          >
            {minutes === null ? t(problem) : t("tooMany", { minutes })}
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
          {t(pending ? "registering" : "register")}
        </Button>
        {/* Said before the account exists, not discovered after it. */}
        <p className="text-sm leading-5 text-muted-foreground">
          {t("registerNote")}
        </p>
      </fieldset>
    </form>
  );
}
