import { useFormatter, useTranslations } from "next-intl";
import type { Notification } from "../domain/notifications";

/** An alert in words. It holds no amounts: the text is built only from its parameters. */
export function useNotificationText() {
  const t = useTranslations("Notifications");
  const format = useFormatter();
  const dateOf = (value: string | number | undefined) =>
    typeof value === "string"
      ? format.dateTime(new Date(`${value}T12:00:00Z`), {
          dateStyle: "medium",
          timeZone: "UTC",
        })
      : "";
  return (item: Pick<Notification, "type" | "params" | "lastSeenAt">) => {
    const params = {
      name: String(item.params.name ?? ""),
      date: dateOf(item.params.date),
      count: Number(item.params.count ?? 0),
    };
    const variant =
      item.type === "budget" ? `budget_${item.params.state}` : item.type;
    return {
      title: t(`title_${variant}` as "title_budget_alert", params),
      body: t(`body_${variant}` as "body_budget_alert", params),
      when: format.dateTime(new Date(item.lastSeenAt), {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
      }),
    };
  };
}
