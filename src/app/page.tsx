import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { registrationOpen } from "@/bootstrap/runtime-config";
import { entryActions } from "@/components/landing/entry-actions";
import { LandingPage } from "@/components/landing/landing-page";
import { publicHomeDestination } from "@/entrypoints/public-home";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Landing");
  return { title: t("metaTitle"), description: t("heroDescription") };
}

export default async function Home() {
  return (
    <LandingPage
      actions={entryActions(
        await publicHomeDestination(),
        registrationOpen(process.env),
      )}
    />
  );
}
