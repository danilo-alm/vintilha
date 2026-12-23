import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { colors } from "@/design/tokens";
import { visualPrivacyCookie } from "@/lib/visual-privacy";
import { Providers } from "./providers";
import "./globals.css";

// next/font downloads at build time and self-hosts: no request reaches Google at runtime.
const plex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-plex",
});

/** `cover` exposes the safe-area insets that the bottom navigation and the drawer respect. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: colors.light.card },
    { media: "(prefers-color-scheme: dark)", color: colors.dark.card },
  ],
};

// The product name is invariant across languages; keep the title in the initial head.
export const metadata: Metadata = {
  title: "Vintilha",
  robots: { index: false, follow: false },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const initialHidden =
    (await cookies()).get(visualPrivacyCookie)?.value === "hidden";
  return (
    <html
      lang={locale}
      dir="ltr"
      className={plex.variable}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body>
        <NextIntlClientProvider>
          <Providers initialHidden={initialHidden}>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
