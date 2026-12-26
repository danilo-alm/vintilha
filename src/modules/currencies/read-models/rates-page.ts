import { daysBetween } from "@/modules/planning/domain/calendar";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  currencies,
  presentationCurrency,
  rateOn,
  toPresentation,
  type CurrencyCode,
  type FxRate,
} from "../domain/fx";
import { ratesInOrder } from "./rates";

interface Holder {
  id: string;
  nickname: string;
  institutionId: string | null;
  archived: boolean;
  currency: CurrencyCode;
}
interface Held {
  accountId: string;
  balance: string | null;
  presentation: string | null;
}

/** How many of the latest rates the trail draws and the list opens with. */
export const shownRates = 6;

/** The rates of each currency someone holds or follows, and the accounts each one converts. */
export function ratesPage<A extends Holder>(
  accounts: readonly A[],
  summaries: readonly Held[],
  rates: readonly FxRate[],
  today: string,
) {
  const held = new Map(summaries.map((item) => [item.accountId, item]));
  const foreign = accounts.filter(
    (account) => !account.archived && account.currency !== presentationCurrency,
  );
  // Accounts first: a currency someone holds matters more than one merely followed.
  const owned = (code: CurrencyCode) =>
    foreign.some((account) => account.currency === code);
  return currencies
    .filter(
      (code) =>
        code !== presentationCurrency &&
        (owned(code) || rates.some((rate) => rate.currency === code)),
    )
    .sort((a, b) => Number(owned(b)) - Number(owned(a)))
    .map((code) => {
      const own = ratesInOrder(rates.filter((rate) => rate.currency === code));
      const drawn = own.slice(0, shownRates).reverse();
      const first = drawn[0]?.date;
      const length = first
        ? Math.max(1, daysBetween(first, drawn.at(-1)!.date))
        : 1;
      const highest = drawn.reduce<FxRate | null>(
        (top, rate) =>
          !top || new Money(rate.rate).greaterThan(top.rate) ? rate : top,
        null,
      );
      return {
        code,
        /** The one that converts what is held today; a rate of a later date waits for its day. */
        current: rateOn(own, code, today) ?? null,
        rates: own,
        trail: drawn.map((rate) => ({
          id: rate.id,
          date: rate.date,
          value: rate.rate,
          at: daysBetween(first!, rate.date) / length,
          highest: rate === highest,
        })),
        holders: foreign
          .filter((account) => account.currency === code)
          .map((account) => ({
            account,
            balance: held.get(account.id)?.balance ?? null,
            presentation: held.get(account.id)?.presentation ?? null,
          })),
      };
    });
}

/** What a rate being typed does to each account of its currency, today. */
export function rateEffect<A extends Holder>(
  accounts: readonly A[],
  summaries: readonly Held[],
  rates: readonly FxRate[],
  typed: { currency: CurrencyCode; date: string; rate: string },
  today: string,
) {
  // The same currency on the same day is replaced, as when it is saved.
  const after = [
    ...rates.filter(
      (rate) => rate.currency !== typed.currency || rate.date !== typed.date,
    ),
    { ...typed, id: "typed", version: 0, source: "" },
  ];
  return accounts
    .filter(
      (account) => !account.archived && account.currency === typed.currency,
    )
    .flatMap((account) => {
      const { balance } =
        summaries.find((item) => item.accountId === account.id) ?? {};
      if (balance == null) return [];
      const from = toPresentation(balance, account.currency, today, rates);
      const to = toPresentation(balance, account.currency, today, after);
      return to.value === null || to.value === from.value
        ? []
        : [{ account, from: from.value, to: to.value }];
    });
}
