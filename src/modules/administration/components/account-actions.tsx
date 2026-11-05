"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogOut, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { adminRequest, type AdminFailure } from "./admin-request";

function usePatch(userId: string) {
  const t = useTranslations("Administration");
  return async (body: unknown) => {
    const result = await adminRequest(
      `/api/admin/users/${userId}`,
      "PATCH",
      body,
    );
    if (result.ok) return undefined;
    return {
      error: result.failure === "notFound" ? t("accountGone") : t("failure"),
    };
  };
}

export function RevokeSessionsButton({
  userId,
  activeSessions,
}: {
  userId: string;
  activeSessions: number;
}) {
  const t = useTranslations("Administration"),
    router = useRouter(),
    patch = usePatch(userId);
  return (
    <ConfirmDialog
      title={t("revokeTitle")}
      description={t("revokeImpact", { count: activeSessions })}
      confirmLabel={t("revoke")}
      triggerLabel={t("revoke")}
      triggerSize="sm"
      triggerIcon={<LogOut aria-hidden="true" />}
      triggerDisabled={activeSessions === 0}
      onConfirm={() => patch({ action: "revokeSessions" })}
      onComplete={() => router.refresh()}
    />
  );
}

export function BlockButton({
  userId,
  blocked,
}: {
  userId: string;
  blocked: boolean;
}) {
  const t = useTranslations("Administration"),
    router = useRouter(),
    patch = usePatch(userId),
    label = t(blocked ? "reactivate" : "block");
  return (
    <ConfirmDialog
      title={t(blocked ? "reactivateTitle" : "blockTitle")}
      description={t(blocked ? "reactivateImpact" : "blockImpact")}
      confirmLabel={label}
      triggerLabel={label}
      triggerSize="sm"
      variant={blocked ? "default" : "danger"}
      focusDialogOnPointer
      triggerIcon={
        blocked ? (
          <ShieldCheck aria-hidden="true" />
        ) : (
          <ShieldOff aria-hidden="true" />
        )
      }
      onConfirm={() => patch({ action: blocked ? "reactivate" : "block" })}
      onComplete={() => router.refresh()}
    />
  );
}

const deletionErrors = {
  invalid: "deleteWrongEmail",
  forbidden: "deleteWrongPassword",
  capacity: "deleteTooManyAttempts",
  notFound: "accountGone",
  conflict: "failure",
  failure: "failure",
} as const satisfies Record<AdminFailure, string>;

/** Irreversible: names what is lost, and asks for the account's address and the owner's password. */
export function DeleteAccountButton({
  userId,
  email,
}: {
  userId: string;
  email: string;
}) {
  const t = useTranslations("Administration"),
    router = useRouter(),
    id = useId();
  const [confirmation, setConfirmation] = useState(""),
    [password, setPassword] = useState("");
  return (
    <ConfirmDialog<{ objectCleanupPending: boolean }>
      title={t("deleteTitle")}
      confirmLabel={t("deleteConfirm")}
      triggerLabel={t("delete")}
      triggerSize="sm"
      triggerVariant="outline"
      triggerIcon={<Trash2 aria-hidden="true" />}
      variant="danger"
      confirmDisabled={!confirmation.trim() || !password}
      onOpenChange={(open) => {
        if (!open) {
          setConfirmation("");
          setPassword("");
        }
      }}
      onConfirm={async () => {
        const result = await adminRequest<{ objectCleanupPending: boolean }>(
          `/api/admin/users/${userId}`,
          "DELETE",
          { confirmation: confirmation.trim(), password },
        );
        return result.ok
          ? result.body
          : { error: t(deletionErrors[result.failure]) };
      }}
      onComplete={({ objectCleanupPending }) =>
        router.push(
          `/admin/users?notice=${objectCleanupPending ? "deletedCleanup" : "deleted"}`,
        )
      }
    >
      <div className="space-y-3">
        <div className="text-[13px] leading-5">
          <p className="font-medium">{t("deleteImpactLead")}</p>
          <ul className="mt-1 list-disc space-y-0.5 ps-5 text-muted-foreground">
            <li>{t("deleteImpactAccess")}</li>
            <li>{t("deleteImpactWorkspace")}</li>
            <li>{t("deleteImpactObjects")}</li>
          </ul>
          <p className="mt-1.5 text-muted-foreground">
            {t("deleteImpactAudit")}
          </p>
        </div>
        <Field
          id={`${id}-confirmation`}
          label={
            <span className="[overflow-wrap:anywhere]">
              {t("deleteTypeEmail", { email })}
            </span>
          }
        >
          <Input
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            inputMode="email"
          />
        </Field>
        <Field id={`${id}-password`} label={t("deleteAdminPassword")}>
          <PasswordInput
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}
