"use client";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import { starterLocales } from "../domain/starter-labels";
import { MutationError, useMutation } from "./mutation";

/** Offered wherever someone needs a category and has none yet. */
export function StarterCategories({ onAdded }: { onAdded?: () => void }) {
  const t = useTranslations("LedgerExtras");
  const locale = useLocale();
  const router = useRouter();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  return (
    <div className="space-y-2">
      <Button
        variant="soft"
        size="sm"
        disabled={!ready || pending}
        aria-busy={pending}
        onClick={async () => {
          const added = await send("/api/ledger/labels/starter", "POST", {
            locale: starterLocales.find((item) => item === locale) ?? "pt-BR",
          });
          if (!added) return;
          onAdded?.();
          // Some forms get their categories from the page, not from the synced entities.
          router.refresh();
        }}
      >
        <ListPlus aria-hidden="true" />
        {t(pending ? "starterAdding" : "starterAdd")}
      </Button>
      <p className="text-xs leading-4 text-muted-foreground">
        {t("starterNote")}
      </p>
      <MutationError error={error} reviewHref="/app/organization" />
    </div>
  );
}
