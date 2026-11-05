import { createTranslator } from "next-intl";
import pt from "@/messages/pt-BR.json";
import en from "@/messages/en.json";
import {
  renderEmail,
  type EmailContent,
  type RenderedEmail,
} from "@/modules/email/domain/templates";

/** Real catalogs, with the same parity checks as the interface. Runs only in the worker. */
export function formatEmail(content: EmailContent): RenderedEmail {
  const t = createTranslator({
    locale: content.locale,
    messages: content.locale === "en" ? en : pt,
    namespace: "Email.templates",
  });
  return renderEmail(content.locale, {
    subject: t(`${content.template}.subject`),
    heading: t(`${content.template}.heading`),
    body: t(`${content.template}.body`),
  });
}
