import { useEffect, useRef, useState } from "react";
import type { SearchBarCommands } from "react-native-screens";

/**
 * The system's search field behind a small button of the bar: it exists only while the person
 * searches, because the system's own button cannot be made smaller.
 */
export function useBarSearch(placeholder: string, onType?: () => void) {
  const bar = useRef<SearchBarCommands>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!open) return;
    // The field joins the bar on the next layout; before that there is nothing to focus.
    const timer = setTimeout(() => bar.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [open]);
  const clear = () => {
    setTyped("");
    setOpen(false);
  };
  return {
    typed,
    clear,
    open: () => setOpen(true),
    options: open
      ? {
          ref: bar,
          placeholder,
          autoCapitalize: "none" as const,
          placement: "stacked" as const,
          hideWhenScrolling: false,
          onChangeText: (event: { nativeEvent: { text: string } }) => {
            setTyped(event.nativeEvent.text.slice(0, 120));
            onType?.();
          },
          onCancelButtonPress: clear,
        }
      : undefined,
  };
}
