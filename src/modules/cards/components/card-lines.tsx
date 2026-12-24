"use client";

import { useTranslations } from "next-intl";
import type { DataLine } from "@/components/forms/data-lines";
import {
  InstitutionLine,
  institutionOptions,
} from "@/components/financial/institution-choices";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { cardBrands } from "../domain/card";
import { otherBank, type CardAnswers } from "../read-models/card-answers";

/** Each datum of a card as a line, the same while it is created and when it is changed later. */
export function useCardLines(
  answers: CardAnswers,
  name: string,
  accounts: readonly { id: string; nickname: string }[],
) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const institution = findInstitution(answers.bank);
  const line = {
    nickname: {
      id: "nickname",
      label: t("nameLine"),
      show: name || null,
      start: { nickname: name },
      fields: [
        { name: "nickname", label: t("nickname"), type: "text", max: 80 },
      ],
    },
    bank: {
      id: "bank",
      label: t("institution"),
      show: institution ? (
        <InstitutionLine institution={institution} />
      ) : (
        t("noInstitution")
      ),
      fields: [
        {
          name: "bank",
          label: t("institution"),
          type: "select",
          options: [
            { value: otherBank, label: t("noInstitution") },
            ...institutionOptions(),
          ],
        },
      ],
    },
    statement: {
      id: "statement",
      label: t("statementLine"),
      show: t("statementDays", {
        closing: answers.closingDay,
        due: answers.dueDay,
      }),
      fields: [
        {
          name: "dueDay",
          label: t("dueDay"),
          type: "integer",
          min: 1,
          max: 31,
        },
        {
          name: "closingDay",
          label: t("closingDay"),
          type: "integer",
          min: 1,
          max: 31,
          hint: t("dayHint"),
        },
      ],
    },
    creditLimit: {
      id: "creditLimit",
      label: t("limitLine"),
      show: answers.creditLimit ? (
        <MoneyValue value={answers.creditLimit} />
      ) : null,
      fields: [
        {
          name: "creditLimit",
          label: t("limit"),
          type: "money",
          optional: true,
          hint: t("limitHint"),
        },
      ],
    },
    last4: {
      id: "last4",
      label: t("last4"),
      show: answers.last4 ? `•••• ${answers.last4}` : null,
      fields: [
        {
          name: "last4",
          label: t("last4"),
          type: "text",
          max: 4,
          optional: true,
          hint: t("last4Hint"),
        },
      ],
    },
    brand: {
      id: "brand",
      label: t("brandLine"),
      show: answers.brand
        ? extras(`brand_${answers.brand as (typeof cardBrands)[number]}`)
        : null,
      fields: [
        {
          name: "brand",
          label: extras("brand"),
          type: "select",
          options: [
            { value: "", label: t("none") },
            ...cardBrands.map((item) => ({
              value: item,
              label: extras(`brand_${item}`),
            })),
          ],
        },
      ],
    },
    payAccountId: {
      id: "payAccountId",
      label: t("payAccountLine"),
      show:
        accounts.find(({ id }) => id === answers.payAccountId)?.nickname ??
        null,
      fields: [
        {
          name: "payAccountId",
          label: t("payAccount"),
          type: "select",
          options: [
            { value: "", label: t("none") },
            ...accounts.map(({ id, nickname }) => ({
              value: id,
              label: nickname,
            })),
          ],
        },
      ],
    },
    product: {
      id: "product",
      label: t("productLine"),
      show: answers.product || null,
      fields: [
        {
          name: "product",
          label: t("product"),
          type: "text",
          max: 80,
          optional: true,
        },
      ],
    },
  } satisfies Record<string, DataLine>;
  const message = (field: string, candidate: { creditLimit?: unknown }) =>
    ({
      nickname: t("nicknameError"),
      last4: t("last4Error"),
      dueDay: t("dayError"),
      closingDay: t("dayError"),
      creditLimit: t(
        /[1-9]/u.test(String(candidate.creditLimit ?? ""))
          ? "limitError"
          : "limitPositive",
      ),
    })[field] ?? t("nicknameError");
  return { line, message };
}
