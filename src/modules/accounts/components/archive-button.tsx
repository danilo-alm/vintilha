"use client";
import { useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";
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
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<
    "conflict" | "unauthenticated" | "unavailable" | null
  >(null);
  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        disabled={!ready || pending}
        aria-busy={pending}
        onClick={async () => {
          setPending(true);
          setFailed(null);
          try {
            const response = await fetch(`${apiPath}/accounts/${account.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "archive",
                version: account.version,
                archived: !account.archived,
              }),
            });
            if (!response.ok) {
              setFailed(
                response.status === 409
                  ? "conflict"
                  : response.status === 401
                    ? "unauthenticated"
                    : "unavailable",
              );
              setPending(false);
              return;
            }
            window.location.reload();
          } catch {
            setFailed("unavailable");
            setPending(false);
          }
        }}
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
