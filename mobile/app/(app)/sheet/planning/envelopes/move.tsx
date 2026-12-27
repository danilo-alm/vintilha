import { useTranslations } from "use-intl";
import { MoveForm, useEnvelopes } from "~/planning/envelope-forms";
import { SheetWaiting } from "~/planning/parts";

export default function Move() {
  const p = useTranslations("Plans");
  const { data, failed } = useEnvelopes();
  if (!data || data.items.length < 2)
    return (
      <SheetWaiting title={p("envelopeMove")} loading={!data} failed={failed} />
    );
  return <MoveForm view={data} />;
}
