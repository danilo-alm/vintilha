import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** First letters of the first and last names. Decorative: the name is always beside it. */
export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => (word ? Array.from(word)[0] : ""))
    .join("");
  return letters.toLocaleUpperCase();
}

export function AccountAvatar({
  name,
  size = "md",
  muted = false,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  muted?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        muted
          ? "bg-subtle text-muted-foreground"
          : "bg-primary-soft text-primary",
        size === "sm" && "size-8 text-[11px]",
        size === "md" && "size-9 text-xs",
        size === "lg" && "size-14 text-lg",
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** A state only appears when it asks for attention: an account with none of them is simply active. */
export function AccountBadges({
  blocked,
  mustChangePassword,
}: {
  blocked: boolean;
  mustChangePassword: boolean;
}) {
  const t = useTranslations("Administration");
  return (
    <>
      {blocked && (
        <Badge tone="danger">
          <ShieldOff aria-hidden="true" />
          {t("blocked")}
        </Badge>
      )}
      {mustChangePassword && (
        <Badge tone="warning">
          <KeyRound aria-hidden="true" />
          {t("passwordPendingShort")}
        </Badge>
      )}
    </>
  );
}

export function MfaBadge({ enabled }: { enabled: boolean }) {
  const t = useTranslations("Administration");
  return enabled ? (
    <Badge tone="success">
      <ShieldCheck aria-hidden="true" />
      {t("mfaOn")}
    </Badge>
  ) : (
    <Badge>{t("mfaOff")}</Badge>
  );
}

/** One account in a short list: the whole row leads to its detail. */
export function PersonRow({
  id,
  name,
  email,
  blocked = false,
  trailing,
}: {
  id: string;
  name: string;
  email: string;
  blocked?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <Link
      href={`/admin/users/${id}`}
      className="group flex min-h-14 items-center gap-2.5 px-4 py-2 transition-colors hover:bg-subtle/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <AccountAvatar name={name} size="sm" muted={blocked} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] leading-5 font-medium group-hover:underline">
          {name}
        </span>
        <span className="block truncate text-xs leading-4 text-muted-foreground">
          {email}
        </span>
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
    </Link>
  );
}
