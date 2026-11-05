import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SearchX } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
export default async function NotFound() {
  const t = await getTranslations("Workspace");
  return (
    <WorkspaceShell>
      <h1 className="sr-only">{t("notAvailable")}</h1>
      <EmptyState
        icon={SearchX}
        tone="neutral"
        heading="p"
        title={t("notAvailable")}
        description={t("notAvailableNote")}
        action={
          <Button asChild variant="outline">
            <Link href="/login">{t("backHome")}</Link>
          </Button>
        }
      />
    </WorkspaceShell>
  );
}
