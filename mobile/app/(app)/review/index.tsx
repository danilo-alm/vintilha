import { View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useReviewPage } from "@/lib/entity-selectors";
import {
  DuplicateCard,
  RecurrenceCard,
  ReviewRow,
  TransferCard,
} from "~/review/items";
import { barIcons } from "~/ui/bar-icons";
import { HeaderActions } from "~/ui/header-actions";
import { TextButton } from "~/investments/parts";
import {
  BlockTitle,
  Card,
  EmptyState,
  gap,
  LoadError,
  Loading,
  Screen,
} from "~/ui/layout";
import { Text } from "~/ui/text";

/** Everything that waits for a decision, by kind. Nothing changes without one. */
export default function Review() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const t = useTranslations("Review");
  const router = useRouter();
  const query = useReviewPage(type ?? null);
  const title = <Stack.Screen options={{ title: t("title") }} />;
  if (query.error)
    return (
      <>
        {title}
        <LoadError retry={query.retry} />
      </>
    );
  if (!query.data)
    return (
      <>
        {title}
        <Loading blocks={[240, 240, 180]} />
      </>
    );
  const page = query.data;
  const show = (kind?: string) => router.setParams({ type: kind });
  return (
    <>
      {title}
      <HeaderActions>
        {page.total > 0 && (
          <Stack.Toolbar.Menu
            icon={barIcons.filter}
            iconRenderingMode="template"
            title={t("filterLabel")}
          >
            <Stack.Toolbar.MenuAction
              isOn={!page.type}
              onPress={() => show(undefined)}
            >
              {t("filterAll", { count: page.total })}
            </Stack.Toolbar.MenuAction>
            {page.filters.map(({ kind, count }) => (
              <Stack.Toolbar.MenuAction
                key={kind}
                isOn={kind === page.type}
                onPress={() => show(kind)}
              >
                {t(`filter_${kind}`, { count })}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        )}
      </HeaderActions>
      <Screen>
        {page.total === 0 ? (
          <EmptyState title={t("emptyTitle")} note={t("emptyNote")} />
        ) : page.groups.length === 0 ? (
          <EmptyState
            title={t("emptyFiltered")}
            action={{ title: t("showAll"), onPress: () => show(undefined) }}
          />
        ) : (
          page.groups.map(({ kind, total, items }) => {
            const cards =
              kind === "transfer-match" ||
              kind === "possible-duplicate" ||
              kind === "recurrence-suggestion";
            const rest = total > page.size && (
              <View
                style={{
                  paddingHorizontal: spacing[4],
                  paddingBottom: cards ? 0 : 6,
                }}
              >
                {page.type ? (
                  <Text
                    size="small"
                    tone="muted-foreground"
                    style={{ paddingVertical: 8 }}
                  >
                    {t("showingSome", { shown: page.size, total })}
                  </Text>
                ) : (
                  <TextButton
                    title={t("showAllOfType", { count: total })}
                    onPress={() => show(kind)}
                  />
                )}
              </View>
            );
            const heading = (
              <BlockTitle
                title={t(`group_${kind}`, { count: total })}
                note={t(`note_${kind}`)}
              />
            );
            return cards ? (
              <View key={kind} style={{ gap }}>
                <View style={{ paddingHorizontal: spacing[4], paddingTop: 10 }}>
                  {heading}
                </View>
                {items.map((item) =>
                  kind === "transfer-match" ? (
                    <TransferCard
                      key={item.key}
                      item={item}
                      accounts={page.accounts}
                    />
                  ) : kind === "recurrence-suggestion" ? (
                    <RecurrenceCard
                      key={item.key}
                      item={item}
                      accounts={page.accounts}
                    />
                  ) : (
                    <DuplicateCard key={item.key} item={item} page={page} />
                  ),
                )}
                {rest}
              </View>
            ) : (
              <Card key={kind} flush>
                <View
                  style={{
                    paddingHorizontal: spacing[4],
                    paddingTop: 18,
                    paddingBottom: 4,
                  }}
                >
                  {heading}
                </View>
                {items.map((item, index) => (
                  <ReviewRow
                    key={item.key}
                    item={item}
                    page={page}
                    last={index === items.length - 1 && !rest}
                  />
                ))}
                {rest}
              </Card>
            );
          })
        )}
      </Screen>
    </>
  );
}
