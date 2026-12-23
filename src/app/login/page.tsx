import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { registrationOpen } from "@/bootstrap/runtime-config";
import { publicHomeDestination } from "@/entrypoints/public-home";
import { AccessScreen } from "@/modules/access/components/access-screen";
import { LoginForm } from "@/modules/access/components/login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("IdentityFlow");
  return { title: t("title") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ passwordChanged?: string }>;
}) {
  // A request for login after successful sign-in must not ask for the same
  // credentials again. The destination still comes from server authorization.
  const destination = await publicHomeDestination();
  if (destination !== "/login") redirect(destination);
  const t = await getTranslations("IdentityFlow");
  return (
    <AccessScreen
      title={t("title")}
      context="sum"
      intro={
        registrationOpen(process.env) ? (
          <>
            {t("noAccount")}{" "}
            <Link
              href="/register"
              className="font-medium text-primary underline underline-offset-2"
            >
              {t("goRegister")}
            </Link>
          </>
        ) : (
          t("closedRegistration")
        )
      }
    >
      {(await searchParams).passwordChanged === "1" && (
        <p
          role="status"
          className="mt-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success"
        >
          {t("passwordChanged")}
        </p>
      )}
      <LoginForm />
    </AccessScreen>
  );
}
