import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import spaces from "./captures.json";

export type ProductScreen =
  "free" | "month" | "invoices" | "budgets" | "goals" | "net-worth";

const density = { wide: 2, phone: 3 } as const;

/** The space the image takes at the size it was captured, in CSS pixels. */
function space(
  screen: ProductScreen,
  language: "pt-BR" | "en",
  theme: "light" | "dark",
  size: keyof typeof density,
) {
  const [width, height] = (
    spaces as unknown as Record<string, [number, number]>
  )[`${screen}-${language}-${theme}-${size}`]!;
  return {
    width: Math.round(width / density[size]),
    height: Math.round(height / density[size]),
  };
}

/**
 * One component of the real application, captured from an entirely fictional tenant at the width the
 * page shows it: the text keeps the product's own size, and phones get the phone's layout instead of
 * a shrunken desktop. The captured corners and gaps are the page's own background, and a card
 * stands out by its surface alone (D-61). The edge only shows with more contrast, like a card's.
 *
 * Served untouched: the Next image optimizer would recompress lossless screenshots and soften text.
 */
export function ProductCrop({
  screen,
  locale,
  alt,
  className,
}: {
  screen: ProductScreen;
  locale: string;
  alt: string;
  className?: string;
}) {
  const language = locale === "en" ? "en" : "pt-BR";
  return (
    <div className={cn("min-w-0", className)}>
      {(["light", "dark"] as const).map((theme) => {
        const wide = space(screen, language, theme, "wide");
        const base = `/product/${screen}-${language}-${theme}`;
        return (
          <picture
            key={theme}
            className={
              theme === "light" ? "block dark:hidden" : "hidden dark:block"
            }
          >
            <source
              media="(max-width: 639px)"
              srcSet={`${base}-phone.webp`}
              {...space(screen, language, theme, "phone")}
            />
            <img
              src={`${base}-wide.webp`}
              {...wide}
              alt={alt}
              loading="lazy"
              decoding="async"
              // Never wider than it was captured: some components are half a row wide.
              style={{ "--natural": `${wide.width}px` } as CSSProperties}
              className="h-auto w-full max-w-[30rem] rounded-xl outline outline-outline sm:max-w-[var(--natural)]"
            />
          </picture>
        );
      })}
    </div>
  );
}
