import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, isLocale, localeCookie } from "./config";
import { getMessagesForLocale } from "./messages";

export default getRequestConfig(async () => {
  const saved = (await cookies()).get(localeCookie)?.value;
  const locale = isLocale(saved) ? saved : defaultLocale;
  return {
    locale,
    messages: getMessagesForLocale(locale),
    timeZone: "America/Maceio",
  };
});
