import type { CSSProperties } from "react";
import Image from "next/image";
import { BankIcon, type IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";

export function institutionStyle(
  accent?: string,
  secondaryAccent?: string,
): CSSProperties {
  return {
    "--institution-accent": accent,
    "--institution-secondary": secondaryAccent,
  } as CSSProperties;
}

const markPixels = { xs: 20, sm: 32, md: 36 } as const;

/**
 * The institution's unaltered logo on a fixed white plate, so dark logos stay
 * visible in the dark theme. Without a validated logo: neutral icon plus a color stripe.
 */
export function InstitutionMark({
  accent,
  secondaryAccent,
  logo,
  icon: Icon = BankIcon,
  size = "md",
}: {
  accent?: string;
  secondaryAccent?: string;
  logo?: string;
  /** What the item is, when there is no logo to show. */
  icon?: IconComponent;
  size?: "xs" | "sm" | "md";
}) {
  if (logo) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden border border-divider bg-white",
          size === "xs" && "size-5 rounded-md p-px",
          size === "sm" && "size-8 rounded-lg p-0.5",
          size === "md" && "size-9 rounded-lg p-0.5",
        )}
      >
        <Image
          src={logo}
          alt=""
          width={markPixels[size]}
          height={markPixels[size]}
          unoptimized
          className="size-full object-contain"
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden bg-subtle",
        size === "xs" && "size-5 rounded-md",
        size === "sm" && "size-8 rounded-lg",
        size === "md" && "size-9 rounded-lg",
      )}
      style={institutionStyle(accent, secondaryAccent)}
    >
      <Icon
        className={cn(
          "text-muted-foreground",
          size === "xs" ? "size-3.5" : "size-[18px]",
        )}
      />
      {accent && (
        <span
          className={cn(
            "institution-stripe absolute inset-x-0 bottom-0",
            size === "xs" ? "h-0.5" : "h-[3px]",
          )}
        />
      )}
    </span>
  );
}

/** The name stays permanently visible so identity never depends on the mark or its color. */
export function InstitutionIdentity({
  name,
  detail,
  accent,
  secondaryAccent,
  logo,
  icon,
  compact = false,
}: {
  name: string;
  detail?: string;
  accent?: string;
  secondaryAccent?: string;
  logo?: string;
  icon?: IconComponent;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <InstitutionMark
        accent={accent}
        secondaryAccent={secondaryAccent}
        logo={logo}
        icon={icon}
        size={compact ? "sm" : "md"}
      />
      <div className="min-w-0">
        <p
          className={cn(
            "text-[13px] leading-5 font-medium",
            compact && "truncate whitespace-nowrap",
          )}
          title={compact ? name : undefined}
        >
          {name}
        </p>
        {detail && (
          <p
            className={cn(
              "text-xs leading-4 text-muted-foreground",
              compact && "truncate whitespace-nowrap",
            )}
            title={compact ? detail : undefined}
          >
            {detail}
          </p>
        )}
      </div>
    </div>
  );
}
