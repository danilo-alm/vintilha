"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { Field } from "@/components/ui/field";
export function ChangePasswordForm() {
  const t = useTranslations("PasswordChange"),
    ready = useHydrated(),
    lock = useRef(false),
    alert = useRef<HTMLParagraphElement>(null);
  const [pending, setPending] = useState(false),
    [error, setError] = useState<"" | "mismatch" | "invalid" | "failure">("");
  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setPending(true);
        setError("");
        const data = new FormData(event.currentTarget);
        let leaving = false;
        try {
          if (data.get("newPassword") !== data.get("confirmation")) {
            setError("mismatch");
            return;
          }
          const response = await fetch("/api/access/change-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              currentPassword: data.get("currentPassword"),
              newPassword: data.get("newPassword"),
            }),
          });
          if (!response.ok) {
            setError(response.status === 400 ? "invalid" : "failure");
            return;
          }
          leaving = true;
          window.location.assign(
            new URL("/login?passwordChanged=1", window.location.origin).href,
          );
        } catch {
          setError("failure");
        } finally {
          if (!leaving) {
            setPending(false);
            lock.current = false;
            requestAnimationFrame(() => alert.current?.focus());
          }
        }
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-3">
        <legend className="sr-only">{t("title")}</legend>
        {(["currentPassword", "newPassword", "confirmation"] as const).map(
          (name) => (
            <div key={name}>
              <Field
                id={name}
                label={t(name)}
                help={
                  name === "newPassword" && (
                    <HelpPopover label={t(name)}>{t("hint")}</HelpPopover>
                  )
                }
              >
                <PasswordInput
                  name={name}
                  autoComplete={
                    name === "currentPassword"
                      ? "current-password"
                      : "new-password"
                  }
                  required
                  minLength={name === "currentPassword" ? 1 : 12}
                  maxLength={128}
                />
              </Field>
            </div>
          ),
        )}

        <Button type="submit" aria-busy={pending} className="w-full">
          {t(pending ? "pending" : "submit")}
        </Button>
      </fieldset>
      {error && (
        <p
          ref={alert}
          tabIndex={-1}
          role="alert"
          className="text-sm text-danger"
        >
          {t(error)}
        </p>
      )}
    </form>
  );
}
