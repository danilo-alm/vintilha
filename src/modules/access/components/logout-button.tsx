"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { clearPrivateQueryCache } from "@/lib/private-query-client";
export function LogoutButton() {
  const t = useTranslations("IdentityFlow"),
    [pending, setPending] = useState(false),
    [failed, setFailed] = useState(false);
  return (
    <div>
      <Button
        variant="ghost"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setFailed(false);
          try {
            const response = await fetch("/api/auth/sign-out", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{}",
            });
            if (!response.ok) throw new Error();
            clearPrivateQueryCache();
            window.location.assign(
              new URL("/login", window.location.origin).href,
            );
          } catch {
            setFailed(true);
            setPending(false);
          }
        }}
      >
        {t("logout")}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-danger">
          {t("failure")}
        </p>
      )}
    </div>
  );
}
