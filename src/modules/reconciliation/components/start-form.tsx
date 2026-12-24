"use client";
import { useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import type { Values } from "@/components/forms/fields";
import { QuestionForm } from "@/components/forms/question-form";
import { Notice } from "@/components/ui/notice";
import { useRecordDay } from "@/lib/use-day-month";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";
import { startDetailsOf, startProblems } from "../read-models/start-answers";

/** Starts a conference of one account and period against the balance the bank shows. */
export function StartReconciliationForm({
  accounts,
  withoutReference,
  initialAccountId,
  defaultFrom,
  defaultTo,
}: {
  accounts: AccountView[];
  /** Accounts that cannot have a calculated balance yet, flagged before starting. */
  withoutReference: string[];
  initialAccountId?: string;
  defaultFrom: string;
  defaultTo: string;
}) {
  const t = useTranslations("Reconciliation");
  const day = useRecordDay();
  const known =
    accounts.find((account) => account.id === initialAccountId) ??
    (accounts.length === 1 ? accounts[0] : undefined);
  const choices = accounts.map((item) => {
    const institution = findInstitution(item.institutionId);
    return {
      value: item.id,
      label: item.maskedIdentifier
        ? `${item.nickname} (${item.maskedIdentifier})`
        : item.nickname,
      icon: (
        <InstitutionMark
          size="xs"
          accent={institution?.accent}
          secondaryAccent={institution?.secondaryAccent}
          logo={institution?.logo}
          icon={accountIcon(item)}
        />
      ),
    };
  });
  const warning = (values: Values) =>
    withoutReference.includes(String(values.accountId)) && (
      <Notice tone="warning" role="note" className="mb-3">
        {t("startNoReference")}
      </Notice>
    );
  return (
    <QuestionForm
      name={`reconciliation-${known?.id ?? ""}`}
      endpoint="/api/reconciliations"
      initial={{
        accountId: known?.id ?? "",
        statementBalance: "",
        from: defaultFrom,
        to: defaultTo,
        note: "",
      }}
      data={(values) => [
        {
          id: "accountId",
          question: known ? undefined : t("accountQuestion"),
          fields: [
            {
              name: "accountId",
              label: t("account"),
              type: "select",
              options: choices,
            },
          ],
        },
        {
          id: "statementBalance",
          question: t("balanceQuestion", { date: day(String(values.to)) }),
          fields: [
            {
              name: "statementBalance",
              label: t("statementBalance"),
              type: "signed-money",
              currency: accounts.find(({ id }) => id === values.accountId)
                ?.currency,
              hint: t("balanceHint"),
            },
          ],
          extra: warning,
        },
        {
          id: "period",
          label: t("periodLine"),
          show: t("period", {
            from: day(String(values.from)),
            to: day(String(values.to)),
          }),
          fields: [
            { name: "from", label: t("from"), type: "date" },
            { name: "to", label: t("to"), type: "date" },
          ],
        },
        {
          id: "note",
          label: t("noteLine"),
          fields: [
            {
              name: "note",
              label: t("note"),
              type: "text",
              max: 300,
              optional: true,
            },
          ],
        },
      ]}
      build={startDetailsOf}
      problems={startProblems}
      message={(field) =>
        field === "to"
          ? t("periodError")
          : field === "statementBalance"
            ? t("balanceError")
            : undefined
      }
      failure={(failure) =>
        failure === "conflict" ? t("startConflict") : null
      }
      summary={(values) => (
        <>
          {warning(values)}
          <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
            {t("period", {
              from: day(String(values.from)),
              to: day(String(values.to)),
            })}
          </p>
        </>
      )}
      submitLabel={t("start")}
      savedLabel={t("started")}
      reviewHref="/app/reconciliation"
      redirectTo={(result) =>
        `/app/reconciliation/${(result as { reconciliation?: { id: string } }).reconciliation?.id ?? ""}`
      }
    />
  );
}
