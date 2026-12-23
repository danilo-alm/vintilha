import { CalendarCheck } from "lucide-react";
import {
  AccountsIcon,
  CardsIcon,
  ExpenseIcon,
  GoalIcon,
  IncomeIcon,
  type IconComponent,
} from "@/components/icons";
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
  { icon: IconComponent; tone: Tone; text: string }
> = {
  income: { icon: IncomeIcon, tone: "success", text: "text-success" },
  expense: { icon: ExpenseIcon, tone: "neutral", text: "text-foreground" },
  invoice: { icon: CardsIcon, tone: "neutral", text: "text-data" },
  closing: {
    icon: CalendarCheck,
    tone: "neutral",
    text: "text-muted-foreground",
  },
  goal: { icon: GoalIcon, tone: "neutral", text: "text-info" },
  debit: { icon: AccountsIcon, tone: "neutral", text: "text-muted-foreground" },
};
export function agendaCategory(
  item: Pick<AgendaItem, "type" | "kind">,
): AgendaCategory {
  if (item.type === "invoice-due") return "invoice";
  if (item.type === "invoice-closing") return "closing";
  if (item.type === "goal-deadline") return "goal";
  return item.kind === "income" ? "income" : "expense";
}
