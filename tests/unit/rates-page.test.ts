import { describe, expect, it } from "vitest";
import type { FxRate } from "@/modules/currencies/domain/fx";
import {
  rateEffect,
  ratesPage,
  shownRates,
} from "@/modules/currencies/read-models/rates-page";

const today = "2026-11-11";
const rate = (
  id: string,
  date: string,
  value: string,
  currency: FxRate["currency"] = "USD",
): FxRate => ({
  id,
  version: 1,
  currency,
  date,
  rate: value,
  source: "Fonte sintética",
});
const account = (
  id: string,
  currency: FxRate["currency"],
  archived = false,
) => ({
  id,
  nickname: `Conta ${id}`,
  institutionId: null,
  archived,
  currency,
});
const held = (
  accountId: string,
  balance: string | null,
  presentation: string | null,
) => ({ accountId, balance, presentation });

describe("rates of each currency", () => {
  it("puts what someone holds before what is only followed", () => {
    const page = ratesPage(
      [account("a", "GBP"), account("b", "EUR", true)],
      [],
      [rate("1", "2026-11-01", "5.10"), rate("2", "2026-11-01", "6", "EUR")],
      today,
    );
    expect(page.map(({ code }) => code)).toEqual(["GBP", "USD", "EUR"]);
    expect(page[0]).toMatchObject({ current: null, rates: [], trail: [] });
  });
  it("uses the last rate up to today, while a later one waits for its day", () => {
    const [dollar] = ratesPage(
      [account("a", "USD")],
      [held("a", "100.00", "543.20")],
      [
        rate("later", "2026-12-01", "9.00"),
        rate("old", "2026-10-02", "5.44600000"),
        rate("now", "2026-11-01", "5.43200000"),
      ],
      today,
    );
    expect(dollar!.current!.id).toBe("now");
    expect(dollar!.trail.map(({ id, at }) => [id, at])).toEqual([
      ["old", 0],
      ["now", 0.5],
      ["later", 1],
    ]);
    expect(dollar!.trail.find(({ highest }) => highest)!.id).toBe("later");
    expect(dollar!.holders).toMatchObject([
      { balance: "100.00", presentation: "543.20" },
    ]);
  });
  it("draws only the latest ones", () => {
    const [dollar] = ratesPage(
      [],
      [],
      Array.from({ length: shownRates + 1 }, (_, index) =>
        rate(`r${index}`, `2026-0${index + 1}-01`, "5"),
      ),
      today,
    );
    expect(dollar!.rates).toHaveLength(shownRates + 1);
    expect(dollar!.trail).toHaveLength(shownRates);
    expect(dollar!.trail[0]!.id).toBe("r1");
  });
});

describe("what a typed rate does", () => {
  const accounts = [
    account("a", "USD"),
    account("b", "EUR"),
    account("c", "USD"),
    account("d", "USD", true),
  ];
  const summaries = [
    held("a", "2302.35", "12506.37"),
    held("b", "10.00", null),
    held("c", null, null),
    held("d", "10.00", "54.32"),
  ];
  const rates = [rate("1", "2026-11-01", "5.4320")];
  const effect = (typed: Parameters<typeof rateEffect>[3]) =>
    rateEffect(accounts, summaries, rates, typed, today).map(
      ({ account: { id }, from, to }) => [id, from, to],
    );
  it("tells the exact change of the accounts with a known balance", () => {
    expect(effect({ currency: "USD", date: today, rate: "5.4180" })).toEqual([
      ["a", "12506.37", "12474.13"],
    ]);
  });
  it("replaces the rate of the same day", () => {
    expect(effect({ currency: "USD", date: "2026-11-01", rate: "5" })).toEqual([
      ["a", "12506.37", "11511.75"],
    ]);
  });
  it("has nothing to tell for a day before the rate in use, or still to come", () => {
    expect(effect({ currency: "USD", date: "2026-10-01", rate: "5" })).toEqual(
      [],
    );
    expect(effect({ currency: "USD", date: "2026-12-01", rate: "5" })).toEqual(
      [],
    );
  });
  it("brings into the total an account that had no rate", () => {
    expect(effect({ currency: "EUR", date: today, rate: "6.10" })).toEqual([
      ["b", null, "61.00"],
    ]);
  });
});
