"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import { FinancialPrivacyProvider } from "@/components/financial/privacy-provider";
import { NavigationProgress } from "@/components/layout/navigation-progress";

export function Providers({
  children,
  initialHidden,
}: {
  children: ReactNode;
  initialHidden: boolean;
}) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="vintilha-theme"
      disableTransitionOnChange
    >
      <FinancialPrivacyProvider initialHidden={initialHidden}>
        <NavigationProgress />
        {children}
      </FinancialPrivacyProvider>
    </ThemeProvider>
  );
}
