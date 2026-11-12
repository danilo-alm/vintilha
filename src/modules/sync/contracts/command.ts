/**
 * What a shared command receives besides the state and the validated input. The caller provides
 * the clock and new ids: the server from its runtime, the app from the device.
 */
export interface CommandContext {
  /** Business day in America/Sao_Paulo (YYYY-MM-DD). */
  today: string;
  /** ISO instant, only for timestamps. */
  now: string;
  /** New entity ids. */
  newId: () => string;
}
