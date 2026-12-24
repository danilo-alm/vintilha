/**
 * The only globals the shared layers may use besides the ECMAScript language. A future app must
 * provide them (natively or with a polyfill). Anything else fails `npm run typecheck`.
 */
declare function structuredClone<T>(value: T): T;

declare class URLSearchParams implements Iterable<[string, string]> {
  constructor(
    init?: string | URLSearchParams | Record<string, string> | string[][],
  );
  append(name: string, value: string): void;
  delete(name: string): void;
  get(name: string): string | null;
  getAll(name: string): string[];
  has(name: string): boolean;
  set(name: string, value: string): void;
  toString(): string;
  [Symbol.iterator](): IterableIterator<[string, string]>;
}
