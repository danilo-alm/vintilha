import type { ReactNode } from "react";
import { identityPage } from "@/entrypoints/identity";
import { AdminShell } from "@/modules/administration/components/admin-shell";
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await identityPage(true);
  return <AdminShell>{children}</AdminShell>;
}
