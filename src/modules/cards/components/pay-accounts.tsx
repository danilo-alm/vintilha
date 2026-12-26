import { InstitutionMark } from "@/components/financial/institution-identity";
import type { SelectOption } from "@/components/ui/select";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";

export type PayAccount = Pick<
  AccountView,
  "id" | "nickname" | "institutionId" | "type"
>;

/** The accounts a bill may leave from, each with the mark of its bank. */
export const accountOptions = (
  accounts: readonly PayAccount[],
): SelectOption[] =>
  accounts.map((account) => {
    const bank = findInstitution(account.institutionId);
    return {
      value: account.id,
      label: account.nickname,
      icon: (
        <InstitutionMark
          size="xs"
          accent={bank?.accent}
          secondaryAccent={bank?.secondaryAccent}
          logo={bank?.logo}
          icon={accountIcon(account)}
        />
      ),
    };
  });
