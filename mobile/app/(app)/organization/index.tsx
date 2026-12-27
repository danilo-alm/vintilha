import { useDeferredValue, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { radii, spacing, targets } from "@/design/tokens";
import { useOrganization } from "@/lib/entity-selectors";
import {
  defaultLabelIcon,
  type LabelType,
} from "@/modules/transactions/domain/label-icon";
import type { Label } from "@/modules/transactions/domain/ledger";
import { labelHref } from "@/modules/transactions/presentation/filters-query";
import { searchLabels } from "@/modules/transactions/read-models/label-editor";
import { Segmented } from "~/forms/fields";
import { appPath } from "~/navigation";
import { StarterCategories } from "~/organization/starter";
import { openWeb } from "~/session/web";
import { useBarSearch } from "~/ui/bar-search";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import { IconTile, labelIconOf, Sign } from "~/ui/icon";
import {
  Card,
  EmptyState,
  LoadError,
  Loading,
  usePullToRefresh,
} from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

/** Categories in the order of their tree, or tags; the line leads to what it holds. */
export default function Organization() {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const locale = useLocale();
  const router = useRouter();
  const refresh = usePullToRefresh();
  const [type, setType] = useState<LabelType>("category");
  const finder = useBarSearch(t("searchLabels"));
  const search = useDeferredValue(finder.typed.trim());
  const query = useOrganization();
  const labels = query.data?.labels ?? [];
  const create = () =>
    router.push(`/sheet/organization/label?type=${type}` as never);
  const count = (wanted: LabelType) =>
    labels.filter((label) => label.type === wanted).length;
  const chrome = (
    <>
      <Stack.Screen
        options={{
          title: x("organizationTitle"),
          headerSearchBarOptions: finder.options,
        }}
      />
      <HeaderActions
        values={false}
        onSearch={labels.length ? finder.open : undefined}
      />
    </>
  );
  if (query.error)
    return (
      <>
        {chrome}
        <LoadError retry={query.retry} />
      </>
    );
  if (!query.data)
    return (
      <>
        {chrome}
        <Loading blocks={[40, 420]} />
      </>
    );
  const { usage, rules } = query.data;
  const shown = searchLabels(labels, type, search, locale);
  const byId = new Map(labels.map((label) => [label.id, label]));
  return (
    <>
      {chrome}
      <FlatList
        data={shown}
        keyExtractor={(label) => label.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshControl={refresh}
        contentContainerStyle={{
          padding: spacing[4],
          paddingTop: spacing[3],
          paddingBottom: spacing[8],
        }}
        ListHeaderComponent={
          <View style={{ paddingBottom: spacing[3] }}>
            <Segmented
              label={t("organization")}
              value={type}
              onChange={setType}
              options={[
                {
                  value: "category",
                  label: `${t("categoriesGroup")} (${count("category")})`,
                },
                { value: "tag", label: `${t("tagsGroup")} (${count("tag")})` },
              ]}
            />
          </View>
        }
        ListEmptyComponent={
          search ? (
            <EmptyState
              title={t("noMatchingLabels")}
              note={t("noMatchingLabelsNote")}
            />
          ) : (
            <View style={{ gap: spacing[3] }}>
              <EmptyState
                title={t(type === "tag" ? "emptyTags" : "emptyCategories")}
                note={t(
                  type === "tag" ? "emptyTagsNote" : "emptyCategoriesNote",
                )}
                action={{
                  title: t(type === "tag" ? "newTag" : "newCategory"),
                  onPress: create,
                }}
              />
              {type === "category" && <StarterCategories />}
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <Line
            label={item}
            parent={byId.get(item.parentId ?? "")?.name}
            used={usage[item.id] ?? 0}
            first={index === 0}
            last={index === shown.length - 1}
          />
        )}
        ListFooterComponent={
          <View style={{ paddingTop: spacing[4] }}>
            <Card flush>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${x("rulesTab")}: ${rules.length}. ${x("rulesIntro")}`}
                onPress={() => openWeb("/app/organization?tab=rules")}
                style={styles.rules}
              >
                <View style={{ flex: 1, gap: 1 }}>
                  <Text weight="medium">{x("rulesTab")}</Text>
                  <Text size="small" tone="muted-foreground">
                    {x("rulesIntro")}
                  </Text>
                </View>
                <Text tone="muted-foreground">{String(rules.length)}</Text>
                <Sign
                  name={{ ios: "arrow.up.right", android: "open_in_new" }}
                  size={13}
                />
              </Pressable>
            </Card>
          </View>
        }
      />
      <FloatingAdd
        add={{
          label: t(type === "tag" ? "newTag" : "newCategory"),
          href: `/sheet/organization/label?type=${type}`,
        }}
      />
    </>
  );
}

function Line({
  label,
  parent,
  used,
  first,
  last,
}: {
  label: Label;
  parent?: string;
  used: number;
  first: boolean;
  last: boolean;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const colors = useColors();
  const router = useRouter();
  const note = [
    parent && t("subcategoryOf", { name: parent }),
    used > 0 && x("labelUsage", { count: used }),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.card, borderBottomColor: colors.divider },
        first && styles.first,
        last ? styles.last : { borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <Pressable
        accessible
        accessibilityRole="link"
        accessibilityLabel={`${label.name}. ${note}`}
        onPress={() => router.push(appPath(labelHref(label)))}
        style={({ pressed }) => [
          styles.name,
          // What is inside another starts further in, as in a tree.
          !!parent && { paddingLeft: spacing[8] },
          pressed && { backgroundColor: colors.subtle },
        ]}
      >
        <IconTile
          icon={labelIconOf(label.icon ?? defaultLabelIcon(label.type))}
          size={parent ? 32 : 36}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text weight="medium" numberOfLines={2}>
            {label.name}
          </Text>
          {!!note && (
            <Text size="small" tone="muted-foreground" numberOfLines={2}>
              {note}
            </Text>
          )}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t(label.type === "tag" ? "editTag" : "editCategory")}: ${label.name}`}
        onPress={() =>
          router.push(`/sheet/organization/label?id=${label.id}` as never)
        }
        style={({ pressed }) => [
          styles.edit,
          pressed && { backgroundColor: colors.subtle },
        ]}
      >
        <Sign name={{ ios: "pencil", android: "edit" }} size={17} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", overflow: "hidden" },
  first: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderCurve: "continuous",
  },
  last: {
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl,
    borderCurve: "continuous",
  },
  name: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingLeft: spacing[4],
    paddingVertical: 10,
  },
  edit: {
    width: targets.touch + 8,
    alignItems: "center",
    justifyContent: "center",
  },
  rules: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
});
