import {
  Baby,
  Banknote,
  BriefcaseBusiness,
  CarFront,
  Clapperboard,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Lightbulb,
  PawPrint,
  Plane,
  Receipt,
  Shirt,
  ShoppingBag,
  Shapes,
  Tag,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Label } from "../domain/ledger";
import { defaultLabelIcon, type LabelIconKey } from "../domain/label-icon";

const icons: Record<LabelIconKey, LucideIcon> = {
  home: House,
  food: Utensils,
  transport: CarFront,
  shopping: ShoppingBag,
  health: HeartPulse,
  education: GraduationCap,
  utilities: Lightbulb,
  leisure: Clapperboard,
  travel: Plane,
  work: BriefcaseBusiness,
  family: Baby,
  pets: PawPrint,
  services: Receipt,
  gifts: Gift,
  clothing: Shirt,
  finance: Banknote,
  tag: Tag,
  other: Shapes,
};

export function LabelIcon({
  icon,
  className,
}: {
  icon: LabelIconKey;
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
