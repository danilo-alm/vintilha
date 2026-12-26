import { describe, expect, it } from "vitest";
import {
  answerStep,
  currentStep,
  goBack,
  hasAnswers,
  openStep,
  startFlow,
  stepPosition,
  type Step,
} from "@/modules/flows/domain/step-flow";
import {
  accountDetailsOf,
  accountProblems,
  answersOfAccount,
  choosePlace,
  newAccountAnswers,
  otherPlace,
  typesFor,
} from "@/modules/accounts/read-models/account-answers";
import {
  answersOfCard,
  cardDetailsOf,
  cardProblems,
  newCardAnswers,
  purchaseToday,
} from "@/modules/cards/read-models/card-answers";
import {
  answersOfItem,
  netWorthDetailsOf,
  netWorthProblems,
  newNetWorthAnswers,
} from "@/modules/investments/read-models/net-worth-answers";
import { lastInstallmentDate } from "@/modules/investments/domain/performance";
import { dropDraft, keepDraft, readDraft } from "@/lib/flow-draft";

type Values = { side: string; kind: string; terms: string };
const steps: Step<Values>[] = [
  { id: "side", clears: ["kind"] },
  { id: "kind" },
  { id: "terms", when: ({ side }) => side === "debt" },
];
const empty: Values = { side: "", kind: "", terms: "" };

describe("a flow of steps", () => {
  it("goes to the first question without an answer and ends in the review", () => {
    let flow = startFlow(steps, empty);
    expect(currentStep(flow)).toBe("side");
    expect(stepPosition(steps, flow)).toEqual({ position: 1, total: 3 });
    flow = answerStep(steps, flow, { side: "debt" });
    flow = answerStep(steps, flow, { kind: "loan" });
    expect(currentStep(flow)).toBe("terms");
    expect(stepPosition(steps, flow)).toEqual({ position: 3, total: 4 });
    flow = answerStep(steps, flow, { terms: "no" });
    expect(currentStep(flow)).toBe("review");
    expect(stepPosition(steps, flow)).toEqual({ position: 4, total: 4 });
  });
  it("asks again only what the change undid", () => {
    let flow = startFlow(steps, empty);
    flow = answerStep(steps, flow, { side: "asset" });
    flow = answerStep(steps, flow, { kind: "car" });
    const same = answerStep(steps, openStep(flow, "side"), {}, false);
    expect(currentStep(same)).toBe("review");
    const other = answerStep(steps, openStep(flow, "side"), { side: "debt" });
    expect(currentStep(other)).toBe("kind");
    expect(other.done).toEqual(["side"]);
  });
  it("goes back through the path taken, never before its start", () => {
    let flow = startFlow(steps, empty);
    expect(hasAnswers(flow, empty)).toBe(false);
    flow = answerStep(steps, flow, { side: "asset" });
    expect(hasAnswers(flow, empty)).toBe(true);
    expect(currentStep(goBack(flow))).toBe("side");
    expect(goBack(flow, 9).trail).toEqual(["side"]);
    expect(goBack(flow).values.side).toBe("asset");
  });
});

describe("drafts of a flow", () => {
  it("belong to one owner", () => {
    const [one, two] = [{}, {}];
    keepDraft(one, "card", { bank: "nubank" });
    expect(readDraft(one, "card")).toEqual({ bank: "nubank" });
    expect(readDraft(one, "account")).toBeUndefined();
    expect(readDraft(two, "card")).toBeUndefined();
    dropDraft(two, "card");
    dropDraft(one, "card");
    expect(readDraft(one, "card")).toBeUndefined();
  });
});

describe("answers become what the contract accepts", () => {
  it("account: the suggested name stands, cash has its own type", () => {
    // Money in hand is a type of what has no bank, and only of that.
    expect(typesFor(otherPlace)[0]).toBe("cash");
    expect(typesFor("nubank")).not.toContain("cash");
    const cash = {
      ...newAccountAnswers,
      ...choosePlace(newAccountAnswers, otherPlace),
      type: "cash",
    };
    const bank = { ...cash, ...choosePlace(cash, "nubank") };
    expect(bank.type).toBe("checking");
    const savings = { ...bank, type: "savings" };
    expect(choosePlace(savings, "inter")).toEqual({ place: "inter" });
    const details = accountDetailsOf(bank, "Conta Nubank");
    expect(details).toEqual({
      nickname: "Conta Nubank",
      institutionId: "nubank",
      type: "checking",
      currency: "BRL",
      favorite: false,
      maskedIdentifier: null,
    });
    expect(accountProblems(details)).toEqual([]);
    expect(accountDetailsOf(answersOfAccount(details), "")).toEqual(details);
  });
  it("account: names each refused datum", () => {
    expect(
      accountProblems(
        accountDetailsOf(
          {
            ...newAccountAnswers,
            place: "banco-que-nao-existe",
            nickname: " ",
            maskedIdentifier: "1",
          },
          "",
        ),
      ),
    ).toEqual(["nickname", "place", "maskedIdentifier"]);
  });
  const card = {
    ...newCardAnswers,
    bank: "nubank",
    dueDay: "5",
    closingDay: "28",
  };
  it("card: goes to the contract and back without losing anything", () => {
    const details = cardDetailsOf(
      { ...card, creditLimit: "8000,00", last4: "1234", brand: "visa" },
      "Cartão Nubank",
    );
    expect(cardProblems(details)).toEqual([]);
    expect(cardDetailsOf(answersOfCard(details), "")).toEqual(details);
  });
  it.each([
    [{ creditLimit: "0.00" }, ["creditLimit"]],
    [{ dueDay: "32" }, ["dueDay"]],
    [{ closingDay: "" }, ["closingDay"]],
    [{ last4: "12" }, ["last4"]],
  ])("card: %o is refused by its own name", (patch, fields) => {
    expect(cardProblems(cardDetailsOf({ ...card, ...patch }, "Nome"))).toEqual(
      fields,
    );
  });
  it("card: tells when a purchase of today closes and is due", () => {
    const terms = { closingDay: 28, dueDay: 5 };
    expect(purchaseToday(terms, "2026-12-23")).toEqual({
      today: "2026-12-23",
      closing: "2026-12-28",
      due: "2027-01-05",
    });
    expect(purchaseToday(terms, "2026-12-29")).toMatchObject({
      closing: "2027-01-28",
      due: "2027-02-05",
    });
    // Short months use their last day, and a due day after the closing stays in the month.
    expect(
      purchaseToday({ closingDay: 10, dueDay: 31 }, "2027-02-01"),
    ).toMatchObject({ closing: "2027-02-10", due: "2027-02-28" });
  });
  it("debt: keeps installments only while the debt has them", () => {
    const debt = {
      ...newNetWorthAnswers("2026-12-23"),
      side: "liability",
      kind: "loan",
      value: "900,50",
      hasTerms: "yes",
      installmentAmount: "100",
      installmentsRemaining: "10",
      nextDue: "2026-12-31",
      annualRate: "14,5",
    };
    const details = netWorthDetailsOf(debt, "Empréstimo");
    expect(netWorthProblems(details)).toEqual([]);
    expect(details).toMatchObject({
      name: "Empréstimo",
      value: "900.50",
      debt: { installmentsRemaining: 10, annualRate: "14.5" },
    });
    expect(lastInstallmentDate(details.debt!)).toBe("2027-09-30");
    expect(
      netWorthDetailsOf({ ...debt, hasTerms: "no" }, "Empréstimo").debt,
    ).toBeNull();
    expect(
      netWorthDetailsOf({ ...debt, side: "asset", principal: "1" }, "Bem"),
    ).toMatchObject({ debt: null, principal: null });
    expect(netWorthDetailsOf(answersOfItem(details), "")).toEqual(details);
    expect(
      netWorthProblems(
        netWorthDetailsOf(
          { ...debt, installmentsRemaining: "", nextDue: "" },
          "Empréstimo",
        ),
      ),
    ).toEqual(["installmentsRemaining", "nextDue"]);
  });
});
