import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import ptBR from "@/messages/pt-BR.json";

describe("recurrence frequency text", () => {
  it.each([
    ["pt-BR", ptBR, "day", 1, "Todo dia"],
    ["pt-BR", ptBR, "week", 2, "A cada 2 semanas"],
    ["pt-BR", ptBR, "month", 1, "Todo mês"],
    ["pt-BR", ptBR, "month", 3, "A cada 3 meses"],
    ["pt-BR", ptBR, "year", 1, "Todo ano"],
    ["en", en, "day", 10, "Every 10 days"],
    ["en", en, "week", 1, "Every week"],
    ["en", en, "month", 1, "Every month"],
    ["en", en, "year", 2, "Every 2 years"],
  ] as const)("in %s", (locale, messages, unit, interval, expected) => {
    const t = createTranslator({
      locale,
      messages: messages as typeof ptBR,
      namespace: "Planning",
    });
    expect(t("every", { unit, interval })).toBe(expected);
  });
});
