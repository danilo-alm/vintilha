"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguageMenu, ThemeMenu } from "@/components/layout/app-shell";
import { BrandLogo } from "@/components/ui/brand-logo";

/** Minimal top bar for the signed-out screen: brand, language and theme. */
export function LoginBar() {
  const common = useTranslations("Common");
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-2 px-3 sm:px-6">
      <Link
        href="/"
        aria-label={common("brand")}
        className="flex min-h-11 items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <BrandLogo />
      </Link>
      <div className="flex items-center gap-1">
        <LanguageMenu compact />
        <ThemeMenu />
      </div>
    </header>
  );
}
