import { getFormatter, getTranslations } from "next-intl/server";
import { KeyRound, TerminalSquare } from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { tokenScopes } from "@/modules/api-tokens/application/tokens";
import {
  CreateToken,
  RevokeToken,
} from "@/modules/settings/components/api-tokens";
import { SettingsTabs } from "@/modules/settings/components/settings-tabs";

export default async function ApiSettingsPage() {
  const { tokens, cookie } = await privatePage();
  const t = await getTranslations("Settings");
  const format = await getFormatter();
  const list = await tokens.list(cookie);
  const now = new Date().toISOString();
  const when = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: "medium" });
  const create = (
    <FormDialog title={t("tokenCreate")} triggerLabel={t("tokenCreate")}>
      <CreateToken scopes={tokenScopes} />
    </FormDialog>
  );
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("apiIntro")}
        actions={list.length > 0 && create}
      />
      <SettingsTabs current="api" />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {list.length ? (
          <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {list.map((token) => {
              const state = token.revokedAt
                ? "revoked"
                : token.expiresAt && token.expiresAt < now
                  ? "expired"
                  : "active";
              return (
                <li key={token.id} className="min-w-0">
                  <Card className="h-full p-3.5">
                    <div className="flex items-start gap-2.5">
                      <IconTile
                        icon={KeyRound}
                        tone={state === "active" ? "primary" : "neutral"}
                      />
                      <div className="min-w-0 flex-1">
                        <h2 className="flex flex-wrap items-center gap-x-1.5 text-sm leading-5 font-semibold [overflow-wrap:anywhere]">
                          {token.name}
                          <Badge
                            tone={state === "active" ? "success" : "neutral"}
                          >
                            {t(`tokenState_${state}`)}
                          </Badge>
                        </h2>
                        <code className="font-mono text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                          {token.prefix}…
                        </code>
                      </div>
                      {state === "active" && (
                        <RevokeToken id={token.id} name={token.name} />
                      )}
                    </div>
                    <p className="mt-2 text-xs leading-4 text-muted-foreground">
                      {token.scopes
                        .map((scope) => t(`scope_${scope}`))
                        .join(", ")}
                    </p>
                    <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                      {token.lastUsedAt
                        ? t("tokenLastUsed", { date: when(token.lastUsedAt) })
                        : t("tokenNeverUsed")}
                      {" · "}
                      {token.expiresAt
                        ? t("tokenExpires", { date: when(token.expiresAt) })
                        : t("tokenNoExpiry")}
                    </p>
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={KeyRound}
            title={t("tokensEmptyTitle")}
            description={t("tokensEmpty")}
            action={create}
          />
        )}
        <Panel title={t("howToUse")} icon={TerminalSquare}>
          <p className="text-[13px] leading-5 text-muted-foreground">
            {t("readOnlyNote")}
          </p>
          <h3 className="mt-3 text-[13px] leading-5 font-medium">
            {t("apiHeading")}
          </h3>
          <p className="text-xs leading-4 text-muted-foreground">
            {t("apiNote")}
          </p>
          <pre className="mt-1.5 overflow-x-auto rounded-lg bg-subtle px-3 py-2 font-mono text-xs leading-5">
            {"GET /api/v1/accounts\nAuthorization: Bearer <token>"}
          </pre>
          <a
            href="/api/v1/openapi"
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
          >
            {t("apiDocs")}
          </a>
          <h3 className="mt-3 text-[13px] leading-5 font-medium">
            {t("mcpHeading")}
          </h3>
          <p className="text-xs leading-4 text-muted-foreground">
            {t("mcpNote")}
          </p>
          <pre className="mt-1.5 overflow-x-auto rounded-lg bg-subtle px-3 py-2 font-mono text-xs leading-5">
            {"POST /api/mcp\nAuthorization: Bearer <token>"}
          </pre>
        </Panel>
      </div>
    </>
  );
}
