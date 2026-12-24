"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import {
  ChoiceGrid,
  ChoiceSearch,
  type Choice,
} from "@/components/forms/choices";
import { BankIcon } from "@/components/icons";
import { institutions } from "@/modules/institutions/catalog";
import {
  answersTo,
  searchInstitutions,
} from "@/modules/institutions/suggestions";
import { institutionChoice, placeChoice } from "./institution-choices";

/** Opens the whole list; never an answer. */
const openList = "all";

/**
 * Which bank: the likely ones to tap, a name to type, and the whole list only for who asks for it
 * (D-67). The search is there from the start and never takes the focus, so that on a phone the
 * keyboard does not cover the suggestions.
 */
export function InstitutionQuestion({
  label,
  value,
  suggested,
  places = [],
  other,
  onChoose,
}: {
  label: string;
  value: string;
  suggested: readonly (typeof institutions)[number][];
  /** What is not a bank and can also be the answer, such as cash. */
  places?: readonly Choice[];
  /** The answer for a bank out of the catalog. */
  other: string;
  onChoose: (value: string) => void;
}) {
  const t = useTranslations("BankChoice");
  const [typed, setTyped] = useState("");
  const [all, setAll] = useState(value === other);
  const list = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    // The button that opened the list is gone with it.
    if (all && opened.current)
      list.current
        ?.querySelector<HTMLElement>("button")
        ?.focus({ preventScroll: true });
  }, [all]);

  const searching = typed.trim() !== "";
  const chosen = institutions.find(({ id }) => id === value);
  const banks = searching
    ? searchInstitutions(typed)
    : all
      ? institutions
      : chosen && !suggested.includes(chosen)
        ? [chosen, ...suggested]
        : suggested;
  const others = searching
    ? places.filter((place) => answersTo([place.label], typed))
    : places;
  const found = [...banks.map(institutionChoice), ...others];
  const nothing = searching && !found.length;
  const last =
    searching || all
      ? placeChoice(other, t(nothing ? "goOn" : "notListed"), BankIcon)
      : {
          ...placeChoice(openList, t("another"), BankIcon),
          detail: <ChevronDown aria-hidden="true" className="size-4" />,
        };
  return (
    <ChoiceSearch
      label={t("search")}
      query={typed}
      onQuery={setTyped}
      only={found.length === 1 ? found[0] : undefined}
      onChoose={onChoose}
      status={nothing ? t("nothing") : null}
    >
      <div ref={list}>
        <ChoiceGrid
          label={label}
          searchable={false}
          value={value}
          choices={[...found, last]}
          onChoose={(choice) => {
            if (choice !== openList) return onChoose(choice);
            opened.current = true;
            setAll(true);
          }}
        />
      </div>
    </ChoiceSearch>
  );
}
