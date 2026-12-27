import { Alert, Pressable } from "react-native";
import { targets } from "@/design/tokens";
import { Sign } from "./icon";

/** What a concept means, for whoever asks: it opens the system's own message (D-42). */
export function Help({ label, children }: { label: string; children: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={children}
      hitSlop={(targets.touch - 18) / 2}
      onPress={() => Alert.alert(label, children)}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      <Sign name={{ ios: "info.circle", android: "info" }} size={18} />
    </Pressable>
  );
}
