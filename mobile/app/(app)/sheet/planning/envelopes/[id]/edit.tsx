import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { EnvelopeForm, useEnvelopes } from "~/planning/envelope-forms";
import { SheetWaiting } from "~/planning/parts";

export default function EditEnvelope() {
  const t = useTranslations("Planning");
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, failed } = useEnvelopes();
  const live = data?.items.find(({ envelope }) => envelope.id === id)?.envelope;
  // Archiving takes it off the list while the sheet is still closing.
  const [kept, setKept] = useState(live);
  if (live && live !== kept) setKept(live);
  const envelope = live ?? kept;
  if (!data || !envelope)
    return <SheetWaiting title={t("edit")} loading={!data} failed={failed} />;
  return <EnvelopeForm view={data} envelope={envelope} />;
}
