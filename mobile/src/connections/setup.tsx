import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { AccountsIcon, CardsIcon, InvestmentsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { bankName } from "@/modules/open-finance/connection-texts";
import type { FinanceRequest } from "@/modules/open-finance/finance-request";
import { banksToAdd } from "@/modules/open-finance/read-models/connect-flow";
import type { ConnectionsView } from "@/modules/open-finance/read-models/connections";
import { openWeb } from "~/session/web";
import { IconTile, InstitutionMark, Sign } from "~/ui/icon";
import { BlockTitle, Button, Card, Row } from "~/ui/layout";
import { Strong, Text } from "~/ui/text";
import { KeysForm } from "./keys-form";
import { bankSheet, openPluggy, PluggyButton, Stage } from "./parts";

const arrivals = [
  ["accounts", AccountsIcon],
  ["cards", CardsIcon],
  ["investments", InvestmentsIcon],
] as const;

/** Until the first bank is here: the three things to do, in order, and what they bring. */
export function Setup({
  view,
  request,
  onKeysSaved,
}: {
  view: ConnectionsView;
  request: FinanceRequest;
  onKeysSaved: () => Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const router = useRouter();
  const { keys } = view;
  const link = (press: () => void) =>
    function Link(chunks: React.ReactNode) {
      return (
        <Strong
          key="link"
          tone="primary"
          accessibilityRole="link"
          onPress={press}
        >
          {chunks}
        </Strong>
      );
    };
  const change = () => router.push("/sheet/connections/keys" as never);
  return (
    <>
      <Card>
        <Stage
          state={keys ? "done" : "today"}
          title={t("setupBanks")}
          note={
            keys
              ? t.rich("setupMissing", { link: link(openPluggy) })
              : t("setupBanksNote")
          }
        >
          {!keys && <PluggyButton />}
        </Stage>
        <Stage
          state={keys ? "done" : "plan"}
          title={t(keys ? "keysKept" : "pasteKeys")}
          note={
            keys ? (
              <>
                {t("clientIdEndsIn", { end: keys.hint })}{" "}
                {link(change)(t("change"))}
              </>
            ) : (
              t("pasteKeysNote")
            )
          }
        >
          {!keys && (
            <KeysForm request={request} framed={false} onSaved={onKeysSaved} />
          )}
        </Stage>
        <Stage
          state={keys ? "today" : "plan"}
          title={t("setupAdd")}
          note={t(keys ? "setupChoose" : "setupAddNote")}
          quiet={!keys}
          last
        />
        {keys && (
          <View style={{ marginTop: spacing[2] }}>
            {banksToAdd(view, "").map(({ id, name }) => (
              <Row
                key={id}
                inset={false}
                lead={<InstitutionMark institutionId={id} />}
                title={bankName({ catalogId: id, name })}
                onPress={() => router.push(bankSheet({ bank: id }))}
              />
            ))}
            <Button
              title={t("otherBank")}
              variant="soft"
              style={{ marginTop: spacing[3] }}
              onPress={() => router.push(bankSheet({}))}
            />
          </View>
        )}
      </Card>
      <Card>
        <BlockTitle title={t("arrives")} />
        {arrivals.map(([kind, icon], index) => (
          <Row
            key={kind}
            inset={false}
            lead={<IconTile icon={icon} />}
            title={t(`arrives_${kind}`)}
            note={t(`arrivesNote_${kind}`)}
            last={index === arrivals.length - 1}
          />
        ))}
        <View
          style={{
            flexDirection: "row",
            gap: spacing[3],
            paddingVertical: spacing[2],
          }}
        >
          <Sign name={{ ios: "lock", android: "lock" }} size={18} />
          <Text style={{ flex: 1 }}>{t("onlyReads")}</Text>
        </View>
        <Text tone="muted-foreground" style={{ marginTop: spacing[2] }}>
          {t.rich("withoutPluggy", {
            link: link(() => openWeb("/app/imports/new")),
          })}
        </Text>
      </Card>
    </>
  );
}
