import type { ReactNode } from "react";
import { privatePage } from "@/entrypoints/application";
import { PersistentWorkspaceShell } from "@/components/layout/persistent-workspace-shell";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { notifications, cookie } = await privatePage();
  // Convenience only: if the count fails the bell has no number and the page still opens.
  const unread = await notifications.unread(cookie).catch(() => null);
  return (
    <PersistentWorkspaceShell unread={unread}>
      {children}
    </PersistentWorkspaceShell>
  );
}
