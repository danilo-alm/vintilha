import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { visualPrivacyCookie } from "@/lib/visual-privacy";
import { Providers } from "./providers";
import "./globals.css";

// next/font downloads at build time and self-hosts: no request reaches Google at runtime.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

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
      className={inter.variable}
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
