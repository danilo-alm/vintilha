import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Download, ArrowRight, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { identityPage } from "@/entrypoints/identity";
import { isApplicationFailure } from "@/modules/access/application/access";
import { AuditFilters } from "@/modules/administration/components/audit-filters";
import {
  auditHref,
  type AuditFilterValues,
} from "@/modules/administration/components/audit-href";
import {
  AuditTimeline,
  categoryLook,
} from "@/modules/administration/components/audit-timeline";
import type { Administration } from "@/modules/administration/application/administration";
import {
  auditCategories,
  type AuditCategory,
} from "@/modules/administration/domain/audit";

const text = (value: string | string[] | undefined) =>
  typeof value === "string" && value ? value : undefined;

/** Unknown parameters are ignored; known ones are judged by the use case, not here. */
function filtersFrom(params: Record<string, string | string[] | undefined>) {
  const values: AuditFilterValues = {
    category: text(params.category) as AuditCategory | undefined,
    action: text(params.action),
    account: text(params.account),
    from: text(params.from),
    to: text(params.to),
  };
  return { values, cursor: text(params.cursor) };
}

/** A hand-edited or stale address must not break the page: it falls back to the whole trail. */
async function readTrail(
  administration: Administration,
  cookie: string | undefined,
  requested: ReturnType<typeof filtersFrom>,
) {
  const read = ({ values, cursor }: typeof requested) =>
    administration.audit(cookie, {
      ...Object.fromEntries(Object.entries(values).filter(([, v]) => v)),
      ...(cursor ? { cursor } : {}),
    });
  try {
    return { ...requested, page: await read(requested), invalid: false };
  } catch (error) {
    if (!isApplicationFailure(error) || error.code !== "invalid") throw error;
    const clean = { values: {} as AuditFilterValues, cursor: undefined };
    return { ...clean, page: await read(clean), invalid: true };
  }
}

export default async function AdminAudit({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { administration, cookie, account } = await identityPage(true);
  const [params, users, t] = await Promise.all([
    searchParams,
    administration.list(cookie),
    getTranslations("Administration"),
  ]);
  const { values, cursor, page, invalid } = await readTrail(
    administration,
    cookie,
    filtersFrom(params),
  );
  const accounts = [
    { value: account.userId, label: t("administrator") },
    ...users.map((person) => ({
      value: person.userId,
      label: `${person.name} · ${person.email}`,
    })),
  ];
  // An account already deleted is still a valid subject of the trail.
  if (values.account && !accounts.some((v) => v.value === values.account))
    accounts.push({
      value: values.account,
      label: `${t("deletedAccount")} #${values.account.slice(0, 8)}`,
    });
  const filtered = Object.values(values).some(Boolean);
  return (
    <>
      <PageHeader
        title={t("audit")}
        description={t("auditHint")}
        actions={
          <Button asChild variant="outline">
            <a href={auditHref(values, "/api/admin/audit/export")} download>
              <Download aria-hidden="true" />
              {t("exportCsv")}
            </a>
          </Button>
        }
      />
      {invalid && (
        <Notice tone="warning" className="mb-3">
          {t("filtersInvalid")}
        </Notice>
      )}
      <SegmentedNav
        className="mb-3 max-sm:[&_svg]:hidden"
        label={t("filterCategory")}
        scroll={false}
        items={[
          {
            href: auditHref({ ...values, category: undefined }),
            label: t("categoriesAll"),
            current: !values.category,
          },
          ...auditCategories.map((category) => ({
            href: auditHref({ ...values, category, action: undefined }),
            label: t(`categories.${category}`),
            icon: categoryLook[category].icon,
            current: values.category === category,
          })),
        ]}
      />
      <Card className="mb-3 p-1.5 sm:p-3.5">
        <AuditFilters values={values} accounts={accounts} />
      </Card>
      {page.events.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          tone="neutral"
          title={t(filtered ? "auditNoMatches" : "auditEmpty")}
          action={
            cursor || filtered ? (
              <Button asChild variant="outline">
                <Link href="/admin/audit">{t("clearFilters")}</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <AuditTimeline
            events={page.events}
            administratorId={account.userId}
            grouped
          />
        </Card>
      )}
      {(cursor || page.nextCursor) && (
        <nav
          aria-label={t("auditPages")}
          className="mt-3 flex flex-wrap justify-end gap-2"
        >
          {cursor && (
            <Button asChild variant="ghost">
              <Link href={auditHref(values)}>{t("auditNewest")}</Link>
            </Button>
          )}
          {page.nextCursor && (
            <Button asChild variant="outline">
              <Link
                href={auditHref(values, undefined, {
                  cursor: page.nextCursor,
                })}
              >
                {t("auditOlder")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
