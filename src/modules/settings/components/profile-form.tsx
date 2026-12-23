"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { notify } from "@/lib/notify";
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
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const result = await send("/api/access/profile", "PATCH", {
          name: String(data.get("name") ?? "").trim(),
        });
        if (result) {
          notify(t("nameSaved"));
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
      </div>
    </form>
  );
}
