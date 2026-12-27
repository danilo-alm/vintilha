import type { SelectOption } from "@/components/ui/select";
import { categoriesInOrder } from "../domain/categories";
import type { Label } from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import { LabelIcon } from "./label-icon";

/** Categories as the options of a `Select`, each one after the group it is inside; tags have no groups. */
export const categoryOptions = (
  categories: readonly (Pick<Label, "id" | "name" | "icon" | "parentId"> &
    Partial<Pick<Label, "type">>)[],
): SelectOption[] =>
  categoriesInOrder(categories).map(
    ({ id, name, icon, type, path, groups }) => ({
      value: id,
      label: path,
      icon: <LabelIcon icon={icon ?? defaultLabelIcon(type ?? "category")} />,
      tree:
        type === "tag"
          ? undefined
          : { name, depth: groups.length, within: groups.join(" / ") },
    }),
  );
