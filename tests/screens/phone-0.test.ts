import { it } from "vitest";
import { setupBrowser } from "../e2e/support/harness";
import { capturePhone } from "./capture";

setupBrowser();
it("captures part 1 of the pages", () => capturePhone(0), 300_000);
