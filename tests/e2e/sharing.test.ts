import { it } from "vitest";
import { e2e, signedIn, setupBrowser } from "./support/harness";
import { verifySharingRecords } from "./flows/sharing-records";

setupBrowser();

it("creates and pays sharing records with localized accessible responsive forms", async () => {
  const { context, page } = await signedIn();
  await page.goto(`${e2e().origin}/app`);
  await verifySharingRecords(page, context, e2e().origin);
}, 360_000);
