"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

/** Associates inferred installments, or undoes the link and restores the isolated records. */
export function InstallmentAction({
  cardId,
  chargeIds,
  groupId,
}: {
  cardId: string;
  chargeIds?: string[];
  groupId?: string;
}) {
  const t = useTranslations("CardsExtras");
  const router = useRouter();
  const { pending, error, send } = useMutation();
  const Icon = groupId ? Unlink : Link2;
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        size="sm"
        variant={groupId ? "ghost" : "outline"}
        disabled={pending}
        aria-busy={pending}
        onClick={async () => {
          const result = groupId
            ? await send(
                `/api/cards/${cardId}/installments/${groupId}`,
                "DELETE",
                {},
              )
            : await send(`/api/cards/${cardId}/installments`, "POST", {
                chargeIds,
              });
          if (result) router.refresh();
        }}
      >
        <Icon aria-hidden="true" />
        {t(groupId ? "installmentUnlink" : "installmentLink")}
      </Button>
      <MutationError error={error} reviewHref={`/app/cards/${cardId}`} />
    </div>
  );
}
