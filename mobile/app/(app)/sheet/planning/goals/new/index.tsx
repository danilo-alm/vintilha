import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { AgendaIcon, GoalIcon, SavingsIcon } from "@/components/icons";
import { goalKinds } from "@/modules/planning/domain/goal";
import { Sheet } from "~/forms/sheet";
import { Icon } from "~/ui/icon";
import { Card, Row } from "~/ui/layout";
import { Text } from "~/ui/text";

const icons = {
  goal: GoalIcon,
  provision: AgendaIcon,
  emergency: SavingsIcon,
} as const;

/** What the money is for, before how much and until when. */
export default function NewGoal() {
  const x = useTranslations("GoalFlow");
  const router = useRouter();
  return (
    <Sheet title={x("kindQuestion")}>
      <Card flush>
        {goalKinds.map((kind, index) => (
          <Row
            key={kind}
            last={index === goalKinds.length - 1}
            lead={<Icon as={icons[kind]} size={24} tone="primary" />}
            title={x(`kind_${kind}`)}
            note={
              <Text size="small" tone="muted-foreground">
                {x(`kindNote_${kind}`)}
              </Text>
            }
            onPress={() =>
              router.push(`/sheet/planning/goals/new/${kind}` as never)
            }
          />
        ))}
      </Card>
    </Sheet>
  );
}
