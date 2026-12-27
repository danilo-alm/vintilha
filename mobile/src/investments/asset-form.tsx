import { useEffect, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import type { TickerSuggestion } from "@/modules/investments/components/ticker-combobox";
import {
  assetClasses,
  assetDetailsOfKind,
  type Asset,
} from "@/modules/investments/domain/portfolio";
import {
  assetAnswers,
  assetDetailsOf,
  assetProblems,
} from "@/modules/investments/read-models/asset-record-answers";
import {
  FieldGroup,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import { useAnswers, useRecordWrite } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { api } from "~/session/api";
import { Badge, Card, Notice, Row } from "~/ui/layout";
import { Text } from "~/ui/text";

type Search =
  | { status: "idle" | "loading" | "unavailable" }
  | { status: "found"; tickers: TickerSuggestion[] };

/** The exchange listing, asked when the typing pauses. `query` null asks nothing. */
function useTickerSearch(query: string | null) {
  const text = query?.trim() ?? "";
  const [answer, setAnswer] = useState<{ text: string; search: Search }>();
  useEffect(() => {
    if (text.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      let search: Search = { status: "unavailable" };
      try {
        const response = await api(
          `/api/investments/tickers?q=${encodeURIComponent(text)}`,
          { signal: controller.signal },
        );
        const body = response.ok ? await response.json() : null;
        if (body?.status === "found" && Array.isArray(body.tickers))
          search = { status: "found", tickers: body.tickers };
      } catch {
        // Unavailable: the person writes the code, the name and the type.
      }
      if (!controller.signal.aborted) setAnswer({ text, search });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);
  if (text.length < 2) return { status: "idle" } as Search;
  return answer?.text === text
    ? answer.search
    : ({ status: "loading" } as Search);
}

/** A new asset, whose code brings the name and the type from the exchange, or one that changes. */
export function AssetForm({ asset }: { asset?: Asset }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const router = useRouter();
  const [record] = useState(asset);
  const { values, set, bad, ready } = useAnswers(
    () => assetAnswers(record),
    assetProblems,
  );
  const write = useRecordWrite("/api/investments/assets");
  const [query, setQuery] = useState<string | null>(null);
  const search = useTickerSearch(record ? null : query);
  const crypto = values.kind === "crypto";
  const save = async () => {
    if (!ready()) return;
    const saved = await write.save(
      assetDetailsOf(values),
      record,
      record && "edit",
    );
    // The next step of a new asset is on its own page: how much of it there is.
    if (saved?.asset?.id && !record)
      router.push(`/investments/assets/${saved.asset.id}` as never);
  };
  return (
    <Sheet
      title={t(record ? "editAsset" : "newAsset")}
      onSave={() => void save()}
      saving={write.pending}
      error={write.error}
    >
      <View style={{ gap: spacing[3] }}>
        <FieldGroup note={record ? undefined : t("tickerHint")}>
          <TextField
            label={t("ticker")}
            placeholder={record ? undefined : t("tickerPlaceholder")}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus={!record}
            maxLength={40}
            value={values.ticker}
            onChangeText={(ticker) => {
              set({ ticker });
              setQuery(ticker);
            }}
            error={bad("ticker", t("tickerInvalid"))}
          />
        </FieldGroup>
        {search.status === "loading" && (
          <Text
            size="small"
            tone="muted-foreground"
            style={{ paddingHorizontal: spacing[4] }}
          >
            {t("tickerSearching")}
          </Text>
        )}
        {search.status === "unavailable" && (
          <Notice tone="neutral">{t("tickerSearchUnavailable")}</Notice>
        )}
        {search.status === "found" &&
          (search.tickers.length ? (
            <Card flush>
              {search.tickers.slice(0, 6).map((ticker, index, shown) => (
                <Row
                  key={ticker.symbol}
                  title={ticker.symbol}
                  note={ticker.name ?? undefined}
                  chevron={!!ticker.assetId}
                  value={
                    <Badge tone={ticker.assetId ? "warning" : "neutral"}>
                      {ticker.assetId
                        ? t("tickerRegistered")
                        : t(
                            `class_${assetDetailsOfKind(ticker.kind).assetClass}`,
                          )}
                    </Badge>
                  }
                  last={index === shown.length - 1}
                  onPress={() => {
                    if (ticker.assetId) {
                      router.back();
                      return router.push(
                        `/investments/assets/${ticker.assetId}` as never,
                      );
                    }
                    const { assetClass, listed } = assetDetailsOfKind(
                      ticker.kind,
                    );
                    const name = ticker.name?.slice(0, 80).trim();
                    set({
                      ticker: ticker.symbol,
                      listing: ticker.symbol,
                      kind: assetClass,
                      listed,
                      ...(name && { name }),
                    });
                    setQuery(null);
                  }}
                />
              ))}
            </Card>
          ) : (
            <Text
              size="small"
              tone="muted-foreground"
              style={{ paddingHorizontal: spacing[4] }}
            >
              {t("tickerNoMatch")}
            </Text>
          ))}
      </View>
      <FieldGroup note={crypto ? extras("cryptoNote") : t("assetKindHelp")}>
        <TextField
          label={t("assetName")}
          maxLength={80}
          value={values.name}
          onChangeText={(name) => set({ name })}
          error={bad("name", extras("itemNameError"))}
        />
        <SelectField
          label={t("assetKind")}
          value={values.kind}
          options={assetClasses.map((kind) => ({
            value: kind,
            label: t(`class_${kind}`),
          }))}
          onChange={(kind) => set({ kind })}
          error={bad("kind", t("invalidField"))}
        />
        {!crypto && (
          <SwitchField
            label={t("listed")}
            value={values.listed}
            onChange={(listed) => set({ listed })}
          />
        )}
      </FieldGroup>
    </Sheet>
  );
}
