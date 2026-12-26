"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ChoiceRows,
  ChoiceSearch,
  type Choice,
} from "@/components/forms/choices";
import { institutions } from "@/modules/institutions/catalog";
import { searchInstitutions } from "@/modules/institutions/suggestions";
import { institutionChoice } from "./institution-choices";

/**
 * Which bank: the likely ones first (D-67), then all the others as the list scrolls, and the answer
 * for what is not there always at the foot. The search is there from the start and never takes the
 * focus, so that on a phone the keyboard does not cover the list.
 */
export function InstitutionQuestion({
  label,
  value,
  suggested,
  other,
  onChoose,
}: {
  label: string;
  value: string;
  suggested: readonly (typeof institutions)[number][];
  /** The answer for what is not in the catalog. */
  other: Choice;
  onChoose: (value: string) => void;
}) {
  const t = useTranslations("BankChoice");
  const [typed, setTyped] = useState("");
  const searching = typed.trim() !== "";
  const banks = (
    searching
      ? searchInstitutions(typed)
      : [
          ...suggested,
          ...institutions.filter((bank) => !suggested.includes(bank)),
        ]
  ).map(institutionChoice);
  return (
    <ChoiceSearch
      label={t("search")}
      query={typed}
      onQuery={setTyped}
      only={banks.length === 1 ? banks[0] : undefined}
      onChoose={onChoose}
      status={searching && !banks.length ? t("nothing") : null}
    >
      <ChoiceRows
        label={label}
        value={value}
        choices={banks}
        fixed={other}
        onChoose={onChoose}
      />
    </ChoiceSearch>
  );
}
