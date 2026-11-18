import { ReviewPageClient } from "@/modules/review/components/review-page-client";
import Loading from "./loading";

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await searchParams;
  return (
    <ReviewPageClient
      requestedType={typeof type === "string" ? type : null}
      skeleton={<Loading />}
    />
  );
}
