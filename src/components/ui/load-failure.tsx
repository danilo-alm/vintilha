"use client";

import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "./button";
import { Card } from "./card";

/** The data of a page did not arrive: what happened, that nothing was lost, and the way to retry. */
export function LoadFailure({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  const t = useTranslations("Shared");
  return (
    <Card role="alert" className="grid gap-3 px-4 py-8 sm:px-6">
      <AlertCircle aria-hidden="true" className="size-7.5 text-danger" />
      <h2 className="text-xl leading-[1.625rem] font-semibold">{title}</h2>
      <p className="max-w-xl text-[15px] leading-6 text-muted-foreground">
        {t("loadFailedNote")}
      </p>
      <Button className="sm:justify-self-start" onClick={onRetry}>
        {t("retry")}
      </Button>
    </Card>
  );
}
