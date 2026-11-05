"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, MoreHorizontal } from "lucide-react";
import { Dropdown, MenuItem } from "@/components/ui/dropdown";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

export function CardArchiveButton({
  id,
  version,
  archived,
}: {
  id: string;
  version: number;
  archived: boolean;
}) {
  const t = useTranslations("Cards");
  const x = useTranslations("CardsExtras");
  const router = useRouter();
  const { pending, error, send } = useMutation();
  return (
    <div>
      <Dropdown
        label={x("moreActions")}
        trigger={<MoreHorizontal aria-hidden="true" className="size-4" />}
        disabled={pending}
      >
        {(close) => (
          <MenuItem
            icon={<Archive aria-hidden="true" className="size-4" />}
            disabled={pending}
            onSelect={async () => {
              close();
              if (
                await send(`/api/cards/${id}`, "PATCH", {
                  action: "archive",
                  version,
                  archived: !archived,
                })
              )
                router.refresh();
            }}
          >
            {t(archived ? "restore" : "archive")}
          </MenuItem>
        )}
      </Dropdown>
      <MutationError error={error} reviewHref={`/app/cards/${id}`} />
    </div>
  );
}
