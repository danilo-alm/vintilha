import { describe, expect, it } from "vitest";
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
