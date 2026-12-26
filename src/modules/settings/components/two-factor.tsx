"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { CopyButton } from "./copy-button";
import { SecretBox } from "./secret-box";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

async function post(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function PasswordStep({
  note,
  submitLabel,
  variant,
  pending,
  error,
  onSubmit,
}: {
  note: string;
  submitLabel: string;
  variant?: "danger";
  pending: boolean;
  error: string;
  onSubmit: (password: string) => void;
}) {
  const t = useTranslations("Settings");
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(String(new FormData(event.currentTarget).get("password")));
      }}
    >
      <p className="text-[13px] leading-5 text-muted-foreground">{note}</p>
      <Field id="two-factor-password" label={t("currentPassword")}>
        <PasswordInput
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </Field>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <div className="action-row flex flex-wrap justify-end gap-2">
        <FormDialogCancel />
        <Button
          type="submit"
          variant={variant}
          aria-busy={pending}
          disabled={pending}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Password, then the key with a code to confirm it, then the recovery codes shown only once. */
export function EnableTwoFactor() {
  const t = useTranslations("Settings");
  const router = useRouter();
  const dialog = useFormDialog();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [setup, setSetup] = useState<{
    uri: string;
    secret: string;
    codes: string[];
  } | null>(null);
  const [verified, setVerified] = useState(false);

  async function start(password: string) {
    setPending(true);
    setError("");
    try {
      const result = await post("/api/auth/two-factor/enable", { password });
      setSetup({
        uri: result.totpURI,
        secret: new URL(result.totpURI).searchParams.get("secret") ?? "",
        codes: result.backupCodes,
      });
    } catch {
      setError(t("twoFactorPasswordFailed"));
    } finally {
      setPending(false);
    }
  }
  async function verify(code: string) {
    setPending(true);
    setError("");
    try {
      await post("/api/auth/two-factor/verify-totp", { code });
      setVerified(true);
      // Recovery codes appear only here: dismissing needs the explicit button below.
      dialog?.setPending(true);
    } catch {
      setError(t("twoFactorCodeFailed"));
    } finally {
      setPending(false);
    }
  }

  if (!setup)
    return (
      <PasswordStep
        note={t("twoFactorEnableNote")}
        submitLabel={t("continue")}
        pending={pending}
        error={error}
        onSubmit={start}
      />
    );
  if (!verified)
    return (
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          verify(String(new FormData(event.currentTarget).get("code")));
        }}
      >
        <p className="text-[13px] leading-5">{t("twoFactorKeyNote")}</p>
        <SecretBox>{setup.secret}</SecretBox>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <CopyButton value={setup.secret} label={t("copyKey")} />
          <a
            href={setup.uri}
            className="inline-flex min-h-11 items-center text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-6"
          >
            {t("openAuthenticator")}
          </a>
        </div>
        <Field id="two-factor-code" label={t("twoFactorCode")}>
          <Input
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            className="max-w-40"
            inputClassName="tracking-widest"
          />
        </Field>
        {error && (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        )}
        <div className="action-row flex flex-wrap justify-end gap-2">
          <FormDialogCancel />
          <Button type="submit" aria-busy={pending} disabled={pending}>
            {t("confirmCode")}
          </Button>
        </div>
      </form>
    );
  return (
    <div className="space-y-3">
      <Notice tone="warning" role="note">
        {t("recoveryWarning")}
      </Notice>
      <ul className="grid grid-cols-2 gap-1.5">
        {setup.codes.map((code) => (
          <li key={code}>
            <SecretBox>{code}</SecretBox>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CopyButton value={setup.codes.join("\n")} label={t("copyCodes")} />
        <Button
          onClick={() => {
            dialog?.setPending(false);
            dialog?.complete(t("twoFactorOn"));
            router.refresh();
          }}
        >
          {t("recoveryDone")}
        </Button>
      </div>
    </div>
  );
}

export function DisableTwoFactor() {
  const t = useTranslations("Settings");
  const router = useRouter();
  const dialog = useFormDialog();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <PasswordStep
      note={t("twoFactorDisableNote")}
      submitLabel={t("twoFactorDisable")}
      variant="danger"
      pending={pending}
      error={error}
      onSubmit={async (password) => {
        setPending(true);
        setError("");
        try {
          await post("/api/auth/two-factor/disable", { password });
          dialog?.complete(t("twoFactorOff"));
          router.refresh();
        } catch {
          setError(t("twoFactorPasswordFailed"));
        } finally {
          setPending(false);
        }
      }}
    />
  );
}
