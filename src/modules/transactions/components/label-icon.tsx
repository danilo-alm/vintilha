import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  HousingIcon,
  GroceriesIcon,
  FoodIcon,
  TransportIcon,
  ShoppingIcon,
  HealthIcon,
  EducationIcon,
  UtilitiesIcon,
  LeisureIcon,
  TravelIcon,
  WorkIcon,
  ExtrasIcon,
  FamilyIcon,
  PetsIcon,
  SubscriptionsIcon,
  GiftsIcon,
  ClothingIcon,
  TaxesIcon,
  OrganizationIcon,
  CategoriesIcon,
  UncategorizedIcon,
  type IconComponent,
} from "@/components/icons";
import { catalogIcons } from "@/components/icons/catalog";
import { cn } from "@/lib/utils";
import type { Label } from "../domain/ledger";
import { labelHref } from "../presentation/filters-query";
import { defaultLabelIcon, type LabelIconKey } from "../domain/label-icon";

/** "uncategorized" is only a state: it is not a choice in the icon picker. */
const icons: Record<LabelIconKey | "uncategorized", IconComponent> = {
  ...catalogIcons,
  home: HousingIcon,
  groceries: GroceriesIcon,
  food: FoodIcon,
  transport: TransportIcon,
  shopping: ShoppingIcon,
  health: HealthIcon,
  education: EducationIcon,
  utilities: UtilitiesIcon,
  leisure: LeisureIcon,
  travel: TravelIcon,
  work: WorkIcon,
  extras: ExtrasIcon,
  family: FamilyIcon,
  pets: PetsIcon,
  services: SubscriptionsIcon,
  gifts: GiftsIcon,
  clothing: ClothingIcon,
  finance: TaxesIcon,
  tag: OrganizationIcon,
  other: CategoriesIcon,
  uncategorized: UncategorizedIcon,
};

export function LabelIcon({
  icon,
  className,
}: {
  icon: LabelIconKey | "uncategorized";
  className?: string;
}) {
  const Icon = icons[icon];
  return (
    <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} />
  );
}

export function LabelDisplay({
  label,
  className,
}: {
  label: Pick<Label, "name" | "type"> & Partial<Pick<Label, "icon">>;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <LabelIcon icon={label.icon ?? defaultLabelIcon(label.type)} />
      <span className="break-words">{label.name}</span>
    </span>
  );
}

/** A category or tag that leads to its records; without one, to those that still need a category. */
export function LabelLink({
  label,
  className,
}: {
  label?: Pick<Label, "id" | "name" | "type"> & Partial<Pick<Label, "icon">>;
  className?: string;
}) {
  const t = useTranslations("LedgerFlow");
  return (
    <Link
      href={labelHref(label)}
      className={cn(
        "inline-flex min-h-11 max-w-full min-w-0 items-center hover:underline pointer-fine:min-h-0",
        label ? "text-primary" : "text-warning",
        className,
      )}
    >
      {label ? <LabelDisplay label={label} /> : t("uncategorized")}
    </Link>
  );
}
