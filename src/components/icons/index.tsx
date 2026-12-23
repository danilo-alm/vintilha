import type { ComponentType } from "react";
import {
  iconGrid,
  iconLine,
  iconShapes,
  type IconName,
  type IconShape,
} from "./shapes";

interface IconProps {
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

/** What a component needs from an icon, whether it is ours or a lucide utility glyph. */
export type IconComponent = ComponentType<IconProps>;

function icon(name: IconName): IconComponent {
  const shapes: readonly IconShape[] = iconShapes[name];
  function Icon({ className, "aria-hidden": hidden = true }: IconProps) {
    return (
      <svg
        viewBox={`0 0 ${iconGrid} ${iconGrid}`}
        width={iconGrid}
        height={iconGrid}
        fill="none"
        stroke="currentColor"
        strokeWidth={iconLine}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden={hidden}
        focusable="false"
        data-icon={name}
      >
        {shapes.map((shape, index) => {
          const paint = shape.solid
            ? { fill: "currentColor", stroke: "none" }
            : {};
          return "circle" in shape ? (
            <circle
              key={index}
              cx={shape.circle[0]}
              cy={shape.circle[1]}
              r={shape.circle[2]}
              {...paint}
            />
          ) : (
            <path key={index} d={shape.path} {...paint} />
          );
        })}
      </svg>
    );
  }
  Icon.displayName = `${name}Icon`;
  return Icon;
}

export const OverviewIcon = icon("overview");
export const AccountsIcon = icon("accounts");
export const TransactionsIcon = icon("transactions");
export const CardsIcon = icon("cards");
export const ReviewIcon = icon("review");
export const ReconciliationIcon = icon("reconciliation");
export const PlanningIcon = icon("planning");
export const InvestmentsIcon = icon("investments");
export const SharingIcon = icon("sharing");
export const ReportsIcon = icon("reports");
export const AssistantIcon = icon("assistant");
export const OrganizationIcon = icon("organization");
export const ImportsIcon = icon("imports");
export const ConnectionsIcon = icon("connections");
export const BalanceIcon = icon("balance");
export const IncomeIcon = icon("income");
export const ExpenseIcon = icon("expense");
export const ResultIcon = icon("result");
export const BudgetIcon = icon("budget");
export const GoalIcon = icon("goal");
export const NetWorthIcon = icon("netWorth");
export const InvoiceIcon = icon("invoice");
export const AgendaIcon = icon("agenda");
export const CategoriesIcon = icon("categories");
export const MerchantsIcon = icon("merchants");
export const NotificationsIcon = icon("notifications");
export const BankIcon = icon("bank");
export const SavingsIcon = icon("savings");
export const PaymentIcon = icon("payment");
export const CashIcon = icon("cash");
export const DebtIcon = icon("debt");
export const GroceriesIcon = icon("groceries");
export const FoodIcon = icon("food");
export const HousingIcon = icon("housing");
export const TransportIcon = icon("transport");
export const ShoppingIcon = icon("shopping");
export const HealthIcon = icon("health");
export const EducationIcon = icon("education");
export const UtilitiesIcon = icon("utilities");
export const LeisureIcon = icon("leisure");
export const TravelIcon = icon("travel");
export const WorkIcon = icon("work");
export const ExtrasIcon = icon("extras");
export const FamilyIcon = icon("family");
export const PetsIcon = icon("pets");
export const SubscriptionsIcon = icon("subscriptions");
export const GiftsIcon = icon("gifts");
export const ClothingIcon = icon("clothing");
export const TaxesIcon = icon("taxes");
export const UncategorizedIcon = icon("uncategorized");
