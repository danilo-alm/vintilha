import { it } from "vitest";
import { e2e, signedIn, setupBrowser } from "./support/harness";
import { verifyAssistantConversation } from "./flows/assistant-conversation";

setupBrowser();

it("runs the assistant conversation with unavailable services, keyboard input and localized accessible states", async () => {
  const { context, page } = await signedIn();
  await page.goto(`${e2e().origin}/app`);
  await verifyAssistantConversation(page, context, e2e().origin);
}, 300_000);
