import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Notice } from "./notice";

/**
 * Expected state of actions that depend on external services that are unconfigured or not implemented.
 * Never use it for values (see D-37). No "use client": both work in Server and Client Components.
 *
 * - `<ServiceUnavailableNotice service="open-finance" className? />` is a quiet note for a section
 *   whose whole content depends on the service.
 * - `<ServiceUnavailableAction service="market-data" label="Atualizar" icon={<RefreshCw aria-hidden="true" />}
 *   size?="default"|"sm" className? />` is the visible button: it stays focusable, does nothing and
 *   explains itself with a visible caption, so touch users do not depend on hover.
 */
export type ExternalService = "market-data" | "open-finance";

export function ServiceUnavailableNotice({
  service,
  className,
}: {
  service: ExternalService;
  className?: string;
}) {
  const t = useTranslations("Shared");
  return (
    <Notice
      role="note"
      title={t("serviceUnavailable")}
      className={cn("bg-subtle text-muted-foreground", className)}
    >
      {t(`serviceDetail_${service}`)}
    </Notice>
  );
}

export function ServiceUnavailableAction({
  service,
  label,
  icon,
  size = "default",
  className,
}: {
  service: ExternalService;
  label: string;
  /** Decorative: pass the element with `aria-hidden="true"`. */
  icon?: ReactNode;
  size?: "default" | "sm";
  className?: string;
}) {
  const t = useTranslations("Shared");
  const hint = useId();
  return (
    <span
      className={cn(
        "inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5",
        className,
      )}
    >
      <Button
        variant="outline"
        size={size}
        aria-disabled="true"
        aria-describedby={hint}
        className="max-w-full cursor-not-allowed border-divider bg-subtle text-start whitespace-normal text-muted-foreground hover:bg-subtle"
      >
        {icon}
        {label}
      </Button>
      <span id={hint} className="text-xs leading-4 text-muted-foreground">
        {t("serviceUnavailable")}
        <span className="sr-only">. {t(`serviceDetail_${service}`)}</span>
      </span>
    </span>
  );
}
