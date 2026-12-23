"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Check,
  CircleDot,
  FileDown,
  FileWarning,
  ListChecks,
  SearchCheck,
  TrendingDown,
} from "lucide-react";
import {
  AccountsIcon,
  AgendaIcon,
  BalanceIcon,
  type IconComponent,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";
import { useNotificationUnreadCount } from "./unread-count-context";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import type { NotificationType } from "../domain/notifications";

export interface NotificationView {
  id: string;
  type: NotificationType;
  severity: "info" | "warning";
  title: string;
  body: string;
  when: string;
  href: string;
  read: boolean;
}
const icons: Record<NotificationType, IconComponent> = {
  "due-soon": AgendaIcon,
  budget: AccountsIcon,
  "projected-shortfall": TrendingDown,
  "suspicious-charge": SearchCheck,
  "review-pending": ListChecks,
  "import-incomplete": FileWarning,
  "balance-difference": BalanceIcon,
  "report-pdf-ready": FileDown,
};
const review = "/app/notifications";

function syncUnreadCount(
  response: unknown,
  setUnreadCount: ReturnType<typeof useNotificationUnreadCount>,
) {
  if (
    typeof response === "object" &&
    response !== null &&
    "unread" in response &&
    typeof response.unread === "number" &&
    Number.isInteger(response.unread) &&
    response.unread >= 0
  )
    setUnreadCount?.(response.unread);
}

export function MarkAllRead() {
  const t = useTranslations("Notifications");
  const router = useRouter();
  const setUnreadCount = useNotificationUnreadCount();
  const { pending, error, send } = useMutation();
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        aria-busy={pending}
        onClick={async () => {
          const result = await send("/api/notifications/read", "POST", {});
          if (result) {
            syncUnreadCount(result, setUnreadCount);
            router.refresh();
          }
        }}
      >
        <Check aria-hidden="true" />
        {t("markAll")}
      </Button>
      <MutationError error={error} reviewHref={review} />
    </>
  );
}

/** The whole card opens the alert; marking as read without leaving is its one extra action. */
export function NotificationCard({ item }: { item: NotificationView }) {
  const t = useTranslations("Notifications");
  const router = useRouter();
  const setUnreadCount = useNotificationUnreadCount();
  const { pending, error, send } = useMutation();
  return (
    <Card
      className={cn(
        "group relative flex h-full min-w-0 items-start gap-2.5 p-3 transition-colors hover:border-primary/35 hover:bg-subtle/30 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-primary",
        item.read && "bg-transparent",
      )}
    >
      <IconTile
        icon={icons[item.type]}
        tone={
          item.read
            ? "neutral"
            : item.severity === "warning"
              ? "warning"
              : "primary"
        }
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {!item.read && (
            <CircleDot
              aria-hidden="true"
              className="size-3 shrink-0 text-primary"
            />
          )}
          <Link
            href={item.href}
            title={item.title}
            onClick={() => {
              // Opening counts as reading; navigation does not wait for it.
              if (!item.read)
                void fetch("/api/notifications/read", {
                  method: "POST",
                  keepalive: true,
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ ids: [item.id] }),
                })
                  .then(async (response) => {
                    if (response.ok) {
                      syncUnreadCount(await response.json(), setUnreadCount);
                      router.refresh();
                    }
                  })
                  .catch(() => undefined);
            }}
            className={cn(
              "min-w-0 truncate text-[13px] leading-5 after:absolute after:inset-0 after:rounded-xl hover:underline",
              item.read ? "font-medium" : "font-semibold",
            )}
          >
            {!item.read && (
              <span className="sr-only">{t("unreadLabel")}: </span>
            )}
            {item.title}
          </Link>
        </div>
        <p
          className="mt-0.5 truncate text-xs leading-4 text-muted-foreground"
          title={item.body}
        >
          {item.body}
        </p>
        <p className="text-xs leading-4 text-muted-foreground">{item.when}</p>
        <MutationError error={error} reviewHref={review} />
      </div>
      {!item.read && (
        <Button
          variant="ghost"
          size="icon"
          className="relative z-10 -my-1 -me-1"
          disabled={pending}
          aria-busy={pending}
          aria-label={t("markOne", { title: item.title })}
          title={t("markOneShort")}
          onClick={async () => {
            const result = await send("/api/notifications/read", "POST", {
              ids: [item.id],
            });
            if (result) {
              syncUnreadCount(result, setUnreadCount);
              router.refresh();
            }
          }}
        >
          <Check aria-hidden="true" />
        </Button>
      )}
    </Card>
  );
}
