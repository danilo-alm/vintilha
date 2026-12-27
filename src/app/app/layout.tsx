import type { ReactNode } from "react";
import { privatePage } from "@/entrypoints/application";
import { PersistentWorkspaceShell } from "@/components/layout/persistent-workspace-shell";
import { PrivateQueryProvider } from "@/lib/private-query-client";
import { EmptySpaceProvider } from "@/lib/empty-space";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { notifications, accounts, cookie, tenantId } = await privatePage();
  // Convenience only: if the count fails the bell has no number and the page still opens.
  // The same for the shape of the first loading: without an answer it draws the usual list.
  const [unread, empty] = await Promise.all([
    notifications.unread(cookie).catch(() => null),
    accounts.list(cookie).then(
      (list) => list.length === 0,
      () => false,
    ),
  ]);
  return (
    <PrivateQueryProvider key={tenantId} scope={tenantId}>
      <EmptySpaceProvider value={empty}>
        <PersistentWorkspaceShell unread={unread}>
          {children}
        </PersistentWorkspaceShell>
      </EmptySpaceProvider>
    </PrivateQueryProvider>
  );
}
