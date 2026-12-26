/** The first name nobody uses yet; when all are taken, the last one with a number. */
export function freeName(
  candidates: readonly string[],
  taken: readonly string[],
) {
  const used = new Set(taken.map((name) => name.trim().toLocaleLowerCase()));
  const free = (name: string) => !used.has(name.toLocaleLowerCase());
  const last = candidates.at(-1) ?? "";
  const found = candidates.find(free);
  if (found !== undefined || !last) return found ?? "";
  let number = 2;
  while (!free(`${last} ${number}`)) number += 1;
  return `${last} ${number}`;
}
