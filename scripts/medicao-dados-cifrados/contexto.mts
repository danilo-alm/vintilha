import { readFile } from "node:fs/promises";
import { abrir, type Ambiente } from "./ambiente.mjs";

/** Processo filho: roda um caso e informa o pico de memória que o sistema registrou. */
export async function privateContextOf(argument: string) {
  const [path, index, scenario] = argument.split("|") as [
    string,
    string,
    string,
  ];
  const ambiente = JSON.parse(await readFile(path, "utf8")) as Ambiente;
  const person = ambiente.people[Number(index)]!;
  const { snapshot, create, home } = await import("./medir-operacoes.mjs");
  const app = await abrir(ambiente);
  await snapshot(app, person, ["accounts.accounts"]);
  const mb = (value: number) => Math.round(value / 1e5) / 10;
  if (scenario === "inicio") await snapshot(app, person, home);
  if (scenario === "criar") await create(app, person);
  if (scenario === "criar5")
    await Promise.all([1, 2, 3, 4, 5].map((n) => create(app, person, n)));
  // maxRSS vem em kilobytes.
  const peak = process.resourceUsage().maxRSS * 1024;
  await app.close();
  console.log(JSON.stringify({ picoMB: mb(peak) }));
}
