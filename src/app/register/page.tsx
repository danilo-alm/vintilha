import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { registrationOpen } from "@/bootstrap/runtime-config";
import { publicHomeDestination } from "@/entrypoints/public-home";
import { AccessScreen } from "@/modules/access/components/access-screen";
import { RegisterForm } from "@/modules/access/components/register-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("IdentityFlow");
  return { title: t("registerTitle") };
}

export default async function RegisterPage() {
  const destination = await publicHomeDestination();
  if (destination !== "/login" || !registrationOpen(process.env))
    redirect(destination);
  const t = await getTranslations("IdentityFlow");
  return (
    <AccessScreen
      title={t("registerTitle")}
      context="next"
      intro={
        <>
          {t("haveAccount")}{" "}
          <Link
            href="/login"
            className="font-medium text-primary underline underline-offset-2"
          >
            {t("login")}
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AccessScreen>
  );
}
