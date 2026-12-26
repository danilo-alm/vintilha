"use client";
import { useHydrated } from "@/lib/use-hydrated";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { useMutation } from "@/modules/transactions/components/mutation";
import type { AccountView } from "../domain/account";

/**
 * Archiving confirms with a way back; an archived account has the restoration as its only action.
 */
export function ArchiveButton({ account }: { account: AccountView }) {
  const t = useTranslations("PersistentAccounts");
  const shared = useTranslations("Shared");
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  // The shared mutation invalidates every cached screen that shows this account.
  const failed =
    error === null
      ? null
      : error === "conflict" || error === "unauthenticated"
        ? error
        : "unavailable";
  const change = async (version: number, archived: boolean) => {
    const answer = await send(`/api/accounts/${account.id}`, "PATCH", {
      action: "archive",
      version,
      archived,
    });
    return (answer?.account ?? null) as AccountView | null;
  };
  const toggle = async () => {
    const changed = await change(account.version, !account.archived);
    if (!changed) return;
    if (changed.archived)
      notify(t("archivedNotice"), {
        label: shared("undo"),
        run: async () => (await change(changed.version, false)) !== null,
      });
    else notify(t("restoredNotice"));
  };
  return (
    <div>
      <Button
        variant={account.archived ? "default" : "text"}
        size={account.archived ? "default" : "sm"}
        disabled={!ready || pending}
        aria-busy={pending}
        aria-label={pending || account.archived ? undefined : t("archive")}
        onClick={toggle}
      >
        {t(pending ? "saving" : account.archived ? "restore" : "archiveShort")}
      </Button>
      {failed && (
        <p
          role="alert"
          className="mt-3 max-w-lg text-sm whitespace-normal text-danger"
        >
          {t(failed)}{" "}
          <Link
            href={
              failed === "unauthenticated"
                ? "/login"
                : `/app/accounts/${account.id}`
            }
            className="underline"
          >
            {t(failed === "unauthenticated" ? "restart" : "reviewLatest")}
          </Link>
        </p>
      )}
    </div>
  );
}
