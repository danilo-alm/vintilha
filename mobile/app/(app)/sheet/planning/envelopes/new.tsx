import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { EnvelopeForm, useEnvelopes } from "~/planning/envelope-forms";
import { SheetWaiting } from "~/planning/parts";

/** `?idea=` is a limit that the envelope starts from. */
export default function NewEnvelope() {
  const x = useTranslations("PlanningExtras");
  const { idea } = useLocalSearchParams<{ idea?: string }>();
  const { data, failed } = useEnvelopes();
  if (!data)
    return <SheetWaiting title={x("envelopeNew")} loading failed={failed} />;
  return (
    <EnvelopeForm
      view={data}
      start={data.ideas.find(({ id }) => id === idea)}
    />
  );
}
