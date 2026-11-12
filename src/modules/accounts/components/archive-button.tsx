"use client";
import { useHydrated } from "@/lib/use-hydrated";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useMutation } from "@/modules/transactions/components/mutation";
import type { AccountView } from "../domain/account";

export function ArchiveButton({
  account,
  basePath,
  apiPath,
}: {
  account: AccountView;
  basePath: string;
  apiPath: string;
}) {
  const t = useTranslations("PersistentAccounts");
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  // The shared mutation invalidates every cached screen that shows this account.
  const failed =
    error === null
      ? null
      : error === "conflict" || error === "unauthenticated"
        ? error
        : "unavailable";
  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        disabled={!ready || pending}
        aria-busy={pending}
        onClick={() =>
          send(`${apiPath}/accounts/${account.id}`, "PATCH", {
            action: "archive",
            version: account.version,
            archived: !account.archived,
          })
        }
      >
        {t(pending ? "saving" : account.archived ? "restore" : "archive")}
      </Button>
      {failed && (
        <p role="alert" className="mt-3 max-w-lg text-sm text-danger">
          {t(failed)}{" "}
          <Link
            href={
              failed === "unauthenticated"
                ? basePath === "/app"
                  ? "/login"
                  : "/login"
                : `${basePath}/accounts/${account.id}`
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
