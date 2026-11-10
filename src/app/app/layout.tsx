import type { ReactNode } from "react";
import { privatePage } from "@/entrypoints/application";
import { PersistentWorkspaceShell } from "@/components/layout/persistent-workspace-shell";
import { PrivateQueryProvider } from "@/lib/private-query-client";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { notifications, cookie, tenantId } = await privatePage();
  // Convenience only: if the count fails the bell has no number and the page still opens.
  const unread = await notifications.unread(cookie).catch(() => null);
  return (
    <PrivateQueryProvider key={tenantId} scope={tenantId}>
      <PersistentWorkspaceShell unread={unread}>
        {children}
      </PersistentWorkspaceShell>
    </PrivateQueryProvider>
  );
}
