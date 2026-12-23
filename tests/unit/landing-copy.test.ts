import { describe, expect, it } from "vitest";
import { exampleNetWorth } from "@/components/financial/example-sum";
import { exampleEntries } from "@/components/landing/origin-trail";
import { exampleRules } from "@/components/landing/rule-sums";
import { entryActions } from "@/components/landing/entry-actions";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";

/** Every string of a namespace, with its path for useful failures. */
const strings = (value: unknown, path = ""): [string, string][] =>
  typeof value === "string"
    ? [[path, value]]
    : Object.entries(value as Record<string, unknown>).flatMap(([key, item]) =>
        strings(item, path ? `${path}.${key}` : key),
      );
const cents = (value: string) => {
  expect(value).toMatch(/^\d+\.\d{2}$/u);
  return BigInt(value.replace(".", ""));
};
/** Amounts as written in a text, in cents, whatever the language's separators. */
const written = (text: string) =>
  [...text.matchAll(/\d[\d.,]*[.,]\d{2}(?!\d)/gu)].map(([amount]) =>
    BigInt(amount.replace(/\D/gu, "")),
  );

describe.each([
  ["pt-BR", pt],
  ["en", en],
])("public copy (%s)", (_, messages) => {
  const { Landing: landing, IdentityFlow: access } = messages;
  const all = [
    ...strings(landing),
    ...strings({
      note: access.registerNote,
      limit: access.trustLimit,
      account: access.next_account,
      history: access.next_history,
      sum: access.next_sum,
    }),
  ];

  it("describes every screen by its figures, without calling them examples", () => {
    const descriptions = strings(landing.screens);
    expect(descriptions).toHaveLength(6);
    for (const [path, text] of descriptions) {
      expect(text, path).not.toMatch(/inventad|fictíci|made-up|fictional/iu);
      // Someone who cannot see the screen gets its figures too. The chart prints
      // no cents, so its description rounds instead of inventing them.
      expect(text, path).toMatch(
        path === "net-worth"
          ? /R\$\s?\d+ (?:mil|thousand)/u
          : /R\$\s?[\d.,]+[.,]\d{2}/u,
      );
    }
  });
  it("makes no offer, promise or unsupported claim", () => {
    const forbidden =
      /gr[aá]tis|gratuit|\bfree (?:plan|trial|account|forever)|for free|\btrial\b|per[ií]odo de teste|sem compromisso|cancele|cancel any|desconto|discount|em breve|coming soon|\bbeta\b|100\s?%|garant|guarante|tempo real|real[- ]time|lucr|profit|economi[zs]e|save money|melhor|the best|clientes|customers|depoiment|testimonial|parceir|partner|ponta a ponta|end-to-end|n[ií]vel banc|bank-level|open finance|intelig[eê]ncia artificial|\bAI\b|self-hosted/iu;
    for (const [path, text] of all) expect(text, path).not.toMatch(forbidden);
  });
  it("quotes no price: the only amounts written are those of the screens", () => {
    for (const [path, text] of all)
      if (!path.startsWith("screens."))
        expect(text, path).not.toMatch(/R\$|\d[.,]\d{2}/u);
  });
  it("lets the figures speak: one short sentence for each title", () => {
    for (const text of [
      landing.heroDescription,
      landing.free.body,
      landing.origin.body,
    ]) {
      expect(text.match(/[.!?](?:\s|$)/gu), text).toHaveLength(1);
      expect(text.length, text).toBeLessThanOrEqual(90);
    }
  });
  it("says it will be paid, and that the price is not set, before and at sign-up", () => {
    for (const text of [landing.doubts.price.answer, access.registerNote]) {
      expect(text).toMatch(/assinatura|subscription/iu);
      expect(text).toMatch(/ainda não foi definido|has not been set/iu);
    }
  });
  it("states the limits the product still has", () => {
    expect(landing.protection.cipher.limit).toMatch(/legíveis|readable/iu);
    expect(landing.protection.access.limit).toMatch(/servidor|server/iu);
    expect(landing.protection.control.limit).toMatch(
      /não movimenta|not move/iu,
    );
    expect(landing.doubts.connection.answer).toMatch(/ainda não|not yet/iu);
    // The full export carries the records; attachments are separate downloads.
    expect(landing.doubts.leaving.answer).toMatch(/anexos|attachments/iu);
  });
});

it("says the same in both languages", () => {
  const paths = (value: unknown) => strings(value).map(([path]) => path);
  expect(paths(en.Landing)).toEqual(paths(pt.Landing));
  for (const [path, text] of strings(pt.Landing.screens)) {
    const other = strings(en.Landing.screens).find(([key]) => key === path)![1];
    expect(written(other), path).toEqual(written(text));
    const rounded = (value: string) =>
      [...value.matchAll(/R\$\s?(\d+) /gu)].map(([, amount]) => amount);
    expect(rounded(other), path).toEqual(rounded(text));
  }
});

describe("the made-up figures", () => {
  it("closes the net worth sum to the cent", () => {
    const total = exampleNetWorth.lines.reduce(
      (sum, line) =>
        "sign" in line && line.sign === "minus"
          ? sum - cents(line.value)
          : sum + cents(line.value),
      0n,
    );
    expect(total).toBe(cents(exampleNetWorth.total));
  });
  it("closes each Brazilian rule, and counts neither the payment nor the transfer", () => {
    for (const { key, lines, total } of exampleRules)
      expect(
        lines.reduce(
          (sum, line) =>
            "sign" in line && line.sign === "minus"
              ? sum - cents(line.value)
              : sum + cents(line.value),
          0n,
        ),
        key,
      ).toBe(cents(total));
    const [invoice, transfer, installments] = exampleRules;
    expect(invoice.lines.at(-1)).toMatchObject({
      key: "invoice.payment",
      value: "0.00",
    });
    expect(transfer.total).toBe("0.00");
    expect(installments.lines.map(({ value }) => value)).toEqual([
      "33.34",
      "33.33",
      "33.33",
    ]);
  });
  it("closes the total that the trail leads from", () => {
    expect(
      exampleEntries.entries.reduce((sum, { value }) => sum + cents(value), 0n),
    ).toBe(cents(exampleEntries.total));
    const dates = exampleEntries.entries.map(({ date }) => date);
    expect(dates).toEqual([...dates].sort().reverse());
  });
});

describe("what the page offers", () => {
  it("creates an account only while sign-up is open", () => {
    expect(entryActions("/login", true)).toEqual({
      primary: { href: "/register", label: "createAccount" },
      signIn: true,
      closed: false,
    });
    expect(entryActions("/login", false)).toEqual({
      primary: { href: "/login", label: "signIn" },
      signIn: false,
      closed: true,
    });
  });
  it.each(["/app", "/admin", "/change-password"] as const)(
    "takes who is signed in to %s, whatever the state of sign-up",
    (destination) => {
      for (const open of [true, false])
        expect(entryActions(destination, open)).toEqual({
          primary: { href: destination, label: "openWorkspace" },
          signIn: false,
          closed: false,
        });
    },
  );
});
