import { useFormatter, useLocale, useTranslations } from "next-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import { useRecordDay } from "@/lib/use-day-month";
import { findInstitution } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";
import type {
  ConnectionItem,
  ConnectionState,
  ConnectionsView,
  Reading,
} from "./read-models/connections";

interface NamedBank {
  catalogId: string | null;
  name: string;
}

/** The name people say when the bank is known here, or else the one the provider gives. */
export const bankName = ({ catalogId, name }: NamedBank) => {
  const known = findInstitution(catalogId ?? "");
  return known ? everydayName(known) : name;
};

export const dayInBrazil = (at: string) => todayInBrazil(new Date(at));

/** When the bank answered: "Hoje, 14:10", "Ontem, 20:05" or "18 de nov., 20:04". */
export function useReadingTime() {
  const t = useTranslations("Connections");
  const format = useFormatter();
  const recordDay = useRecordDay();
  const time = (at: string) =>
    format.dateTime(new Date(at), {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    });
  const day = (at: string) => recordDay(dayInBrazil(at));
  /** `inside`: in the middle of a sentence, "Dados até" "hoje, 14:10". */
  const moment = (at: string, inside = false) => {
    const on = dayInBrazil(at);
    const today = new Date();
    const values = { time: time(at) };
    if (on === todayInBrazil(today))
      return t(inside ? "todayInside" : "today", values);
    if (on === todayInBrazil(new Date(today.getTime() - 86_400_000)))
      return t(inside ? "yesterdayInside" : "yesterday", values);
    return t("onDay", { ...values, day: day(at) });
  };
  /** "18 de novembro": where the date is the answer of the page. */
  const wholeDay = (at: string) =>
    format.dateTime(new Date(at), {
      day: "numeric",
      month: "long",
      timeZone: "America/Sao_Paulo",
    });
  return { time, day, moment, wholeDay };
}

/** "1 conta e 1 cartão": what came from the bank, in one short line. */
export function useContents() {
  const t = useTranslations("Connections");
  const locale = useLocale();
  return (counts: ConnectionItem["counts"]) =>
    new Intl.ListFormat(locale).format(
      (["account", "card", "investment"] as const)
        .filter((kind) => counts[kind] > 0)
        .map((kind) => t(`count_${kind}`, { count: counts[kind] })),
    );
}

/** What the state means for the person, in one line. */
export function useStateLine() {
  const t = useTranslations("Connections");
  const locale = useLocale();
  const { day } = useReadingTime();
  return ({
    connection,
    state,
    behind,
    counts,
    entriesToday,
  }: ConnectionItem) => {
    const last = connection.lastConsultedAt;
    switch (state) {
      case "current":
        return !counts.account && !counts.card && last
          ? t("positionsOf", { day: day(last) })
          : t("newToday", { count: entriesToday });
      case "stopped":
        return t("missingDays", { count: behind ?? 0 });
      case "incomplete": {
        const names = connection.lastResult?.failedNames;
        return names?.length
          ? t("missingNames", {
              names: new Intl.ListFormat(locale).format(names),
            })
          : t("missingSome");
      }
      case "import":
        return t("line_import");
      case "disconnected":
        return last && connection.links.length
          ? t("historyUntil", { day: day(last) })
          : t("nothingKept");
      default:
        return t(`line_${state}`);
    }
  };
}

/** How much each state asks of the person. */
export const stateTones: Record<
  ConnectionState,
  "neutral" | "danger" | "warning"
> = {
  current: "neutral",
  reading: "neutral",
  stopped: "danger",
  authorise: "warning",
  import: "warning",
  incomplete: "warning",
  disconnected: "neutral",
};

/** What the button of the next step of a bank says. */
export function stepText(
  { step, state }: Pick<ConnectionItem, "step" | "state">,
  busy = false,
) {
  if (step === "update")
    return busy
      ? "stepReading"
      : state === "stopped"
        ? "checkAgain"
        : "updateNow";
  if (step === "connect") return "connectAgain";
  return state === "authorise" ? "checkAgain" : "bringAll";
}

/** What one reading brought, or why it brought nothing. */
export function useReadingText() {
  const t = useTranslations("Connections");
  const locale = useLocale();
  return (
    { entries, failed, failedNames }: Reading,
    /** It is the last one, and the bank waits for the person. */
    asked: boolean,
  ) =>
    !failed
      ? t("newEntries", { count: entries })
      : failedNames?.length
        ? t("missingNames", {
            names: new Intl.ListFormat(locale).format(failedNames),
          })
        : t(asked ? "askedToConfirm" : "unread");
}

/** Why no bank is read, and the way out, when the keys are missing or were refused. */
export function useKeysAlarm() {
  const t = useTranslations("Connections");
  const { day } = useReadingTime();
  return (keys: ConnectionsView["keys"]) => ({
    title: t(keys ? "refusedTitle" : "missingTitle"),
    note: keys?.refusedAt
      ? t("refusedNote", { day: day(keys.refusedAt) })
      : t("missingNote"),
    action: t(keys ? "changeKeys" : "pasteKeysAction"),
  });
}
