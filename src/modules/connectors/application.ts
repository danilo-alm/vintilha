import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { Connectors, ProductConnectorId } from "./ports";

/**
 * Entry point of every feature that depends on a provider. Each action checks authorization, then
 * asks the port. Open Finance consent/import operations use the dedicated application service;
 * these legacy token endpoints remain closed. Screens read `status()` to identify configuration.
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
    const [openFinance, marketData] = await Promise.all([
      this.connectors.openFinance.status(),
      this.connectors.marketData.status(),
    ]);
    return {
      "open-finance": openFinance.available,
      "market-data": marketData.available,
    };
  }
  /** Legacy endpoint stays closed; consent creation requires the explicit v2 journey. */
  async connectAccount(session: string | undefined) {
    await this.guard(session);
    throw new ApplicationFailure("serviceUnavailable");
  }
  async connections(session: string | undefined) {
    await this.guard(session);
    throw new ApplicationFailure("serviceUnavailable");
  }
}
