import type { Choice } from "@/components/forms/choices";
import type { SelectOption } from "@/components/ui/select";
import type { IconComponent } from "@/components/icons";
import { institutions } from "@/modules/institutions/catalog";
import { InstitutionMark } from "./institution-identity";

type Institution = (typeof institutions)[number];

/** The name people say; the full one is written wherever there is room for it. */
export const everydayName = (institution: Institution) =>
  institution.shortName ?? institution.name;

/** A bank to be chosen by its logo and name in one tap. */
export const institutionChoice = (institution: Institution): Choice => ({
  value: institution.id,
  label: everydayName(institution),
  mark: (
    <InstitutionMark
      accent={institution.accent}
      secondaryAccent={institution.secondaryAccent}
      logo={institution.logo}
    />
  ),
});

/** A place that is not in the catalog, next to the banks. */
export const placeChoice = (
  value: string,
  label: string,
  icon: IconComponent,
): Choice => ({ value, label, mark: <InstitutionMark icon={icon} /> });

export const institutionOptions = (): SelectOption[] =>
  institutions.map((institution) => ({
    value: institution.id,
    label: institution.name,
    icon: (
      <InstitutionMark
        size="xs"
        accent={institution.accent}
        secondaryAccent={institution.secondaryAccent}
        logo={institution.logo}
      />
    ),
  }));

/** The institution of a line that is only read. */
export function InstitutionLine({ institution }: { institution: Institution }) {
  return (
    <span className="flex items-center gap-2">
      <InstitutionMark
        size="xs"
        accent={institution.accent}
        secondaryAccent={institution.secondaryAccent}
        logo={institution.logo}
      />
      {institution.name}
    </span>
  );
}
