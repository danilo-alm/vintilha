import { Money, type Label } from "@/modules/transactions/domain/ledger";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import {
  categoriesInOrder,
  parentsOf,
  subtree,
} from "@/modules/transactions/domain/categories";
import {
  chargeKinds,
  type Charge,
  type InstallmentGroupCandidate,
  type Invoice,
} from "../domain/card";
import { chargesInCategory } from "./cards";

/** What the page of a card offers, the same on the web and in the app. */

/** The statements worth a column: those with something in them, and the one of today. */
export const statementsWithContent = <
  I extends Pick<Invoice, "cycle"> & {
    items: readonly unknown[];
    payments: readonly unknown[];
  },
>(
  invoices: readonly I[],
  current: string | null,
) =>
  invoices.filter(
    (item) =>
      item.items.length > 0 ||
      item.payments.length > 0 ||
      item.cycle === current,
  );

/** What a statement asks for today, and what can be done with it. */
export function invoiceMoment(
  invoice: Pick<Invoice, "status" | "due" | "outstanding">,
  { today, archived }: { today: string; archived: boolean },
) {
  const owed = new Money(invoice.outstanding).gt(0);
  return {
    owed,
    late: owed && invoice.due < today,
    dueToday: invoice.due === today && owed && invoice.status !== "open",
    canPay: invoice.status !== "future" && owed,
    canFinance:
      !archived &&
      owed &&
      ["closed", "overdue", "partial"].includes(invoice.status),
  };
}

/** The open statement between paid ones and future ones: the short legend is true for each column. */
export const usualColumns = (
  invoice: Pick<Invoice, "cycle" | "status">,
  columns: readonly Pick<Invoice, "cycle" | "status">[],
) =>
  invoice.status === "open" &&
  columns.every(
    ({ cycle, status }) =>
      cycle === invoice.cycle ||
      status === (cycle < invoice.cycle ? "paid" : "future"),
  );

type CategoryLabel = Pick<Label, "id" | "name" | "parentId">;
/** What the purchases on the screen can be filtered by, the one in force always among them. */
export function categoryChoices(
  {
    charges,
    categories,
    inStatement,
  }: {
    charges: readonly Pick<Charge, "categoryId" | "kind" | "date">[];
    categories: readonly CategoryLabel[];
    /** The categories of the statement; null looks at the whole card. */
    inStatement: readonly (string | null)[] | null;
  },
  chosen: string,
  uncategorized: string,
) {
  const parents = parentsOf(categories);
  return [
    { id: uncategorizedCategory, name: uncategorized },
    ...categoriesInOrder(categories).map(({ id, path }) => ({
      id,
      name: path,
    })),
  ].filter(
    ({ id }) =>
      id === chosen ||
      (!inStatement
        ? chargesInCategory(charges, id, categories).length > 0
        : id === uncategorizedCategory
          ? inStatement.includes(null)
          : [...subtree(id, parents)].some((item) =>
              inStatement.includes(item),
            )),
  );
}

/** Isolated installments that may be one purchase, and the ones already associated. */
export function installmentGroupsOf<
  C extends Pick<
    Charge,
    "id" | "planGroupId" | "planLink" | "installmentNumber" | "installments"
  >,
>(charges: readonly C[], candidates: readonly InstallmentGroupCandidate[]) {
  const group = (
    key: string,
    members: readonly C[],
    target: { groupId?: string; chargeIds?: string[] },
  ) => {
    const ordered = [...members].sort(
      (a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0),
    );
    const of = ordered[0]?.installments ?? 0;
    return {
      key,
      ...target,
      members: ordered,
      of,
      missing: of - ordered.length,
      link: !target.groupId
        ? ("Inferred" as const)
        : members.some((item) => item.planLink === "inferred")
          ? ("Automatic" as const)
          : ("Linked" as const),
    };
  };
  return {
    offered: candidates
      .filter(({ refused }) => !refused)
      .map(({ chargeIds }) =>
        group(
          chargeIds.join(),
          chargeIds.flatMap(
            (id) => charges.find((item) => item.id === id) ?? [],
          ),
          { chargeIds },
        ),
      ),
    known: [
      ...new Set(
        charges.flatMap((item) => (item.planGroupId ? [item.planGroupId] : [])),
      ),
    ].map((groupId) =>
      group(
        groupId,
        charges.filter((item) => item.planGroupId === groupId),
        { groupId },
      ),
    ),
  };
}

/** The kind stays on its side of the refund boundary, and a refunded purchase stays a purchase. */
export const correctableKinds = (
  charge: Pick<Charge, "kind">,
  refunded: string | null | undefined,
) =>
  refunded && new Money(refunded).gt(0)
    ? [charge.kind]
    : chargeKinds.filter(
        (kind) => (kind === "refund") === (charge.kind === "refund"),
      );
