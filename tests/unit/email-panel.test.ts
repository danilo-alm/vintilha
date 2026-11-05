import { describe, expect, it } from "vitest";
import { readEmailPanel } from "@/adapters/email/panel";

/** A transaction's client runs one query at a time; overlapping ones warn and will stop working. */
function singleClient() {
  let running = 0;
  let overlapped = false;
  const rows = (text: string): unknown[] => {
    if (text.includes("email_provider_state"))
      return [
        {
          provider: "Brevo",
          state: "not-configured",
          sender_address: null,
          sender_verified: null,
          domain_verified: null,
          configuration: [],
          checked_at: new Date(1_000),
        },
      ];
    if (text.includes("email_control"))
      return [{ paused: false, changed_at: null }];
    if (text.includes("count(*)"))
      return [
        {
          requested: 0,
          accepted: 0,
          failed: 0,
          pending: 0,
          retries: 0,
          repeatable: 0,
          last_accepted: null,
        },
      ];
    return [];
  };
  return {
    overlapped: () => overlapped,
    async query(text: string) {
      if (running > 0) overlapped = true;
      running += 1;
      await new Promise((done) => setTimeout(done, 0));
      running -= 1;
      return { rows: rows(text) };
    },
  };
}

describe("readEmailPanel", () => {
  it("never overlaps queries on the transaction's single client", async () => {
    const client = singleClient();
    const panel = await readEmailPanel(client as never, 2_000);
    expect(client.overlapped()).toBe(false);
    expect(panel.provider.state).toBe("notConfigured");
    expect(panel.recent).toEqual([]);
  });
});
