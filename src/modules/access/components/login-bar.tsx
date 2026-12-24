"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguageMenu, ThemeMenu } from "@/components/layout/app-shell";
import {
  publicBar,
  publicEdges,
  publicLogo,
} from "@/components/layout/public-edges";
import { BrandLogo } from "@/components/ui/brand-logo";
import { cn } from "@/lib/utils";

/** Minimal top bar for the signed-out screens, in night blue: brand, language and theme. */
export function LoginBar() {
  const common = useTranslations("Common");
  return (
    <header className="night shrink-0 bg-card">
      <div className={cn(publicEdges, publicBar, "justify-between gap-2")}>
        <Link
          href="/"
          aria-label={common("brand")}
          className="flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <BrandLogo night className={publicLogo} />
        </Link>
        <div className="flex items-center gap-1">
          <LanguageMenu compact />
          <ThemeMenu />
        </div>
      </div>
    </header>
  );
}
