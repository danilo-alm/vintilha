import { describe, expect, it } from "vitest";
import { exampleNetWorth } from "@/components/financial/example-sum";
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

  it("describes every screen, without calling it an example", () => {
    const descriptions = strings(landing.screens);
    expect(descriptions).toHaveLength(16);
    // Two show the month's chart or its days, which print no total to repeat.
    const withoutFigure = ["charts", "inbox", "calendar", "month"];
    for (const [path, text] of descriptions) {
      expect(text, path).not.toMatch(/inventad|fictíci|made-up|fictional/iu);
      // Someone who cannot see the screen gets its figures too. The chart prints
      // no cents, so its description rounds instead of inventing them.
      if (!withoutFigure.includes(path))
        expect(text, path).toMatch(
          path === "portfolio"
            ? /R\$\s?\d+ (?:mil|thousand)/u
            : /R\$\s?[\d.,]+[.,]\d{2}/u,
        );
    }
  });
  it("makes no offer, promise or unsupported claim", () => {
    const forbidden =
      /gr[aá]tis|gratuit|\bfree (?:plan|trial|account|forever)|for free|\btrial\b|per[ií]odo de teste|sem compromisso|cancele|cancel any|desconto|discount|em breve|coming soon|\bbeta\b|100\s?%|garant|guarante|tempo real|real[- ]time|lucr|profit|economi[zs]e|save money|melhor|the best|clientes|customers|depoiment|testimonial|parceir|partner|ponta a ponta|end-to-end|n[ií]vel banc|bank-level|certifica|\bISO\b|militar|military|100% segur|inviol|impenetr|hacker|open finance|intelig[eê]ncia artificial|\bAI\b|self-hosted/iu;
    for (const [path, text] of all) expect(text, path).not.toMatch(forbidden);
  });
  it("quotes no price: the only amounts written are those of the screens", () => {
    for (const [path, text] of all)
      if (!path.startsWith("screens."))
        expect(text, path).not.toMatch(/R\$|\d[.,]\d{2}/u);
  });
  it("lets the screens speak: at most two short sentences for each title", () => {
    for (const text of [
      landing.heroDescription,
      landing.review.body,
      landing.due.body,
      landing.phone.body,
      landing.safety,
    ]) {
      expect(text.match(/[.!?](?:\s|$)/gu)!.length, text).toBeLessThanOrEqual(
        2,
      );
      expect(text.length, text).toBeLessThanOrEqual(150);
    }
  });
  it("says it will be paid, and that the price is not set, before and at sign-up", () => {
    for (const text of [landing.doubts.price.answer, access.registerNote]) {
      expect(text).toMatch(/assinatura|subscription/iu);
      expect(text).toMatch(/ainda não foi definido|has not been set/iu);
    }
  });
  // D-68: safety is a detail of the page, and what it says has to be what the product does.
  it("keeps safety to what is done, without the technical limits", () => {
    for (const [path, text] of strings(landing))
      expect(text, path).not.toMatch(
        /servidor|server|legíve|readable|banco de dados|database|chave|\bkeys?\b/iu,
      );
    expect(landing.safety).toMatch(/criptografia|encrypted/iu);
    expect(landing.doubts.safety.answer).toMatch(
      /valores e anexos|amounts and attachments/iu,
    );
    // Two-step verification is a choice of each person, not something already on.
    expect(landing.doubts.safety.answer).toMatch(/pode ativar|can turn on/iu);
    // Signing up still tells who controls the server from who uses it.
    expect(access.trustLimit).toMatch(/servidor|server/iu);
  });
  it("says how records get in, how they leave and what is never done", () => {
    // No bank connection for real use: only typing and files are offered.
    expect(landing.doubts.entry.answer).toMatch(/CSV .* OFX/u);
    expect(
      strings(landing)
        .map(([, text]) => text)
        .join(" "),
    ).not.toMatch(/conect|connect|sincroni[zs]|\bsync/iu);
    // The full export carries the records; attachments are separate downloads.
    expect(landing.doubts.leaving.answer).toMatch(/anexos|attachments/iu);
    expect(landing.closingNote).toMatch(/não movimenta|not move/iu);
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
