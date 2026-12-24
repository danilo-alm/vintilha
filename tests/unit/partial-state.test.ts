import { describe, expect, it } from "vitest";
import {
  partialRows,
  partialState,
  rowsOf,
  UndeclaredRead,
} from "@/adapters/postgres/partial-state";

interface Row {
  id: string;
  label: string | null;
  amount: string;
}
const rows = (): Row[] => [
  { id: "1", label: "a", amount: "1.00" },
  { id: "2", label: "b", amount: "2.00" },
];

describe("rows of a partial load", () => {
  it("answers searches by id and by the fields it was loaded by", () => {
    const list = partialRows("rows", rows(), { label: null });
    expect(list.find((item) => item.id === "2")?.amount).toBe("2.00");
    expect(list.findIndex((item) => item.id === "9")).toBe(-1);
    expect(list.filter((item) => item.id !== "1")).toHaveLength(1);
    expect(list.some((item) => item.label === "a")).toBe(true);
    expect(list.every((item) => item.id !== "9")).toBe(true);
    // Other fields may be read once the declared ones already chose the row.
    expect(
      list.filter((item) => item.label === "a" && item.amount === "1.00"),
    ).toHaveLength(1);
  });
  it("takes new rows and hands the real list back to storage", () => {
    const list = partialRows("rows", rows());
    list.push({ id: "3", label: null, amount: "3.00" });
    expect(rowsOf(list).map((item) => item.id)).toEqual(["1", "2", "3"]);
    const plain = rows();
    expect(rowsOf(plain)).toBe(plain);
  });
  it.each<[string, (list: Row[]) => unknown]>([
    ["length", (list) => list.length],
    ["index", (list) => list[0]],
    ["iteration", (list) => [...list]],
    ["map", (list) => list.map((item) => item.id)],
    ["reduce", (list) => list.reduce((sum) => sum + 1, 0)],
    ["other field", (list) => list.some((item) => item.amount === "9.00")],
    ["assignment", (list) => (list[0] = rows()[0]!)],
  ])("refuses %s, whose answer would leave rows out", (_, use) => {
    expect(() => use(partialRows("rows", rows(), { label: null }))).toThrow(
      UndeclaredRead,
    );
    // Even with nothing loaded: an empty list would look like an answer.
    expect(() => use(partialRows<Row>("rows", []))).toThrow(UndeclaredRead);
  });
});

describe("a partial state", () => {
  it("refuses collections that were not declared", () => {
    const state = partialState<{ a: number[]; b: number[] }>("state", {
      a: [1],
    });
    expect(state.a).toEqual([1]);
    state.a = [2];
    expect(state.a).toEqual([2]);
    expect(() => state.b).toThrow(UndeclaredRead);
    expect(() => (state.b = [])).toThrow(UndeclaredRead);
  });
});
