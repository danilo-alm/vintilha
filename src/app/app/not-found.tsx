import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
export default async function NotFound() {
  const t = await getTranslations("IdentityFlow");
  return (
    <>
      <h1 className="sr-only">{t("notFound")}</h1>
      <EmptyState
        icon={SearchX}
        tone="neutral"
        heading="p"
        title={t("notFound")}
        action={
          <Button asChild variant="outline">
            <Link href="/app/accounts">{t("accounts")}</Link>
          </Button>
        }
      />
    </>
  );
}
