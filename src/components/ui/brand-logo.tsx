import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Original symbol and outlined wordmark, arranged for compact navigation. `night` is the color
 * variation for a night surface, whatever the theme: the original violet does not reach 3:1 there.
 */
export function BrandLogo({
  className,
  night = false,
}: {
  className?: string;
  night?: boolean;
}) {
  return (
    <span
      role="img"
      data-brand=""
      aria-label="Vintilha"
      className={cn("inline-block w-28 shrink-0 align-middle", className)}
    >
      {night ? (
        <Image
          src="/branding/vintilha-horizontal-night.svg"
          alt=""
          aria-hidden="true"
          width={320}
          height={74}
          unoptimized
          loading="eager"
          className="block h-auto w-full"
        />
      ) : (
        <>
          <Image
            src="/branding/vintilha-horizontal.svg"
            alt=""
            aria-hidden="true"
            width={320}
            height={74}
            unoptimized
            loading="eager"
            className="block h-auto w-full dark:hidden"
          />
          <Image
            src="/branding/vintilha-horizontal-dark.svg"
            alt=""
            aria-hidden="true"
            width={320}
            height={74}
            unoptimized
            loading="eager"
            className="hidden h-auto w-full dark:block"
          />
        </>
      )}
    </span>
  );
}
