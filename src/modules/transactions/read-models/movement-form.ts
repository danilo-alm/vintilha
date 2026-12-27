import { categoriesInOrder, groupsFirst } from "../domain/categories";
import { normalized, type Label } from "../domain/ledger";
import { incomeLabelIcons } from "../domain/starter-labels";
import {
  movementDetails,
  type MovementAnswers,
  type MovementContext,
  type MovementView,
} from "./movement-answers";

/** What the form of a movement does in the same way on the web and in the app. */

type FormLabel = Pick<Label, "id" | "name" | "type" | "icon" | "parentId">;

/** The categories a movement may take, and those among them for money that comes in. */
export function movementCategories(labels: readonly FormLabel[]) {
  const categories = labels.filter(({ type }) => type === "category");
  return {
    categories: categoriesInOrder(categories),
    categoryIds: groupsFirst(categories).map(({ id }) => id),
    incomeCategoryIds: groupsFirst(
      categories.filter(({ icon }) => !!icon && incomeLabelIcons.has(icon)),
    ).map(({ id }) => id),
  };
}

/** Details that wait until the person wants them. */
export const movementExtras = [
  "status",
  "split",
  "arrival",
  "record",
  "payee",
  "tags",
  "notes",
] as const;
export type MovementExtra = (typeof movementExtras)[number];

/** Which details are on the form, and which ones still wait to be opened. */
export function extrasOf(
  answers: MovementAnswers,
  view: MovementView,
  opened: readonly MovementExtra[],
  /** Correcting a movement already recorded. */
  recorded = false,
) {
  const shows: Record<MovementExtra, boolean> = {
    status: !view.card && (recorded || answers.status === "pending"),
    split: view.categorized && !view.card && !!answers.parts,
    arrival: view.transfer && answers.destinationDate !== null,
    record: view.installmentNumber !== null,
    payee:
      !view.refund &&
      (opened.includes("payee") ||
        (!!view.payee &&
          normalized(view.payee) !== normalized(view.description))),
    tags: !view.card && (opened.includes("tags") || answers.tagIds.length > 0),
    notes: !view.card && (opened.includes("notes") || !!answers.notes),
  };
  const applies: Record<MovementExtra, boolean> = {
    status: !view.card,
    split: view.categorized && !view.card,
    arrival: view.transfer,
    record: view.planned && view.installments > 1,
    payee: !view.refund,
    tags: !view.card,
    notes: !view.card,
  };
  return {
    shows,
    waiting: movementExtras.filter((extra) => applies[extra] && !shows[extra]),
  };
}

/** The answers with a detail just opened, starting from what is already said. */
export function withExtra(
  answers: MovementAnswers,
  view: MovementView,
  extra: MovementExtra,
  /** Two new keys for the parts of a split. */
  newKey: () => string,
): MovementAnswers {
  const part = (categoryId: string) => ({
    key: newKey(),
    categoryId,
    amount: "",
    note: "",
  });
  switch (extra) {
    case "status":
      return { ...answers, status: "pending" };
    case "record":
      return { ...answers, installmentNumber: 1 };
    case "arrival":
      return { ...answers, destinationDate: answers.date };
    case "split":
      return { ...answers, parts: [part(view.categoryId), part("")] };
    default:
      return answers;
  }
}

/** Another kind keeps what was typed; a category nobody chose is followed again. */
export const withKind = (
  answers: MovementAnswers,
  kind: MovementAnswers["kind"],
): MovementAnswers => ({
  ...answers,
  kind,
  categoryId: answers.categoryId || null,
  parts: kind === "expense" || kind === "income" ? answers.parts : null,
});

/** Another number of installments; one recorded alone stays within them. */
export const withInstallments = (
  answers: MovementAnswers,
  view: MovementView,
  count: number,
): MovementAnswers => ({
  ...answers,
  installments: count,
  installmentNumber:
    view.installmentNumber !== null && count > 1
      ? Math.min(view.installmentNumber, count)
      : null,
});

/** Ends dated before their account's opening balance: in the history, never in the balance (D-28). */
export function endsBeforeOpening(
  answers: MovementAnswers,
  view: MovementView,
  accounts: MovementContext["accounts"],
  openings: ReadonlyMap<string, string>,
) {
  if (view.card) return [];
  const ends = [
    [view.placeId, answers.date] as const,
    ...(view.destination
      ? [[view.destination.id, view.destinationDate] as const]
      : []),
  ];
  return ends.flatMap(([account, date]) => {
    const opening = openings.get(account);
    const nickname = accounts.find(({ id }) => id === account)?.nickname;
    return date && opening && nickname && date < opening
      ? [{ account, nickname, opening }]
      : [];
  });
}

/** The write that records the answers, or corrects `record` with the version that was read. */
export function movementWrite(
  answers: MovementAnswers,
  context: MovementContext,
  requestId: string,
  record?: { id: string; version: number },
) {
  const { details, ...target } = movementDetails(answers, context);
  const url =
    target.target === "charge"
      ? `/api/cards/${target.cardId}/charges`
      : "/api/ledger/entries";
  return record
    ? {
        url: `${url}/${record.id}`,
        method: "PATCH",
        body: { version: record.version, details },
      }
    : { url, method: "POST", body: { requestId, details } };
}
