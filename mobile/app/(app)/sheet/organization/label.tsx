import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useOrganization } from "@/lib/entity-selectors";
import {
  defaultLabelIcon,
  type LabelIconKey,
  type LabelType,
} from "@/modules/transactions/domain/label-icon";
import type { Label } from "@/modules/transactions/domain/ledger";
import {
  editorIcon,
  labelDetailsOf,
  labelWithIcon,
  parentChoices,
} from "@/modules/transactions/read-models/label-editor";
import { FieldGroup, FieldRow, SelectField, TextField } from "~/forms/fields";
import { confirmRemoval, PendingSheet, useRecordWrite } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { offerIcons } from "~/organization/icon-choice";
import { Chevron, IconTile, LabelIcon, labelIconOf } from "~/ui/icon";
import { Button } from "~/ui/layout";
import { Text } from "~/ui/text";

/** A category or tag, new (`type`) or recorded (`id`). */
export default function LabelSheet() {
  const params = useLocalSearchParams<{ id?: string; type?: string }>();
  const t = useTranslations("LedgerFlow");
  const { data } = useOrganization();
  const label = data?.labels.find((item) => item.id === params.id);
  const type: LabelType =
    label?.type ?? (params.type === "tag" ? "tag" : "category");
  const title = t(
    params.id
      ? type === "tag"
        ? "editTag"
        : "editCategory"
      : type === "tag"
        ? "newTag"
        : "newCategory",
  );
  if (!data || (params.id && !label)) return <PendingSheet title={title} />;
  return (
    <LabelForm
      title={title}
      type={type}
      labels={data.labels}
      label={label}
      used={label ? (data.usage[label.id] ?? 0) : 0}
    />
  );
}

function LabelForm({
  title,
  type,
  labels,
  label,
  used,
}: {
  title: string;
  type: LabelType;
  labels: readonly Label[];
  label?: Label;
  used: number;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const write = useRecordWrite("/api/ledger/labels");
  const [record] = useState(label);
  const [name, setName] = useState(record?.name ?? "");
  const [chosen, setChosen] = useState<LabelIconKey | null>(
    record ? (record.icon ?? defaultLabelIcon(type)) : null,
  );
  const [parentId, setParentId] = useState(record?.parentId ?? "");
  const icon = editorIcon(labels, type, name, chosen);
  const same = labelWithIcon(labels, type, icon, record?.id);
  const remove = () => {
    if (!record) return;
    // What is in use asks what goes in its place.
    if (used > 0)
      return router.push(`/sheet/organization/remove?id=${record.id}` as never);
    confirmRemoval({
      title: x(type === "tag" ? "labelDeleteTag" : "labelDeleteCategory", {
        name: record.name,
      }),
      note: x("labelDeleteUnused"),
      confirm: x("labelDeleteConfirm"),
      cancel: x("cancel"),
      onConfirm: () =>
        void write.remove(record.id, {
          version: record.version,
          replacementId: null,
        }),
    });
  };
  return (
    <Sheet
      title={title}
      saving={write.pending}
      canSave={!!name.trim()}
      error={write.error}
      onSave={() =>
        void write.save(labelDetailsOf(type, { name, icon, parentId }), record)
      }
    >
      <FieldGroup
        note={
          same
            ? t("iconInUse", { name: same.name })
            : type === "tag"
              ? t("tagEditorNote")
              : undefined
        }
      >
        <TextField
          label={t("name")}
          autoFocus={!record}
          maxLength={80}
          returnKeyType="done"
          placeholder={t(
            type === "tag" ? "tagNamePlaceholder" : "categoryNamePlaceholder",
          )}
          value={name}
          onChangeText={setName}
        />
        <FieldRow
          label={t("icon")}
          onPress={() => {
            offerIcons({
              value: icon,
              onChange: (next) => {
                setChosen(next);
                setName((current) =>
                  current.trim() ? current : t(`icon_${next}`),
                );
              },
            });
            router.push("/sheet/organization/icon" as never);
          }}
        >
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: spacing[2],
            }}
          >
            <Text
              size="field"
              tone="muted-foreground"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {t(`icon_${icon}`)}
            </Text>
            <IconTile icon={labelIconOf(icon)} size={34} tone="primary" />
            <Chevron />
          </View>
        </FieldRow>
      </FieldGroup>
      {type === "category" && (
        <FieldGroup note={t("parentCategoryHint")}>
          <SelectField
            label={t("parent")}
            value={parentId || null}
            onChange={setParentId}
            options={[
              { value: "", label: t("noParentCategory") },
              ...parentChoices(labels, record?.id).map((item) => ({
                value: item.id,
                label: item.path,
                mark: (
                  <LabelIcon icon={item.icon ?? defaultLabelIcon(item.type)} />
                ),
              })),
            ]}
          />
        </FieldGroup>
      )}
      {record && (
        <>
          <Text
            size="small"
            tone="muted-foreground"
            style={{ paddingHorizontal: spacing[4] }}
          >
            {t("labelReferencesKept")}
          </Text>
          <Button
            title={x("labelDelete")}
            variant="danger"
            disabled={write.pending}
            onPress={remove}
          />
        </>
      )}
    </Sheet>
  );
}
