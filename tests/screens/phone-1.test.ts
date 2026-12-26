import { it } from "vitest";
import { setupBrowser } from "../e2e/support/harness";
import { capturePhone } from "./capture";

setupBrowser();
it("captures part 2 of the pages", () => capturePhone(1), 300_000);
