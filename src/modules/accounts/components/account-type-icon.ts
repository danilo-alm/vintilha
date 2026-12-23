import {
  BankIcon,
  CashIcon,
  DebtIcon,
  InvestmentsIcon,
  PaymentIcon,
  SavingsIcon,
  type IconComponent,
} from "@/components/icons";
import type { AccountType } from "../domain/account";

/** Stands for an account that has no bank logo to show. */
export const accountTypeIcon: Record<AccountType, IconComponent> = {
  checking: BankIcon,
  savings: SavingsIcon,
  payment: PaymentIcon,
  cash: CashIcon,
  investment: InvestmentsIcon,
  liability: DebtIcon,
};

/** undefined keeps the neutral mark while the account is not known. */
export const accountIcon = (account?: { type: AccountType }) =>
  account && accountTypeIcon[account.type];
