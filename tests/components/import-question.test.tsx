import { act, renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import messages from "@/messages/pt-BR.json";
import type { ImportQuestion } from "@/modules/open-finance/read-models/connect-flow";
import { useImportQuestion } from "@/modules/open-finance/use-import-question";

const question = {
  resource: { externalId: "card", kind: "card", name: "Cartão sintético" },
} as unknown as ImportQuestion;

it("keeps both days of a card when they arrive before the screen draws again", () => {
  const onAnswer = vi.fn();
  const { result } = renderHook(
    () => useImportQuestion(question, { known: {}, days: {} }, onAnswer),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <NextIntlClientProvider locale="pt-BR" messages={messages}>
          {children}
        </NextIntlClientProvider>
      ),
    },
  );
  act(() => {
    result.current.setDay("closingDay", 15);
    result.current.setDay("dueDay", 22);
  });
  act(() => result.current.submitDays?.());
  expect(onAnswer).toHaveBeenCalledWith({
    known: {},
    days: { card: { closingDay: 15, dueDay: 22 } },
  });
});
