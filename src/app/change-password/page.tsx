import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { identityPage } from "@/entrypoints/identity";
import { destination } from "@/modules/administration/application/administration";
import { LoginBar } from "@/modules/access/components/login-bar";
import { LogoutButton } from "@/modules/access/components/logout-button";
import { ChangePasswordForm } from "@/modules/access/components/change-password-form";
import { Card } from "@/components/ui/card";
export default async function ChangePasswordPage() {
  const { account } = await identityPage();
  if (!account.mustChangePassword) redirect(destination(account));
  const t = await getTranslations("PasswordChange");
  return (
    <>
      <LoginBar />
      <main id="main" className="mx-auto max-w-md px-4 py-10">
        <Card className="p-5 sm:p-6">
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t("description")}
          </p>
          <ChangePasswordForm />
          <div className="mt-3">
            <LogoutButton />
          </div>
        </Card>
      </main>
    </>
  );
}
