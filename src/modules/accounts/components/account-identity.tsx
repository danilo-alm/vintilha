import { useTranslations } from "next-intl";
import { InstitutionIdentity } from "@/components/financial/institution-identity";
import { findInstitution } from "@/modules/institutions/catalog";
import type { AccountView } from "../domain/account";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";
export function AccountIdentity({
  account,
  compact = false,
}: {
  account: AccountView;
  compact?: boolean;
}) {
  const t = useTranslations("AccountFlow");
  const institution = findInstitution(account.institutionId);
  return (
    <InstitutionIdentity
      name={institution?.name ?? t("noInstitution")}
      detail={t(account.type)}
      accent={institution?.accent}
      secondaryAccent={institution?.secondaryAccent}
      logo={institution?.logo}
      icon={accountIcon(account)}
      compact={compact}
    />
  );
}
