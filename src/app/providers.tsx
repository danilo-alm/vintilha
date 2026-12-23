"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import { FinancialPrivacyProvider } from "@/components/financial/privacy-provider";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { contrastScript, useContrast } from "@/lib/contrast";

/** Runs while the page is read, before anything is painted; React only has to leave it alone. */
function ContrastScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: contrastScript }}
    />
  );
}

export function Providers({
  children,
  initialHidden,
}: {
  children: ReactNode;
  initialHidden: boolean;
}) {
  useContrast();
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="vintilha-theme"
      disableTransitionOnChange
    >
      <ContrastScript />
      <FinancialPrivacyProvider initialHidden={initialHidden}>
        <NavigationProgress />
        {children}
      </FinancialPrivacyProvider>
    </ThemeProvider>
  );
}
