import { useState } from "react";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import { useWrite } from "~/data/use-write";
import { BigMoney } from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { useOccurrence } from "~/planning/occurrence";
import { SheetWaiting } from "~/planning/parts";

/** Another amount for one date; the series stays as it is. */
export default function OccurrenceAmount() {
  const t = useTranslations("Planning");
  const { found, data, failed, url, date } = useOccurrence();
  if (!found)
    return <SheetWaiting title={t("amount")} loading={!data} failed={failed} />;
  return (
    <AmountForm
      name={found.item.title}
      amount={found.occurrence.amount}
      version={found.version}
      url={url}
      date={date}
    />
  );
}

function AmountForm({
  name,
  amount,
  version,
  url,
  date,
}: {
  name: string;
  amount: string;
  version: number;
  url: string;
  date: string;
}) {
  const x = useTranslations("Recurrence");
  const router = useRouter();
  const { pending, error, send } = useWrite();
  const [value, setValue] = useState(amount);
  const [refused, setRefused] = useState(false);
  const typed = positiveAmount(value);
  const t = useTranslations("Planning");
  return (
    <Sheet
      title={name}
      saving={pending}
      error={error}
      onSave={async () => {
        if (!typed) return setRefused(true);
        if (
          await send(url, "PATCH", {
            action: "override",
            version,
            date,
            amount: typed,
          })
        )
          router.back();
      }}
    >
      <BigMoney
        label={t("changeAmount")}
        value={value}
        onChange={setValue}
        error={refused && !typed ? x("amountError") : null}
      />
    </Sheet>
  );
}
