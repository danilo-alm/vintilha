import { categoriesInOrder } from "../domain/categories";
import type { Label } from "../domain/ledger";
import {
  categoryIconsInUse,
  defaultLabelIcon,
  suggestedLabelIcon,
  type LabelIconKey,
  type LabelType,
} from "../domain/label-icon";

/** Labels of one type in tree order, found by their own name or by the name of what holds them. */
export function searchLabels(
  labels: readonly Label[],
  type: LabelType,
  query: string,
  locale: string,
) {
  const normalize = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale);
  const byId = new Map(labels.map((label) => [label.id, label]));
  return categoriesInOrder(
    labels.filter((label) => label.type === type),
  ).filter((label) =>
    normalize(
      `${label.name} ${byId.get(label.parentId ?? "")?.name ?? ""}`,
    ).includes(normalize(query.trim())),
  );
}

/** Categories that can hold `id`: neither itself nor what is inside it. */
export function parentChoices(labels: readonly Label[], id?: string) {
  const byId = new Map(labels.map((item) => [item.id, item]));
  return categoriesInOrder(
    labels.filter((item) => {
      if (item.type !== "category") return false;
      const seen = new Set<string>();
      let current: Label | undefined = item;
      while (current) {
        if (current.id === id || seen.has(current.id)) return false;
        seen.add(current.id);
        current = byId.get(current.parentId ?? "");
      }
      return true;
    }),
  );
}

/** Until the person picks one, a new category follows its name. */
export const editorIcon = (
  labels: readonly Label[],
  type: LabelType,
  name: string,
  chosen: LabelIconKey | null,
) =>
  chosen ??
  (type === "category"
    ? suggestedLabelIcon(name, categoryIconsInUse(labels))
    : null) ??
  defaultLabelIcon(type);

/** Another category that already shows this icon; the default one is not worth a warning. */
export const labelWithIcon = (
  labels: readonly Label[],
  type: LabelType,
  icon: LabelIconKey,
  except?: string,
) =>
  type === "category" && icon !== defaultLabelIcon(type)
    ? labels.find(
        (item) =>
          item.type === "category" && item.id !== except && item.icon === icon,
      )
    : undefined;

export const labelDetailsOf = (
  type: LabelType,
  answers: { name: string; icon: LabelIconKey; parentId: string },
) => ({
  name: answers.name.trim(),
  type,
  icon: answers.icon,
  parentId: type === "category" ? answers.parentId || null : null,
});
