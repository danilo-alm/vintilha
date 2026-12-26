import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MoneyInput } from "@/components/ui/money-input";
import { renderUi, type Locale } from "./render";

function Controlled({
  initial = "",
  allowNegative = false,
  onValue,
}: {
  initial?: string;
  allowNegative?: boolean;
  onValue?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <MoneyInput
      currency="BRL"
      aria-label="Valor"
      value={value}
      allowNegative={allowNegative}
      onValueChange={(next) => {
        setValue(next);
        onValue?.(next);
      }}
    />
  );
}
const field = () => screen.getByRole("textbox", { name: "Valor" });
const setup = (
  props: Parameters<typeof Controlled>[0] = {},
  locale: Locale = "pt-BR",
) => {
  renderUi(<Controlled {...props} />, { locale });
  return { user: userEvent.setup(), input: field() as HTMLInputElement };
};
const paste = (input: HTMLElement, text: string) =>
  fireEvent.paste(input, { clipboardData: { getData: () => text } });

describe("MoneyInput", () => {
  it("takes a whole number as whole units and completes the cents on leaving", async () => {
    const onValue = vi.fn();
    const { user, input } = setup({ onValue });
    await user.type(input, "8000");
    expect(input).toHaveValue("8.000");
    expect(onValue).toHaveBeenLastCalledWith("8000.00");
    await user.tab();
    expect(input).toHaveValue("8.000,00");
  });
  it("opens the cents at the separator and stops at two places", async () => {
    const onValue = vi.fn();
    const { user, input } = setup({ onValue });
    await user.type(input, "12,345");
    expect(input).toHaveValue("12,34");
    expect(onValue).toHaveBeenLastCalledWith("12.34");
  });
  it("groups thousands while typing and keeps the caret on the same digit", async () => {
    const { user, input } = setup();
    await user.type(input, "1234567,89");
    expect(input).toHaveValue("1.234.567,89");
    input.setSelectionRange(1, 1);
    await user.keyboard("{Delete}");
    expect(input).toHaveValue("134.567,89");
    expect(input.selectionStart).toBe(1);
  });
  it("uses the decimal separator of the language, from either key", async () => {
    const { user, input } = setup({}, "en");
    await user.type(input, "1234,56");
    expect(input).toHaveValue("1,234.56");
  });
  it("keeps the value exact for amounts beyond a float's precision", async () => {
    const onValue = vi.fn();
    const { user, input } = setup({ onValue });
    await user.type(input, "1234567890123,45");
    expect(onValue).toHaveBeenLastCalledWith("1234567890123.45");
  });
  it("removes the last digit on Backspace", async () => {
    const { user, input } = setup({ initial: "12.34" });
    await user.click(input);
    await user.keyboard("{End}{Backspace}");
    expect(input).toHaveValue("12,3");
    await user.keyboard("{Backspace}{Backspace}");
    expect(input).toHaveValue("12");
  });
  it("ignores letters", async () => {
    const { user, input } = setup();
    await user.type(input, "1a2b");
    expect(input).toHaveValue("12");
  });
  it("reads a value filled at once, with either separator", () => {
    const onValue = vi.fn();
    const { input } = setup({ onValue });
    fireEvent.change(input, { target: { value: "1234.56" } });
    expect(onValue).toHaveBeenLastCalledWith("1234.56");
  });
  it("reads a suggestion of the keyboard whole, but not a composition", () => {
    const { input } = setup({}, "en");
    const insert = (value: string, inputType: string) =>
      fireEvent(
        input,
        (() => {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          )!.set!.call(input, value);
          return new InputEvent("input", {
            bubbles: true,
            data: value,
            inputType,
          });
        })(),
      );
    insert("40,00", "insertText");
    expect(input).toHaveValue("40.00");
    insert("12", "insertCompositionText");
    expect(input).toHaveValue("12");
  });
  it("shows a locale placeholder and asks for a keyboard with the separator", () => {
    const { input } = setup();
    expect(input).toHaveAttribute("placeholder", "0,00");
    expect(input).toHaveAttribute("inputmode", "decimal");
  });
  describe("sign", () => {
    it("refuses a minus unless allowed", async () => {
      const { user, input } = setup();
      await user.type(input, "-12");
      expect(input).toHaveValue("12");
    });
    it("toggles the sign when allowed", async () => {
      const onValue = vi.fn();
      const { user, input } = setup({ allowNegative: true, onValue });
      await user.type(input, "12,34");
      await user.keyboard("-");
      expect(onValue).toHaveBeenLastCalledWith("-12.34");
      await user.keyboard("-");
      expect(onValue).toHaveBeenLastCalledWith("12.34");
    });
  });
  describe("paste", () => {
    it.each([
      ["R$ 1.234,56", "1234.56"],
      ["1234,56", "1234.56"],
      ["1.234", "1234.00"],
    ])("reads %s as %s in Portuguese", (text, value) => {
      const onValue = vi.fn();
      const { input } = setup({ onValue });
      paste(input, text);
      expect(onValue).toHaveBeenLastCalledWith(value);
    });
    it("ignores what is not an amount", () => {
      const onValue = vi.fn();
      const { input } = setup({ onValue });
      paste(input, "não é valor");
      expect(onValue).not.toHaveBeenCalled();
    });
    it("cannot paste a negative when not allowed", () => {
      const { input } = setup();
      paste(input, "-10,00");
      expect(input.value).not.toContain("-");
    });
  });
  it("submits the normalized value through a hidden field", () => {
    const { container } = renderUi(
      <form>
        <MoneyInput
          currency="BRL"
          aria-label="Valor"
          name="amount"
          defaultValue="1234,5"
        />
      </form>,
    );
    expect(container.querySelector('input[type="hidden"]')).toHaveValue(
      "1234.50",
    );
  });
  it("disables the hidden value with the field", () => {
    const { container } = renderUi(
      <MoneyInput currency="BRL" aria-label="Valor" name="amount" disabled />,
    );
    expect(container.querySelector('input[type="hidden"]')).toBeDisabled();
  });
  it("does not change when read-only", async () => {
    const onValueChange = vi.fn();
    renderUi(
      <MoneyInput
        currency="BRL"
        aria-label="Valor"
        readOnly
        defaultValue="10.00"
        onValueChange={onValueChange}
      />,
    );
    const user = userEvent.setup();
    await user.click(field());
    await user.keyboard("{Backspace}");
    paste(field(), "1,00");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(field()).toHaveValue("10,00");
  });
  it("returns to its default when the form resets", async () => {
    renderUi(
      <form data-testid="form">
        <MoneyInput currency="BRL" aria-label="Valor" defaultValue="10.00" />
      </form>,
    );
    const user = userEvent.setup();
    await user.clear(field());
    await user.type(field(), "5");
    expect(field()).not.toHaveValue("10,00");
    fireEvent.reset(screen.getByTestId("form"));
    expect(field()).toHaveValue("10,00");
  });
});

it("shows the symbol of the currency inside the field, and none for several currencies", () => {
  const { container } = renderUi(
    <>
      <MoneyInput aria-label="Real" currency="BRL" />
      <MoneyInput aria-label="Dólar" currency="USD" />
      <MoneyInput aria-label="Várias" currency={undefined} />
    </>,
  );
  expect(
    [...container.querySelectorAll("[data-slot=input]")].map(
      (item) => item.textContent,
    ),
  ).toEqual(["R$", "US$", ""]);
});
