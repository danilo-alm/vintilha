import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { publicHomeDestination } from "@/entrypoints/public-home";
import { ProductImage } from "@/components/landing/product-image";
import { LoginBar } from "@/modules/access/components/login-bar";
import { LoginForm } from "@/modules/access/components/login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ passwordChanged?: string }>;
}) {
  // A request for login after successful sign-in must not ask for the same
  // credentials again. The destination still comes from server authorization.
  const destination = await publicHomeDestination();
  if (destination !== "/login") redirect(destination);
  const [t, landing, locale] = await Promise.all([
    getTranslations("IdentityFlow"),
    getTranslations("Landing"),
    getLocale(),
  ]);
  return (
    <div className="grid min-h-dvh lg:h-dvh lg:min-h-[40rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-w-0 flex-col">
        <LoginBar />
        <main
          id="main"
          className="mx-auto flex w-full max-w-[25rem] flex-1 flex-col justify-center px-4 pt-8 pb-16 sm:px-0"
        >
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            {t("title")}
          </h1>
          <p className="mt-2 text-[0.9375rem] leading-6 text-muted-foreground">
            {t("closedRegistration")}
          </p>
          {(await searchParams).passwordChanged === "1" && (
            <p
              role="status"
              className="mt-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success"
            >
              {t("passwordChanged")}
            </p>
          )}
          <LoginForm />
        </main>
      </div>
      {/* Context for wider screens only: on a phone the form is the whole job, and
          the lazy image inside `display: none` is never downloaded. */}
      <aside className="hidden min-w-0 flex-col overflow-hidden border-l border-divider bg-primary-soft pt-16 pl-12 lg:flex xl:pt-20 xl:pl-16">
        <p className="max-w-xl pr-8 text-[2rem] leading-[1.12] font-semibold tracking-tight xl:text-[2.5rem]">
          {landing("heroTitle")}{" "}
          <span className="block text-primary">{landing("heroAccent")}</span>
        </p>
        <p className="mt-3 pr-8 text-[0.8125rem] leading-5 text-muted-foreground">
          {landing("heroCaption")} {landing("fictionalCaption")}
        </p>
        {/* 768 px is the capture's native width: wider would soften its text on Retina. */}
        <div className="mt-8 min-h-0 w-full max-w-3xl flex-1 overflow-hidden rounded-tl-2xl border-t border-l border-divider bg-background shadow-[0_24px_60px_-28px_rgb(76_29_149/0.35)] [&_img]:block [&_img]:h-auto [&_img]:w-full [&_img]:max-w-none">
          <ProductImage
            screen="overview-private"
            locale={locale}
            alt=""
            sizes="768px"
            layout="panel"
          />
        </div>
      </aside>
    </div>
  );
}
