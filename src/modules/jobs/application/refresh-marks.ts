/** Recomputed at least this often, for what passes with the clock and not with a change. */
export const markLifetimeMs = 60 * 60_000;

interface Mark {
  cursor: number;
  day: string;
  at: number;
}

/**
 * Remembers, in this process only, the change-log position a space was last computed at. Nothing
 * changed and same day: the answer would be the same, so the work is skipped. A restart, a
 * failure or a change made meanwhile always computes again.
 */
export class RefreshMarks {
  private readonly marks = new Map<string, Mark>();
  constructor(
    private readonly clock: { now(): number; today(): string },
    private readonly lifetimeMs = markLifetimeMs,
  ) {}
  /** `compute` answers what it wrote itself, so its own changes do not ask for another run. */
  async run(
    key: string,
    position: () => Promise<number>,
    compute: () => Promise<{ cursor: number | null; changes: number }>,
  ): Promise<"skipped" | "computed"> {
    // Both are taken before computing: anything later than them asks for the next run.
    const now = this.clock.now();
    const day = this.clock.today();
    const before = await position();
    const mark = this.marks.get(key);
    if (
      mark?.cursor === before &&
      mark.day === day &&
      now - mark.at < this.lifetimeMs
    )
      return "skipped";
    this.marks.delete(key);
    const wrote = await compute();
    const own =
      wrote.cursor !== null && wrote.cursor - wrote.changes === before;
    this.marks.set(key, { cursor: own ? wrote.cursor! : before, day, at: now });
    // Oldest first, so spaces that are gone do not pile up.
    for (const [other, { at }] of this.marks) {
      if (now - at < this.lifetimeMs) break;
      this.marks.delete(other);
    }
    return "computed";
  }
}
