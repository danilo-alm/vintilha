"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

/** One-click mutation (skip, link, complete…). Refreshes the page data on success. */
export function ActionButton({
  endpoint,
  method = "PATCH",
  body,
  label,
  variant = "ghost",
  reviewHref,
}: {
  endpoint: string;
  method?: "POST" | "PATCH" | "PUT";
  body: unknown;
  label: string;
  variant?: "default" | "outline" | "ghost" | "text" | "soft";
  reviewHref: string;
}) {
  const router = useRouter();
  const { pending, error, send } = useMutation();
  return (
    <span className="inline-flex flex-col gap-2">
      <Button
        variant={variant}
        size="sm"
        disabled={pending}
        aria-busy={pending}
        onClick={async () => {
          if (await send(endpoint, method, body)) router.refresh();
        }}
      >
        {label}
      </Button>
      <MutationError error={error} reviewHref={reviewHref} />
    </span>
  );
}
