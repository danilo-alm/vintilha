export type ProductScreen =
  | "overview-private"
  | "overview"
  | "accounts"
  | "card-detail"
  | "budgets"
  | "review"
  | "goals"
  | "investments";

/**
 * Which native capture answers each screen range:
 * - `window`: the desktop capture from 1024 px, tablet and phone captures below.
 * - `panel`: narrower desktop columns stay legible with the tablet capture.
 * - `phone`: the phone capture at every width, for the hero's device.
 */
export type ProductImageLayout = "window" | "panel" | "phone";

const desktop = { width: 1280, height: 800 };
const tablet = { width: 768, height: 1024 };
const phone = { width: 390, height: 844 };

/**
 * Public captures from an isolated, entirely fictional tenant. They are served
 * untouched: the Next image optimizer would recompress lossless screenshots and
 * soften their text, so this is a plain `<picture>` with explicit candidates.
 *
 * `sizes` describes the width the `<img>` really renders on desktop. It decides
 * between the 1x and 2x files, so an understated value blurs Retina screens;
 * `tests/e2e/public-home.test.ts` measures the outcome.
 */
export function ProductImage({
  screen,
  locale,
  alt,
  sizes,
  layout = "window",
  eager = false,
}: {
  screen: ProductScreen;
  locale: string;
  alt: string;
  sizes: string;
  layout?: ProductImageLayout;
  eager?: boolean;
}) {
  const language = locale === "en" ? "en" : "pt-BR";
  return (
    <>
      {(["light", "dark"] as const).map((theme) => {
        const base = `/product/${screen}-${language}-${theme}`;
        const phoneFile = `${base}-mobile.webp`;
        const tabletFile = `${base}-tablet.webp`;
        const fallback =
          layout === "window"
            ? {
                src: `${base}-1280.webp`,
                srcSet: `${base}-1280.webp 1280w, ${base}.webp 2560w`,
                ...desktop,
              }
            : layout === "panel"
              ? { src: tabletFile, srcSet: `${tabletFile} 1536w`, ...tablet }
              : { src: phoneFile, srcSet: `${phoneFile} 1170w`, ...phone };
        return (
          <picture
            key={theme}
            className={
              theme === "light" ? "block dark:hidden" : "hidden dark:block"
            }
          >
            {layout !== "phone" && (
              <source
                media="(max-width: 639px)"
                srcSet={`${phoneFile} 1170w`}
                sizes="100vw"
                {...phone}
              />
            )}
            {layout === "window" && (
              <source
                media="(max-width: 1023px)"
                srcSet={`${tabletFile} 1536w`}
                sizes="100vw"
                {...tablet}
              />
            )}
            {/* Only the eager hero asks for priority; web.dev: never lazy-load the LCP image. */}
            <img
              {...fallback}
              sizes={sizes}
              alt={alt}
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : undefined}
              decoding={eager ? "sync" : "async"}
            />
          </picture>
        );
      })}
    </>
  );
}
