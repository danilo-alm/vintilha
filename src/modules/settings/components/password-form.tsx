"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { Field } from "@/components/ui/field";

/** Changing the password revokes every session, so success always ends at the login page. */
export function PasswordForm() {
  const t = useTranslations("Settings");
  const dialog = useFormDialog();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"" | "mismatch" | "invalid" | "failure">(
    "",
  );
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (lock.current) return;
        const data = new FormData(event.currentTarget);
        if (data.get("newPassword") !== data.get("confirmation")) {
          setError("mismatch");
          return;
        }
        lock.current = true;
        setPending(true);
        dialog?.setPending(true);
        setError("");
        let leaving = false;
        try {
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
            lock.current = false;
            setPending(false);
            dialog?.setPending(false);
          }
        }
      }}
    >
      <Notice tone="warning" role="note">
        {t("passwordWarning")}
      </Notice>
      {(["currentPassword", "newPassword", "confirmation"] as const).map(
        (name) => (
          <div key={name}>
            <Field
              id={`settings-${name}`}
              label={t(name)}
              help={
                name === "newPassword" && (
                  <HelpPopover label={t(name)}>{t("passwordHint")}</HelpPopover>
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

      {error && (
        <Notice tone="danger" role="alert">
          {t(`password_${error}`)}
        </Notice>
      )}
      <div className="action-row flex flex-wrap justify-end gap-2">
        <FormDialogCancel />
        <Button type="submit" aria-busy={pending} disabled={pending}>
          {t(pending ? "saving" : "changePassword")}
        </Button>
      </div>
    </form>
  );
}
