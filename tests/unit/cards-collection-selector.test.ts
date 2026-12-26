import { describe, expect, it } from "vitest";
import { cardsCollectionOf } from "@/modules/sync/read-models/screens";
import {
  emptyEntityState,
  hydrate,
} from "@/modules/sync/read-models/entity-state";

const account = (id: string, nickname: string, archived: boolean) => ({
  id,
  version: 3,
  nickname,
  institutionId: "bb",
  type: "checking",
  currency: "BRL",
  favorite: false,
  maskedIdentifier: null,
  archived,
  sortOrder: 1,
});

describe("cards collection", () => {
  it("offers only active accounts, with their name and bank, and falls back to the current month", () => {
    const state = hydrate(emptyEntityState(), {
      cursor: 1,
      collections: {
        "accounts.accounts": [
          account("synthetic-account", "Conta sintética", false),
          account("synthetic-archived", "Conta arquivada", true),
        ],
      },
    });
    const page = cardsCollectionOf(state, "2026-11", "2026-11-11");
    expect(page.accounts).toEqual([
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: "bb",
        type: "checking",
      },
    ]);
    expect(page.overview).toEqual([]);
    expect(cardsCollectionOf(state, "inválido", "2026-11-11")).toEqual(page);
  });
});
