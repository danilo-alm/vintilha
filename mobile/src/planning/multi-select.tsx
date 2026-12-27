import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { FieldRow } from "~/forms/fields";
import type { Option } from "~/forms/options";
import { Sign } from "~/ui/icon";
import { Text } from "~/ui/text";

interface Several {
  title: string;
  values: readonly string[];
  options: readonly Option[];
  onChange: (values: string[]) => void;
}
/** What `/sheet/planning/choose` shows: routes only carry text. */
let offered: Several | null = null;
export const offeredSeveral = () => offered;

/** Some of many: opens the list in its own step, where each one is turned on or off. */
export function MultiSelectField({
  label,
  values,
  options,
  onChange,
}: {
  label: string;
  values: readonly string[];
  options: readonly Option[];
  onChange: (values: string[]) => void;
}) {
  const m = useTranslations("Mobile");
  const router = useRouter();
  const chosen = options.filter(({ value }) => values.includes(value));
  return (
    <FieldRow
      label={label}
      onPress={() => {
        offered = { title: label, values, options, onChange };
        router.push("/sheet/planning/choose" as never);
      }}
    >
      <Text
        size="field"
        tone={chosen.length ? "foreground" : "muted-foreground"}
        numberOfLines={1}
        style={{ flex: 1, textAlign: "right" }}
      >
        {chosen.length === 0
          ? m("choose")
          : chosen.length === 1
            ? chosen[0]!.label
            : m("chosenCount", { count: chosen.length })}
      </Text>
      <Sign
        name={{ ios: "chevron.up.chevron.down", android: "unfold_more" }}
        size={13}
      />
    </FieldRow>
  );
}
