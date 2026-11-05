"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The checks run on the server for each request, so asking again is reloading the page's data. */
export function RecheckButton() {
  const t = useTranslations("Administration"),
    router = useRouter(),
    [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      aria-busy={pending}
      disabled={pending}
      onClick={() => start(() => router.refresh())}
    >
      {pending ? (
        <LoaderCircle
          aria-hidden="true"
          className="animate-spin motion-reduce:animate-none"
        />
      ) : (
        <RefreshCw aria-hidden="true" />
      )}
      {t(pending ? "rechecking" : "recheck")}
    </Button>
  );
}
