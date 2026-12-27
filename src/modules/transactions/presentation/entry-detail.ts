import { daysInMonth } from "@/modules/cards/domain/card";
import type { entryDetailPage } from "../read-models/entry-detail";
import { hasPayee } from "../read-models/payees";
import { payeeHref } from "./payee-href";

type Page = ReturnType<typeof entryDetailPage>;
type DetailEntry = Page["entry"];

/** How the detail of a movement tells what it was. */
export function entryFacts(
  entry: Pick<
    DetailEntry,
    | "kind"
    | "amount"
    | "cardPayment"
    | "direction"
    | "status"
    | "date"
    | "ruleId"
    | "payee"
  > & { origin: Pick<DetailEntry["origin"], "original"> },
  /** Day of the opening balance of its account. */
  opening?: string,
) {
  const transfer = entry.kind === "transfer" && !entry.cardPayment;
  const outward =
    entry.kind === "expense" ||
    !!entry.cardPayment ||
    entry.direction === "out";
  const { original } = entry.origin;
  return {
    transfer,
    outward,
    /** With the sign of what left the account; between own accounts there is none. */
    value:
      outward && !transfer && !entry.amount.startsWith("-")
        ? `-${entry.amount}`
        : entry.amount,
    state:
      entry.status === "pending"
        ? ("statePending" as const)
        : opening && entry.date < opening
          ? ("stateBefore" as const)
          : ("stateDone" as const),
    weekend: [0, 6].includes(new Date(`${entry.date}T12:00:00Z`).getUTCDay()),
    /** A rule writes the readable name in the payee; the one from the source stays on the record. */
    renamedFrom:
      entry.ruleId && entry.payee && entry.payee !== original.payee
        ? original.payee || original.description
        : null,
  };
}

/** Where the rest of the related movements is. */
export function relatedHref(
  entry: Pick<
    DetailEntry,
    "accountId" | "categoryId" | "payee" | "kind" | "cardPayment"
  >,
  related: Pick<NonNullable<Page["related"]>, "by" | "name" | "month">,
) {
  if (related.by === "payee" && entry.payee && hasPayee(entry))
    return payeeHref(entry.payee);
  const query = new URLSearchParams();
  if (related.by === "payee") query.set("q", related.name.slice(0, 160));
  else if (related.by === "account") query.set("accountId", entry.accountId);
  else if (entry.categoryId && related.month) {
    query.set("categoryId", entry.categoryId);
    query.set("from", `${related.month}-01`);
    query.set("to", `${related.month}-${daysInMonth(related.month)}`);
  }
  return `/app/transactions?${query}`;
}
