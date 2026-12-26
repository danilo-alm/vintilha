"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { CopyButton } from "./copy-button";
import { SecretBox } from "./secret-box";
import { Field, FieldError, FieldLegend } from "@/components/ui/field";
import { fieldHint } from "@/components/ui/field-styles";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";

const validity = ["30", "90", "365", "none"] as const;

/** The form, then the token shown a single time; closing needs an explicit acknowledgment. */
export function CreateToken({ scopes }: { scopes: readonly string[] }) {
  const t = useTranslations("Settings");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const [noScope, setNoScope] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  if (token)
    return (
      <div className="space-y-3">
        <Notice tone="warning" role="note">
          {t("tokenOnce")}
        </Notice>
        <SecretBox>{token}</SecretBox>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CopyButton value={token} label={t("copyToken")} />
          <Button
            onClick={() => {
              dialog?.setPending(false);
              dialog?.complete(t("tokenCreated"));
              router.refresh();
            }}
          >
            {t("tokenDone")}
          </Button>
        </div>
      </div>
    );
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const chosen = data.getAll("scopes").map(String);
        setNoScope(chosen.length === 0);
        if (!chosen.length) return;
        const days = String(data.get("validity"));
        const created = await send("/api/tokens", "POST", {
          name: String(data.get("name") ?? "").trim(),
          scopes: chosen,
          expiresAt:
            days === "none"
              ? null
              : new Date(Date.now() + Number(days) * 86_400_000).toISOString(),
        });
        if (created) {
          setToken(created.token);
          dialog?.setPending(true);
        }
      }}
    >
      <Field id="token-name" label={t("tokenName")}>
        <Input name="name" required maxLength={80} />
      </Field>
      <fieldset>
        <FieldLegend className="mb-0">{t("tokenScopes")}</FieldLegend>
        <p className={fieldHint}>{t("tokenScopesNote")}</p>
        <div className="mt-1 grid grid-cols-2 gap-x-3">
          {scopes.map((scope) => (
            <Checkbox
              key={scope}
              name="scopes"
              value={scope}
              label={t(`scope_${scope as "accounts"}`)}
            />
          ))}
        </div>
        {noScope && <FieldError>{t("tokenScopeRequired")}</FieldError>}
      </fieldset>
      <Field id="token-validity" label={t("tokenValidity")}>
        <Select
          name="validity"

          defaultValue="90"
          options={validity.map((value) => ({
            value,
            label: t(`validity_${value}`),
          }))}
        />
      </Field>
      <MutationError error={error} reviewHref="/app/settings/api" />
      <div className="action-row flex flex-wrap justify-end gap-2">
        <FormDialogCancel />
        <Button type="submit" aria-busy={pending} disabled={pending}>
          {t("tokenCreate")}
        </Button>
      </div>
    </form>
  );
}

export function RevokeToken({ id, name }: { id: string; name: string }) {
  const t = useTranslations("Settings");
  const router = useRouter();
  const { error, send } = useMutation();
  return (
    <ConfirmDialog
      title={t("tokenRevokeTitle", { name })}
      description={t("tokenRevokeNote")}
      confirmLabel={t("tokenRevoke")}
      variant="danger"
      triggerLabel={t("tokenRevoke")}
      triggerVariant="ghost"
      triggerSize="sm"
      error={<MutationError error={error} reviewHref="/app/settings/api" />}
      onConfirm={async () =>
        (await send(`/api/tokens/${id}`, "DELETE", {})) ?? false
      }
      onComplete={() => router.refresh()}
    />
  );
}
