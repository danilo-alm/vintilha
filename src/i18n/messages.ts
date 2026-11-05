import ptBR from "@/messages/pt-BR.json";
import en from "@/messages/en.json";
import type { Locale } from "./config";

export type Messages = typeof ptBR;

// Per-message pt-BR fallback. Namespaces are one level deep; check:messages checks parity.
function withFallback(translated: Messages): Messages {
  for (const [namespace, messages] of Object.entries(ptBR)) {
    const translatedNamespace = translated[namespace as keyof Messages];
    for (const key of Object.keys(messages)) {
      if (!translatedNamespace || !(key in translatedNamespace)) {
        console.warn(`Missing translation: en.${namespace}.${key}`);
      }
    }
  }
  return Object.fromEntries(
    Object.entries(ptBR).map(([namespace, messages]) => [
      namespace,
      { ...messages, ...translated[namespace as keyof Messages] },
    ]),
  ) as Messages;
}

export function getMessagesForLocale(locale: Locale): Messages {
  return locale === "en" ? withFallback(en) : ptBR;
}
