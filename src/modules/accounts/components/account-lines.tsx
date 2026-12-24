"use client";

import { useLocale, useTranslations } from "next-intl";
import type { DataLine } from "@/components/forms/data-lines";
import {
  InstitutionLine,
  institutionOptions,
} from "@/components/financial/institution-choices";
import { currencies } from "@/modules/currencies/domain/fx";
import {
  currencyLabel,
  currencyName,
} from "@/modules/currencies/components/format";
import { findInstitution } from "@/modules/institutions/catalog";
import { accountTypes, type AccountType } from "../domain/account";
import {
  otherPlace,
  type AccountAnswers,
} from "../read-models/account-answers";

/** Each datum of an account as a line, the same while it is created and when it is changed later. */
export function useAccountLines(answers: AccountAnswers, name: string) {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const locale = useLocale();
  const institution = findInstitution(answers.place);
  const line = {
    nickname: {
      id: "nickname",
      label: t("nameLine"),
      show: name,
      start: { nickname: name },
      fields: [
        { name: "nickname", label: t("nickname"), type: "text", max: 80 },
      ],
    },
    place: {
      id: "place",
      label: t("institution"),
      show: institution ? (
        <InstitutionLine institution={institution} />
      ) : (
        t("noInstitution")
      ),
      fields: [
        {
          name: "place",
          label: t("institution"),
          type: "select",
          options: [
            { value: otherPlace, label: t("noInstitution") },
            ...institutionOptions(),
          ],
        },
      ],
    },
    type: {
      id: "type",
      label: t("typeLine"),
      show: t(answers.type as AccountType),
      fields: [
        {
          name: "type",
          label: t("type"),
          type: "select",
          options: accountTypes.map((type) => ({
            value: type,
            label: t(type),
          })),
        },
      ],
    },
    currency: {
      id: "currency",
      label: extras("currency"),
      show: currencyName(answers.currency, locale),
      fields: [
        {
          name: "currency",
          label: extras("currency"),
          type: "select",
          hint: extras("currencyForeignHint"),
          options: currencies.map((code) => ({
            value: code,
            label: currencyLabel(code, locale),
          })),
        },
      ],
    },
    fixedCurrency: {
      id: "currency",
      label: extras("currency"),
      show: currencyName(answers.currency, locale),
      help: extras("currencyFixedHint"),
    },
    maskedIdentifier: {
      id: "maskedIdentifier",
      label: t("endingLine"),
      show: answers.maskedIdentifier || null,
      fields: [
        {
          name: "maskedIdentifier",
          label: extras("identifier"),
          type: "text",
          max: 8,
          optional: true,
          hint: extras("identifierHint"),
        },
      ],
    },
  } satisfies Record<string, DataLine>;
  const message = (field: string) =>
    field === "nickname"
      ? t("nicknameError")
      : field === "maskedIdentifier"
        ? extras("identifierError")
        : t("invalid");
  return { line, message };
}
