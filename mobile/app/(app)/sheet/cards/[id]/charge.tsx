import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useRecordDay } from "@/lib/use-day-month";
import {
  linkableCredits,
  refundLinkDetails,
} from "@/modules/cards/read-models/cards";
import { CardSheet } from "~/cards/card-sheet";
import { ChargeForm } from "~/cards/charge-form";
import { WriteNotice, type CardCharge, type CardPage } from "~/cards/parts";
import { useWrite } from "~/data/use-write";
import { FieldGroup } from "~/forms/fields";
import { Row } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

/** `refundOf` opens it as the refund of that purchase. */
export default function NewCharge() {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const { id, refundOf } = useLocalSearchParams<{
    id: string;
    refundOf?: string;
  }>();
  const title = refundOf ? extras("refundTitle") : t("chargeTitle");
  return (
    <CardSheet id={id} title={title}>
      {(page) => {
        const purchase = page.charges.find((item) => item.id === refundOf);
        return (
          <ChargeForm page={page} refundFor={purchase} title={title}>
            {purchase && <Credits page={page} purchase={purchase} />}
          </ChargeForm>
        );
      }}
    </CardSheet>
  );
}

/** A credit the bank already sent only needs its purchase: recording it again would count twice. */
function Credits({ page, purchase }: { page: CardPage; purchase: CardCharge }) {
  const t = useTranslations("CardsExtras");
  const day = useRecordDay();
  const router = useRouter();
  const { pending, error, send } = useWrite();
  const credits = linkableCredits(page.charges, purchase);
  if (!credits.length)
    return (
      <Text size="small" tone="muted-foreground">
        {t("refundNote")}
      </Text>
    );
  return (
    <View style={{ gap: spacing[3] }}>
      <WriteNotice error={error} />
      <FieldGroup title={t("refundCredits")} note={t("refundCreditsNote")}>
        {credits.map((credit, index) => (
          <Row
            key={credit.id}
            last={index === credits.length - 1}
            title={credit.description}
            note={day(credit.date)}
            chevron={false}
            value={<Money weight="semibold" value={credit.amount} />}
            valueNote={
              <Text size="small" weight="semibold" tone="primary">
                {t("refundLink")}
              </Text>
            }
            accessibilityLabel={t("refundLinkNamed", {
              name: credit.description,
              date: day(credit.date),
            })}
            onPress={async () => {
              if (pending) return;
              const done = await send(
                `/api/cards/${page.card.id}/charges/${credit.id}`,
                "PATCH",
                {
                  version: credit.version,
                  details: refundLinkDetails(credit, purchase.id),
                },
              );
              if (done) router.back();
            }}
          />
        ))}
      </FieldGroup>
      <Text weight="semibold">{t("refundNew")}</Text>
    </View>
  );
}
