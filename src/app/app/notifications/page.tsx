import { NotificationsPageClient } from "@/modules/notifications/components/notifications-page-client";
import Loading from "./loading";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { filter } = await searchParams;
  return <NotificationsPageClient filter={filter} skeleton={<Loading />} />;
}
