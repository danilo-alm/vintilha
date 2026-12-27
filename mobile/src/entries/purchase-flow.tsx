import { useTranslations } from "use-intl";
import { useRecordDay } from "@/lib/use-day-month";
import type { PurchaseSteps } from "@/modules/transactions/read-models/movement-answers";
import { Timeline } from "~/ui/charts";
import { Panel } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

/** What a purchase on a card does after today: the statement closes, and only then money leaves. */
export function PurchaseFlow({
  steps,
  today,
}: {
  steps: PurchaseSteps;
  today: string;
}) {
  const t = useTranslations("EntryFlow");
  const day = useRecordDay();
  const several = steps.due !== steps.lastDue;
  const amount = (value: string) =>
    function Amount() {
      return <Money key="amount" inline value={value} />;
    };
  const note = (content: React.ReactNode) => (
    <Text size="small" tone="muted-foreground">
      {content}
    </Text>
  );
  return (
    <Panel title={t("flowTitle")}>
      <Timeline
        items={[
          {
            key: "buy",
            date: steps.date,
            state: steps.date > today ? "plan" : "today",
            title: t(steps.date > today ? "flowWillBuy" : "flowBuy"),
            value: <Money weight="semibold" value={steps.amount} />,
          },
          {
            key: "close",
            date: steps.closing,
            state: steps.closing < today ? "done" : "plan",
            title: t(steps.closing < today ? "flowClosed" : "flowCloses"),
            note: note(
              several
                ? t.rich("flowFirst", { amount: amount(steps.first) })
                : t("flowWhole"),
            ),
          },
          {
            key: "pay",
            date: steps.due,
            state: "plan",
            title: t("flowLeaves"),
            value: several ? undefined : (
              <Money weight="semibold" value={steps.amount} />
            ),
            note: several
              ? note(
                  steps.groups.length === 1
                    ? t.rich("flowMonthly", {
                        amount: amount(steps.first),
                        date: day(steps.lastDue),
                      })
                    : t("flowUntil", { date: day(steps.lastDue) }),
                )
              : undefined,
          },
        ]}
      />
    </Panel>
  );
}
