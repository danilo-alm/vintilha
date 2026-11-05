import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  CreditCard,
  Flag,
  Landmark,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "@/components/ui/icon-tile";
import type { AgendaItem } from "../application/planning";

/** What an agenda item means to the reader; each one has its own shape, not only a color. */
export const agendaCategories = [
  "income",
  "expense",
  "invoice",
  "closing",
  "goal",
  "debit",
] as const;
export type AgendaCategory = (typeof agendaCategories)[number];
export const agendaStyle: Record<
  AgendaCategory,
  { icon: LucideIcon; tone: Tone; text: string }
> = {
  income: { icon: ArrowDownLeft, tone: "success", text: "text-success" },
  expense: { icon: ArrowUpRight, tone: "rose", text: "text-rose" },
  invoice: { icon: CreditCard, tone: "primary", text: "text-primary" },
  closing: { icon: CalendarCheck, tone: "amber", text: "text-amber" },
  goal: { icon: Flag, tone: "teal", text: "text-teal" },
  debit: { icon: Landmark, tone: "neutral", text: "text-muted-foreground" },
};
export function agendaCategory(
  item: Pick<AgendaItem, "type" | "kind">,
): AgendaCategory {
  if (item.type === "invoice-due") return "invoice";
  if (item.type === "invoice-closing") return "closing";
  if (item.type === "goal-deadline") return "goal";
  return item.kind === "income" ? "income" : "expense";
}
