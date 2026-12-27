import { describe, expect, it } from "vitest";
import { onSite } from "~/notifications/on-site";

describe("where an alert opens", () => {
  it("sends the areas the app lacks to the website", () => {
    expect(onSite("/app/imports/abc")).toBe(true);
    expect(onSite("/app/reports?tab=files")).toBe(true);
    expect(onSite("/app/reconciliation")).toBe(true);
  });
  it("keeps everything else in the app", () => {
    expect(onSite("/app/review")).toBe(false);
    expect(onSite("/app/connections")).toBe(false);
    expect(onSite("/app/cards/abc?month=2026-10")).toBe(false);
    expect(onSite("/app/importsx")).toBe(false);
    expect(onSite("/app/accounts/imports")).toBe(false);
  });
});
