"use client";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations("IdentityFlow");
  return (
    <div role="alert">
      <h1 className="sr-only">{t("unavailable")}</h1>
      <EmptyState
        icon={CircleAlert}
        tone="danger"
        heading="p"
        title={t("unavailable")}
        action={<Button onClick={retry}>{t("retry")}</Button>}
      />
    </div>
  );
}
