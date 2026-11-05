import { getTranslations } from "next-intl/server";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { moduleCatalog } from "@/modules/roadmap/catalog";

/** Without the persistent application only the catalog is public: its modules stay pending. */
function publicStatus(key: string) {
  if (key === "accounts") return "syntheticOnly";
  if (key === "operations") return "operationsPartial";
  if (key === "interface") return "partial";
  if (key === "transactions" || key === "dashboard") return "ledgerPartial";
  return "planned";
}

export default async function ModulesPage() {
  const t = await getTranslations("Modules");
  const persistent = process.env.VINTILHA_APP_ENABLED === "true";
  return (
    <WorkspaceShell persistent={persistent}>
      <PageHeader
        title={t("title")}
        description={t(persistent ? "persistentNote" : "note")}
      />
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {moduleCatalog.map((module) => {
          const note = persistent ? module.note : publicStatus(module.key);
          const badge = persistent
            ? module.status
            : note === "planned"
              ? "planned"
              : "partial";
          return (
            <li key={module.key} className="min-w-0">
              <Card className="h-full p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm leading-5 font-semibold">
                    {t(module.key)}
                  </h2>
                  <Badge
                    tone={
                      badge === "partial"
                        ? "primary"
                        : badge === "connector"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {t(
                      badge === "partial"
                        ? "badgePartial"
                        : badge === "connector"
                          ? "badgeConnector"
                          : "badgePlanned",
                    )}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-4 text-muted-foreground">
                  {t(note)}
                </p>
                <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
                  {module.requirements.join(" · ")}
                </p>
              </Card>
            </li>
          );
        })}
      </ul>
    </WorkspaceShell>
  );
}
