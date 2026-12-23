"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp } from "lucide-react";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { findInstitution } from "@/modules/institutions/catalog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import type { AccountView } from "../domain/account";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

/**
 * Explicit ordering mode. Moving is by button so it works the same with keyboard, touch and screen
 * readers; the grid keeps the reading order the list will have after saving.
 */
export function AccountOrder({ accounts }: { accounts: AccountView[] }) {
  const t = useTranslations("AccountsExtras");
  const accountT = useTranslations("PersistentAccounts");
  const router = useRouter();
  const { pending, error, send } = useMutation();
  const [items, setItems] = useState(accounts);
  const [announcement, setAnnouncement] = useState("");
  // The moved row may be re-inserted in the DOM, which drops focus from its button.
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (!refocus.current) return;
    document.getElementById(refocus.current)?.focus();
    refocus.current = null;
  }, [items]);
  const changed = items.some((item, index) => item.id !== accounts[index]?.id);

  function move(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= items.length || pending) return;
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    refocus.current = `order-${item!.id}-${offset < 0 ? "up" : "down"}`;
    setItems(next);
    setAnnouncement(
      t("moved", {
        name: item!.nickname,
        position: target + 1,
        total: next.length,
      }),
    );
  }
  async function save() {
    const saved = await send(
      "/api/accounts/order",
      "PUT",
      items.map(({ id, version }) => ({ id, version })),
    );
    if (saved) {
      router.push("/app/accounts");
      router.refresh();
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <HelpPopover label={t("orderSave")}>{t("orderHint")}</HelpPopover>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/app/accounts">{accountT("cancel")}</Link>
          </Button>
          <Button
            aria-busy={pending}
            disabled={!changed || pending}
            onClick={save}
          >
            {t(pending ? "orderSaving" : "orderSave")}
          </Button>
        </div>
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <MutationError error={error} reviewHref="/app/accounts" />
      <ol
        aria-label={t("orderList")}
        className="mt-3 grid gap-3 md:grid-cols-2"
      >
        {items.map((account, index) => {
          const institution = findInstitution(account.institutionId);
          const first = index === 0;
          const last = index === items.length - 1;
          return (
            <li key={account.id} className="min-w-0">
              <Card className="flex h-full min-w-0 items-center gap-2.5 p-3">
                <span
                  aria-label={t("position", {
                    position: index + 1,
                    total: items.length,
                  })}
                  className="w-5 shrink-0 text-center text-[13px] font-semibold text-muted-foreground tabular-nums"
                >
                  {index + 1}
                </span>
                <InstitutionMark
                  size="sm"
                  accent={institution?.accent}
                  secondaryAccent={institution?.secondaryAccent}
                  logo={institution?.logo}
                  icon={accountIcon(account)}
                />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm leading-5 font-semibold [overflow-wrap:anywhere]">
                    {account.nickname}
                  </p>
                  <p className="text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                    {institution?.name ?? accountT("noInstitution")}
                    {account.maskedIdentifier
                      ? ` · ${t("identifierShort", { value: account.maskedIdentifier })}`
                      : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    id={`order-${account.id}-up`}
                    size="icon"
                    variant="outline"
                    aria-label={t("moveUp", { name: account.nickname })}
                    aria-disabled={first || pending}
                    className={first ? "cursor-not-allowed opacity-40" : ""}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    id={`order-${account.id}-down`}
                    size="icon"
                    variant="outline"
                    aria-label={t("moveDown", { name: account.nickname })}
                    aria-disabled={last || pending}
                    className={last ? "cursor-not-allowed opacity-40" : ""}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
