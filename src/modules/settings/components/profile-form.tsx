"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const t = useTranslations("Settings");
  const router = useRouter();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="space-y-3"
      onChange={() => setSaved(false)}
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const result = await send("/api/access/profile", "PATCH", {
          name: String(data.get("name") ?? "").trim(),
        });
        if (result) {
          setSaved(true);
          router.refresh();
        }
      }}
    >
      <Field id="profile-name" label={t("name")}>
        <Input
          name="name"
          required
          maxLength={120}
          autoComplete="name"
          defaultValue={name}
        />
      </Field>
      <Field id="profile-email" label={t("email")} hint={t("emailNote")}>
        <Input
          type="email"
          readOnly

          value={email}
        />
      </Field>
      <MutationError error={error} reviewHref="/app/settings" />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          variant="outline"
          aria-busy={pending}
          disabled={!ready || pending}
        >
          {t("saveName")}
        </Button>
        <p
          role="status"
          className="flex items-center gap-1 text-xs text-success"
        >
          {saved && (
            <>
              <Check aria-hidden="true" className="size-3.5" />
              {t("nameSaved")}
            </>
          )}
        </p>
      </div>
    </form>
  );
}
