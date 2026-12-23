"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguageMenu, ThemeMenu } from "@/components/layout/app-shell";
import { BrandLogo } from "@/components/ui/brand-logo";
import { cn } from "@/lib/utils";

/** Minimal top bar for the signed-out screens, in night blue: brand, language and theme. */
export function LoginBar({ className }: { className?: string }) {
  const common = useTranslations("Common");
  return (
    <header className="night shrink-0 bg-card">
      <div
        className={cn(
          "flex h-16 items-center justify-between gap-2 px-3 sm:px-6",
          className,
        )}
      >
        <Link
          href="/"
          aria-label={common("brand")}
          className="-ml-1 flex min-h-11 items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <BrandLogo night />
        </Link>
        <div className="flex items-center gap-1">
          <LanguageMenu compact />
          <ThemeMenu />
        </div>
      </div>
    </header>
  );
}
