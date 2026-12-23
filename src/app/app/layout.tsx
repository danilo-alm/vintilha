import type { ReactNode } from "react";
import { privatePage } from "@/entrypoints/application";
import { PersistentWorkspaceShell } from "@/components/layout/persistent-workspace-shell";
import { PrivateQueryProvider } from "@/lib/private-query-client";
import { EmptySpaceProvider } from "@/lib/empty-space";
import { ServiceAvailabilityProvider } from "@/lib/service-availability";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { notifications, external, accounts, cookie, tenantId } =
    await privatePage();
  // Convenience only: if the count fails the bell has no number and the page still opens.
  // The same for the shape of the first loading: without an answer it draws the usual list.
  const [unread, services, empty] = await Promise.all([
    notifications.unread(cookie).catch(() => null),
    external.status(cookie).catch(() => null),
    accounts.list(cookie).then(
      (list) => list.length === 0,
      () => false,
    ),
  ]);
  return (
    <PrivateQueryProvider key={tenantId} scope={tenantId}>
      <ServiceAvailabilityProvider value={services}>
        <EmptySpaceProvider value={empty}>
          <PersistentWorkspaceShell unread={unread}>
            {children}
          </PersistentWorkspaceShell>
        </EmptySpaceProvider>
      </ServiceAvailabilityProvider>
    </PrivateQueryProvider>
  );
}
