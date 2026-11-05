import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { Connectors, ProductConnectorId } from "./ports";

/**
 * Entry point of every feature that depends on a provider. Each action checks authorization, then
 * asks the port; while no adapter exists it fails with `serviceUnavailable` and the interface shows
 * the notice. Screens read `status()` to disable the actions up front.
 */
export class ExternalServices {
  constructor(
    private readonly access: IdentityAccess,
    private readonly accounts: AccountRepository,
    private readonly connectors: Connectors,
  ) {}
  private async guard(session: string | undefined) {
    return this.access.authorize(session, "accounts:read");
  }
  async status(
    session: string | undefined,
  ): Promise<Record<ProductConnectorId, boolean>> {
    await this.guard(session);
    const [openFinance, marketData, ai] = await Promise.all([
      this.connectors.openFinance.status(),
      this.connectors.marketData.status(),
      this.connectors.ai.status(),
    ]);
    return {
      "open-finance": openFinance.available,
      "market-data": marketData.available,
      ai: ai.available,
    };
  }
  async connectAccount(session: string | undefined) {
    const context = await this.guard(session);
    return this.connectors.openFinance.createConnectToken(context.tenantId);
  }
  async connections(session: string | undefined) {
    const context = await this.guard(session);
    return this.connectors.openFinance.listItems(context.tenantId);
  }
  async sync(session: string | undefined, itemExternalId: string) {
    const context = await this.guard(session);
    return this.connectors.openFinance.requestSync(
      context.tenantId,
      itemExternalId,
    );
  }
  async refreshQuotes(session: string | undefined, tickers: readonly string[]) {
    await this.guard(session);
    if (!tickers.length) throw new ApplicationFailure("invalid");
    return this.connectors.marketData.quotes(tickers);
  }
  async suggestCategories(
    session: string | undefined,
    items: Parameters<Connectors["ai"]["suggestCategories"]>[0],
    categories: Parameters<Connectors["ai"]["suggestCategories"]>[1],
  ) {
    await this.guard(session);
    return this.connectors.ai.suggestCategories(items, categories);
  }
  async ask(session: string | undefined, question: string) {
    await this.guard(session);
    if (!question.trim() || question.length > 1000)
      throw new ApplicationFailure("invalid");
    return this.connectors.ai.answer(question, []);
  }
  async insights(session: string | undefined) {
    await this.guard(session);
    return this.connectors.ai.insights([]);
  }
  async aiUsage(session: string | undefined) {
    await this.guard(session);
    return this.connectors.ai.usage();
  }
}
