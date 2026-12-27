import { expect, it } from "vitest";
import { appPath } from "~/navigation";

it.each([
  ["/app/cards/x?invoice=2026-12", "/cards/x?invoice=2026-12"],
  ["/app", "/"],
  ["/app?month=2026-12", "/?month=2026-12"],
  ["/app/overview", "/"],
  ["/application", "/application"],
  ["/app/accounts/new", "/sheet/accounts/new"],
  ["/app/cards/x/edit?back=y", "/sheet/cards/x/edit?back=y"],
  ["/sheet/cards/new", "/sheet/cards/new"],
  ["/app/connections", "/connections"],
  ["/app/connections?consent=x", "/connections/x"],
  ["/app/transactions/newest", "/transactions/newest"],
])("turns %s into %s", (web, app) => expect(appPath(web)).toBe(app));
