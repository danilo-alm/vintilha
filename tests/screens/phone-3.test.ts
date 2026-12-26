import { it } from "vitest";
import { setupBrowser } from "../e2e/support/harness";
import { capturePhone } from "./capture";

setupBrowser();
it("captures part 4 of the pages", () => capturePhone(3), 300_000);
