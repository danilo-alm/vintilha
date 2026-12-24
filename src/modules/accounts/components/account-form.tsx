"use client";

import type { AccountView } from "../domain/account";
import { AccountCreate } from "./account-create";
import { AccountEdit } from "./account-edit";

/** Creating asks where the money is and shows the account ready; editing changes one datum at a time. */
export function AccountForm({
  account,
  basePath,
  apiPath,
}: {
  account?: AccountView;
  basePath: string;
  apiPath: string;
}) {
  return account ? (
    <AccountEdit account={account} basePath={basePath} apiPath={apiPath} />
  ) : (
    <AccountCreate basePath={basePath} apiPath={apiPath} />
  );
}
