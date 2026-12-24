"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { DataLines, LineSaved } from "@/components/forms/data-lines";
import type { Values } from "@/components/forms/fields";
import { todayInBrazil } from "@/lib/brazil-date";
import { useRecordEdit } from "@/components/forms/use-record-edit";
import { MutationError } from "@/modules/transactions/components/mutation";
import { currentCycle, type Card } from "../domain/card";
import {
  answersOfCard,
  cardDetailsOf,
  cardProblems,
  type CardAnswers,
} from "../read-models/card-answers";
import { useCardLines } from "./card-lines";
import { TermsReview, useTermsPreview } from "./terms-review";

type EditableCard = Omit<Card, "connectionReference" | "connectionImports">;

/** The data of the card as lines; each one is changed and saved alone. */
export function CardEdit({
  card,
  accounts,
  cycles = [],
  today = todayInBrazil(),
}: {
  card: EditableCard;
  accounts: readonly { id: string; nickname: string }[];
  /** Known invoices of the card, offered as the starting point of new closing or due days. */
  cycles?: readonly string[];
  today?: string;
}) {
  const t = useTranslations("Cards");
  const steps = useTranslations("Steps");
  const {
    current: shown,
    confirmed,
    pending,
    error,
    save,
  } = useRecordEdit(card, `/api/cards/${card.id}`, "card");
  const answers = answersOfCard(shown);
  const { line, message } = useCardLines(answers, shown.nickname, accounts);

  const current = currentCycle(shown, today);
  const [chosenCycle, setFromCycle] = useState<string | null>(null);
  const fromCycle = chosenCycle ?? current;
  const [draft, setDraft] = useState<Values | null>(null);
  /** New days, once both are valid: their effect on each statement is shown before saving. */
  const newDays = (candidate: Values) => {
    const next = cardDetailsOf(candidate as CardAnswers, "");
    const refused = cardProblems(next);
    const { closingDay, dueDay } = next;
    return refused.includes("closingDay") ||
      refused.includes("dueDay") ||
      (closingDay === shown.closingDay && dueDay === shown.dueDay)
      ? null
      : { closingDay, dueDay, fromCycle };
  };
  const preview = useTermsPreview(card.id, draft && newDays(draft));

  return (
    <div className="@container">
      <DataLines
        id={`card-${card.id}`}
        saves
        lines={[
          line.nickname,
          line.bank,
          {
            ...line.statement,
            blocked: (values) => !!newDays(values) && !preview.invoices,
            extra: (values, held) =>
              newDays(values) && (
                <TermsReview
                  cycles={cycles}
                  current={current}
                  fromCycle={fromCycle}
                  onFromCycle={setFromCycle}
                  invoices={preview.invoices}
                  failed={preview.failed}
                  retry={preview.retry}
                  blocked={held}
                />
              ),
          },
          line.creditLimit,
          line.last4,
          line.brand,
          line.payAccountId,
          line.product,
        ]}
        values={answers}
        problems={(candidate) =>
          cardProblems(cardDetailsOf(candidate as CardAnswers, ""))
        }
        message={message}
        action={steps("save")}
        pending={pending}
        onDraft={(values) => {
          setDraft(values);
          if (!values) setFromCycle(null);
        }}
        onSave={(candidate) =>
          save(
            cardDetailsOf(candidate as CardAnswers, ""),
            newDays(candidate) ? { effectiveFromCycle: fromCycle } : undefined,
          )
        }
      />
      <div className="mt-3">
        <LineSaved>{confirmed ? t("saved") : null}</LineSaved>
        <MutationError error={error} reviewHref={`/app/cards/${card.id}`} />
      </div>
    </div>
  );
}
