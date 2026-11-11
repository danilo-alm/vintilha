import { AccountDetailClient } from "@/modules/accounts/components/account-detail-client";
import {
  normalizeAccountView,
  type AccountView,
} from "@/modules/transactions/presentation/account-history";

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const view: AccountView = normalizeAccountView(query.view);
  return <AccountDetailClient id={id} view={view} />;
}
