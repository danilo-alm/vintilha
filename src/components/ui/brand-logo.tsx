import Image from "next/image";
import { cn } from "@/lib/utils";

/** Original symbol and outlined wordmark, arranged for compact navigation. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Vintilha"
      className={cn("inline-block w-28 shrink-0 align-middle", className)}
    >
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
    </span>
  );
}
