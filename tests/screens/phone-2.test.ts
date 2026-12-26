import { it } from "vitest";
import { setupBrowser } from "../e2e/support/harness";
import { capturePhone } from "./capture";

setupBrowser();
it("captures part 3 of the pages", () => capturePhone(2), 300_000);
