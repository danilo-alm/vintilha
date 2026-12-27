import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { CardSheet } from "~/cards/card-sheet";
import { ChargeForm } from "~/cards/charge-form";
import { Sheet } from "~/forms/sheet";
import { Notice } from "~/ui/layout";

export default function EditCharge() {
  const extras = useTranslations("CardsExtras");
  const { id, chargeId } = useLocalSearchParams<{
    id: string;
    chargeId: string;
  }>();
  const title = extras("editCharge");
  return (
    <CardSheet id={id} title={title}>
      {(page) => {
        const charge = page.charges.find((item) => item.id === chargeId);
        return charge ? (
          <ChargeForm page={page} charge={charge} title={title} />
        ) : (
          <Sheet title={title}>
            <Notice tone="warning">{extras("chargeNotFound")}</Notice>
          </Sheet>
        );
      }}
    </CardSheet>
  );
}
