"use client";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { adminRequest, type AdminFailure } from "./admin-request";

/** Shared body of the panel's small forms: one lock, one busy state, one focused error. */
function useAdminForm() {
  const router = useRouter(),
    dialog = useFormDialog(),
    lock = useRef(false),
    alert = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false),
    [failure, setFailure] = useState<AdminFailure | null>(null);
  async function submit(
    url: string,
    method: "POST" | "PATCH",
    body: unknown,
    savedMessage: string,
  ) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    dialog?.setPending(true);
    setFailure(null);
    const result = await adminRequest(url, method, body);
    lock.current = false;
    setPending(false);
    dialog?.setPending(false);
    if (result.ok) {
      dialog?.complete(savedMessage);
      router.refresh();
    } else {
      setFailure(result.failure);
      requestAnimationFrame(() => alert.current?.focus());
    }
  }
  return { pending, failure, alert, submit };
}

function FormFailure({
  failure,
  invalid,
  target,
}: {
  failure: AdminFailure;
  invalid: string;
  target: { current: HTMLDivElement | null };
}) {
  const t = useTranslations("Administration");
  return (
    <div ref={target} tabIndex={-1}>
      <Notice tone="danger" role="alert">
        {failure === "invalid"
          ? invalid
          : failure === "conflict"
            ? t("conflict")
            : failure === "notFound"
              ? t("accountGone")
              : t("failure")}
      </Notice>
    </div>
  );
}

/** Creates an access account, or with `userId` sets a temporary password on an existing one. */
export function AccessForm({ userId }: { userId?: string }) {
  const t = useTranslations("Administration"),
    id = useId(),
    ready = useHydrated(),
    { pending, failure, alert, submit } = useAdminForm();
  const title = t(userId ? "resetPassword" : "createUser");
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        await submit(
          userId ? `/api/admin/users/${userId}` : "/api/admin/users",
          userId ? "PATCH" : "POST",
          userId
            ? { action: "resetPassword", password: data.get("password") }
            : {
                name: data.get("name"),
                email: data.get("email"),
                password: data.get("password"),
              },
          t("saved"),
        );
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-3">
        <legend className="sr-only">{title}</legend>
        {!userId && (
          <>
            <Field id={`${id}-name`} label={t("name")}>
              <Input name="name" required maxLength={80} autoComplete="off" />
            </Field>
            <Field id={`${id}-email`} label={t("email")}>
              <Input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="off"
              />
            </Field>
          </>
        )}
        <Field
          id={`${id}-password`}
          label={t(userId ? "temporaryPassword" : "initialPassword")}
          help={
            <HelpPopover
              label={t(userId ? "temporaryPassword" : "initialPassword")}
            >
              {t("passwordHint")}
            </HelpPopover>
          }
        >
          <PasswordInput
            name="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
          />
        </Field>
      </fieldset>
      {failure && (
        <FormFailure failure={failure} invalid={t("invalid")} target={alert} />
      )}
      <div className="action-row flex flex-wrap justify-end gap-2">
        <FormDialogCancel />
        <Button type="submit" disabled={!ready || pending} aria-busy={pending}>
          {pending ? t("pending") : title}
        </Button>
      </div>
    </form>
  );
}

export function EditAccountForm({
  userId,
  name,
  email,
}: {
  userId: string;
  name: string;
  email: string;
}) {
  const t = useTranslations("Administration"),
    id = useId(),
    ready = useHydrated(),
    { pending, failure, alert, submit } = useAdminForm();
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        await submit(
          `/api/admin/users/${userId}`,
          "PATCH",
          {
            action: "edit",
            name: data.get("name"),
            email: data.get("email"),
          },
          t("edited"),
        );
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-3">
        <legend className="sr-only">{t("editAccount")}</legend>
        <Field id={`${id}-name`} label={t("name")}>
          <Input
            name="name"
            required
            maxLength={80}
            autoComplete="off"
            defaultValue={name}
          />
        </Field>
        <Field
          id={`${id}-email`}
          label={t("email")}
          help={
            <HelpPopover label={t("email")}>{t("emailEditHint")}</HelpPopover>
          }
        >
          <Input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            defaultValue={email}
          />
        </Field>
      </fieldset>
      {failure && (
        <FormFailure
          failure={failure}
          invalid={t("invalidEdit")}
          target={alert}
        />
      )}
      <div className="action-row flex flex-wrap justify-end gap-2">
        <FormDialogCancel />
        <Button type="submit" disabled={!ready || pending} aria-busy={pending}>
          {pending ? t("pending") : t("saveChanges")}
        </Button>
      </div>
    </form>
  );
}
