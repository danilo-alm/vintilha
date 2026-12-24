"use client";

import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { DataLines, LineSaved } from "@/components/forms/data-lines";
import { useRecordEdit } from "@/components/forms/use-record-edit";
import { MutationError } from "@/modules/transactions/components/mutation";
import type { AccountView } from "../domain/account";
import {
  accountDetailsOf,
  accountProblems,
  answersOfAccount,
  type AccountAnswers,
} from "../read-models/account-answers";
import { useAccountLines } from "./account-lines";

/** The data of the account as lines; each one is changed and saved alone. */
export function AccountEdit({
  account,
  basePath,
  apiPath,
}: {
  account: AccountView;
  basePath: string;
  apiPath: string;
}) {
  const t = useTranslations("PersistentAccounts");
  const steps = useTranslations("Steps");
  const { current, confirmed, pending, error, save } = useRecordEdit(
    account,
    `${apiPath}/accounts/${account.id}`,
    "account",
  );
  const answers = answersOfAccount(current);
  const { line, message } = useAccountLines(answers, current.nickname);
  return (
    <div className="@container">
      <DataLines
        id={`account-${account.id}`}
        saves
        lines={[
          line.nickname,
          line.place,
          line.type,
          line.maskedIdentifier,
          line.fixedCurrency,
        ]}
        toggles={[
          {
            id: "favorite",
            label: t("favorite"),
            icon: <Star aria-hidden="true" />,
            pressed: answers.favorite,
            onToggle: () =>
              void save(
                accountDetailsOf(
                  { ...answers, favorite: !answers.favorite },
                  "",
                ),
              ),
          },
        ]}
        values={answers}
        problems={(candidate) =>
          accountProblems(accountDetailsOf(candidate as AccountAnswers, ""))
        }
        message={message}
        action={steps("save")}
        pending={pending}
        onSave={(candidate) =>
          save(accountDetailsOf(candidate as AccountAnswers, ""))
        }
      />
      <div className="mt-3">
        <LineSaved>{confirmed ? t("saved") : null}</LineSaved>
        <MutationError
          error={error}
          reviewHref={`${basePath}/accounts/${account.id}`}
        />
      </div>
    </div>
  );
}
