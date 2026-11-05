import { z } from "zod";

/**
 * The only messages the application can send. A caller chooses a template and its parameters, never
 * a subject or a body, so free text, links or financial values cannot enter by accident. Add a
 * template here, with a schema for its parameters, when a product flow is authorized to use it.
 */
export const emailTemplates = {
  /** Operator's delivery test. Generic text with no parameter. */
  diagnostic: { params: z.object({}).strict() },
} as const;
export type EmailTemplateId = keyof typeof emailTemplates;
const templateIds = Object.keys(emailTemplates) as [
  EmailTemplateId,
  ...EmailTemplateId[],
];
export const emailLocales = ["pt-BR", "en"] as const;
export type EmailLocale = (typeof emailLocales)[number];

const contentShape = {
  template: z.enum(templateIds),
  locale: z.enum(emailLocales),
  to: z
    .object({
      address: z.email().max(254),
      // Header-safe. The provider limits names to 70 characters; its adapter drops longer ones.
      name: z
        .string()
        .max(200)
        .regex(/^[^\r\n]*$/u)
        .nullable()
        .optional()
        .transform((name) => name?.trim() || null),
    })
    .strict(),
  params: z.record(z.string(), z.unknown()),
};
const withKnownParams = (
  value: { template: EmailTemplateId; params: unknown },
  context: z.RefinementCtx,
) => {
  if (!emailTemplates[value.template].params.safeParse(value.params).success)
    context.addIssue({ code: "custom", path: ["params"] });
};
/** What stays sealed in the outbox until delivery. */
export const emailContent = z
  .object(contentShape)
  .strict()
  .superRefine(withKnownParams);
export type EmailContent = z.infer<typeof emailContent>;
export const emailRequest = z
  .object({
    ...contentShape,
    // The same key in one space yields one message. Stored only as a hash.
    idempotencyKey: z.string().trim().min(1).max(200),
  })
  .strict()
  .superRefine(withKnownParams);
export type EmailRequest = z.input<typeof emailRequest>;

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}
export type EmailRenderer = (content: EmailContent) => RenderedEmail;

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function renderEmail(
  locale: EmailLocale,
  copy: { subject: string; heading: string; body: string },
): RenderedEmail {
  return {
    subject: copy.subject,
    text: `${copy.heading}\n\n${copy.body}\n`,
    html: `<!doctype html><html lang="${locale}"><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2933;line-height:1.5"><h1 style="font-size:18px">${escapeHtml(copy.heading)}</h1><p>${escapeHtml(copy.body)}</p></body></html>`,
  };
}
