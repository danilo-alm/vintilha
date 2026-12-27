import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { DistributeForm, useEnvelopes } from "~/planning/envelope-forms";
import { SheetWaiting } from "~/planning/parts";

export default function Distribute() {
  const x = useTranslations("PlanningExtras");
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, failed } = useEnvelopes();
  if (!data?.items.length)
    return (
      <SheetWaiting
        title={x("envelopeAllocate")}
        loading={!data}
        failed={failed}
      />
    );
  return <DistributeForm view={data} start={id} />;
}
