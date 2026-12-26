import { describe, expect, it } from "vitest";
import { syntheticAccount, syntheticEntries } from "../components/entities";
import {
  assetDetailOf,
  overviewPageOf,
} from "@/modules/sync/read-models/screens";
import {
  emptyEntityState,
  hydrate,
} from "@/modules/sync/read-models/entity-state";

const withAccount = hydrate(emptyEntityState(), {
  cursor: 1,
  collections: {
    "accounts.accounts": [
      {
        id: "synthetic-account",
        version: 1,
        nickname: "Conta sintética",
        institutionId: null,
        type: "checking",
        currency: "BRL",
        favorite: false,
        maskedIdentifier: null,
        archived: false,
        sortOrder: 1,
      },
    ],
  },
});
const nothing = { data: null, monthly: [], balance: null };

describe("home and asset selectors", () => {
  it("compares what was spent with the same days of the month before", () => {
    const spent = (amount: string, date: string) => ({
      accountId: "synthetic-account",
      amount,
      date,
    });
    const change = (...entries: ReturnType<typeof spent>[]) =>
      overviewPageOf(
        hydrate(emptyEntityState(), {
          cursor: 1,
          collections: {
            "accounts.accounts": [
              syntheticAccount("synthetic-account", "Conta sintética"),
            ],
            "ledger.entries": syntheticEntries(...entries),
          },
        }),
        "",
        "2026-11-11",
      ).home?.month;
    const month = change(
      spent("150.00", "2026-11-05"),
      spent("100.00", "2026-10-05"),
      // After the 11th of the month before: not in the comparison.
      spent("999.00", "2026-10-25"),
    );
    expect(month).toMatchObject({ spent: "150.00" });
    expect(month?.spentChange).toMatchObject({ percent: "50.0" });
    // Nothing before is nothing to compare with.
    expect(change(spent("150.00", "2026-11-05"))?.spentChange).toBeNull();
  });

  it("computes no home figure without an account", () => {
    expect(overviewPageOf(emptyEntityState(), "", "2026-11-11")).toMatchObject({
      ...nothing,
      accounts: [],
    });
  });

  it("computes no home figure for a month that does not parse", () => {
    const page = overviewPageOf(withAccount, "month=2026-13", "2026-11-11");
    expect(page).toMatchObject(nothing);
    expect(page.accounts).toHaveLength(1);
  });

  it("says an unknown asset is missing", () => {
    expect(assetDetailOf(withAccount, "unknown", "2026-11-11")).toEqual({
      missing: true,
    });
  });
});
