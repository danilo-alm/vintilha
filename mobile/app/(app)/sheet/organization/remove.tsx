import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { useOrganization } from "@/lib/entity-selectors";
import { categoriesInOrder } from "@/modules/transactions/domain/categories";
import { defaultLabelIcon } from "@/modules/transactions/domain/label-icon";
import { useWrite } from "~/data/use-write";
import { FieldGroup, SelectField } from "~/forms/fields";
import { PendingSheet } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { LabelIcon } from "~/ui/icon";
import { Button, Notice } from "~/ui/layout";

/** Deletes a category or tag that is in use, saying what goes in its place. */
export default function RemoveLabel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const { data } = useOrganization();
  const { pending, error, send } = useWrite();
  const [replacementId, setReplacementId] = useState("");
  const found = data?.labels.find((item) => item.id === id);
  // Once it is gone, the sheet still shows it while it closes.
  const [kept, setKept] = useState(found);
  if (found && found !== kept) setKept(found);
  const label = found ?? kept;
  if (!data || !label) return <PendingSheet title={x("labelDelete")} />;
  const tag = label.type === "tag";
  return (
    <Sheet title={x("labelDelete")} error={error}>
      <Notice tone="warning">
        {`${x(tag ? "labelDeleteTag" : "labelDeleteCategory", { name: label.name })} ${x("labelDeleteInUse", { count: data.usage[id] ?? 0 })}`}
      </Notice>
      <FieldGroup>
        <SelectField
          label={x("labelReplacement")}
          value={replacementId || null}
          onChange={setReplacementId}
          options={[
            {
              value: "",
              label: x(
                tag ? "labelNoReplacementTag" : "labelNoReplacementCategory",
              ),
            },
            ...categoriesInOrder(
              data.labels.filter((item) => item.type === label.type),
            )
              .filter((item) => item.id !== id)
              .map((item) => ({
                value: item.id,
                label: item.path,
                mark: (
                  <LabelIcon icon={item.icon ?? defaultLabelIcon(item.type)} />
                ),
              })),
          ]}
        />
      </FieldGroup>
      <Button
        title={x("labelDeleteConfirm")}
        variant="danger"
        pending={pending}
        onPress={async () => {
          const removed = await send(`/api/ledger/labels/${id}`, "DELETE", {
            version: label.version,
            replacementId: replacementId || null,
          });
          // Past the form of the label too, which no longer exists.
          if (removed) router.dismissTo("/organization" as never);
        }}
      />
    </Sheet>
  );
}
