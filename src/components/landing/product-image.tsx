import Image from "next/image";
import { cn } from "@/lib/utils";
import type messages from "@/messages/pt-BR.json";
import spaces from "./captures.json";

/** Screens by the name of their description in `Landing.screens`. */
export type ProductScreen = keyof typeof messages.Landing.screens;

/** Whether a screen was captured in a layout. */
export const captured = (screen: ProductScreen, size: "wide" | "phone") =>
  `${screen}-pt-BR-light-${size}` in spaces;

/**
 * A screen of the real application, captured from an entirely fictional tenant. Both themes are in
 * the page and one is hidden: a hidden image that loads lazily is never fetched, so each visitor
 * downloads one. `size` is the layout it was captured in, wide or phone, not where it is shown.
 *
 * Unoptimized: the Next image optimizer would recompress lossless screenshots and soften text.
 */
export function ProductImage({
  screen,
  size,
  locale,
  alt,
  priority = false,
  className,
}: {
  screen: ProductScreen;
  size: "wide" | "phone";
  locale: string;
  alt: string;
  /** For the first image of the page. It stays lazy, or the hidden theme would be fetched too. */
  priority?: boolean;
  className?: string;
}) {
  const language = locale === "en" ? "en" : "pt-BR";
  return (["light", "dark"] as const).map((theme) => {
    const name = `${screen}-${language}-${theme}-${size}`;
    // The space is reserved from the captured pixels, so nothing moves when the image arrives.
    const [width, height] = (
      spaces as unknown as Record<string, [number, number] | undefined>
    )[name]!;
    return (
      <Image
        key={theme}
        src={`/product/${name}.webp`}
        width={width}
        height={height}
        alt={alt}
        unoptimized
        loading="lazy"
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        className={cn(
          "h-auto w-full rounded-xl",
          theme === "light" ? "block dark:hidden" : "hidden dark:block",
          className,
        )}
      />
    );
  });
}
