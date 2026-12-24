import { describe, expect, it, vi } from "vitest";
import { readLedgerOnce, readOnce } from "@/adapters/postgres/read-once";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";

const me = { tenantId: "t1", actorId: "a1" };
const other = { tenantId: "t2", actorId: "a2" };

describe("reading each area once per execution", () => {
  const repository = () => ({
    read: vi.fn(async (context: typeof me, range?: string) => ({
      of: context.tenantId,
      range,
    })),
    change: vi.fn(async () => "written"),
  });
  it("shares the answer of the same question only", async () => {
    const real = repository();
    const once = readOnce(real, ["read"]);
    expect(await once.read(me)).toBe(await once.read({ ...me }));
    expect(real.read).toHaveBeenCalledTimes(1);
    expect((await once.read(other)).of).toBe("t2");
    expect((await once.read(me, "month")).range).toBe("month");
    expect(real.read).toHaveBeenCalledTimes(3);
  });
  it("reads again after a write and after a failure", async () => {
    const real = repository();
    const once = readOnce(real, ["read"]);
    await once.read(me);
    await once.change();
    await once.read(me);
    expect(real.read).toHaveBeenCalledTimes(2);
    await once.change();
    real.read.mockRejectedValueOnce(new Error("unavailable"));
    await expect(once.read(me)).rejects.toThrow("unavailable");
    expect((await once.read(me)).of).toBe("t1");
  });
  it("reads the ledger once, handing imports only to who asks", async () => {
    const readLedger = vi.fn(async () => ({
      entries: [{ id: "e" }],
      imports: [{ id: "i" }],
    }));
    const changeLedger = vi.fn(async () => {});
    const once = readLedgerOnce({
      readLedger,
      changeLedger,
    } as unknown as LedgerRepository);
    const light = await once.readLedger(me);
    const full = await once.readLedger(me, undefined, ["imports"]);
    expect(light.imports).toEqual([]);
    expect(full.imports).toHaveLength(1);
    expect(light.entries).toBe(full.entries);
    expect(readLedger).toHaveBeenCalledTimes(1);
    await once.readLedger(me, { from: "2026-01-01" });
    expect(readLedger).toHaveBeenLastCalledWith(
      me,
      { from: "2026-01-01" },
      undefined,
    );
    await once.changeLedger(me, () => {});
    await once.readLedger(me);
    expect(readLedger).toHaveBeenCalledTimes(3);
  });
});
