"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  answerLines,
  FixedLine,
  InputLine,
  MenuLine,
} from "@/components/forms/answer-lines";
import { useFormDraft } from "@/components/forms/use-form-draft";
import { institutionOptions } from "@/components/financial/institution-choices";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { FormFooter } from "@/components/ui/form-footer";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import { currencyName } from "@/modules/currencies/components/format";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { accountTypes, type AccountView } from "../domain/account";
import {
  accountDetailsOf,
  accountProblems,
  answersOfAccount,
  otherPlace,
} from "../read-models/account-answers";

/** Everything the account says about itself, changed and saved at once. */
export function AccountEdit({
  account,
  basePath,
  apiPath,
}: {
  account: AccountView;
  basePath: string;
  apiPath: string;
}) {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const {
    values: answers,
    change,
    finish,
  } = useFormDraft(`account-${account.id}`, answersOfAccount(account));
  const [refused, setRefused] = useState(false);
  const details = accountDetailsOf(answers, "");
  const problems = refused ? accountProblems(details) : [];
  const href = `${basePath}/accounts/${account.id}`;
  const save = async (form: HTMLFormElement) => {
    if (accountProblems(details).length) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const saved = await send(`${apiPath}/accounts/${account.id}`, "PATCH", {
      action: "edit",
      version: account.version,
      details,
    });
    if (!saved) return;
    finish();
    if (dialog) dialog.complete(t("saved"));
    else notify(t("saved"));
    if (!dialog?.preserveRoute) (dialog?.leave ?? router.push)(href);
    router.refresh();
  };
  return (
    <form
      noValidate
      className="@container"
      onSubmit={(event) => {
        event.preventDefault();
        void save(event.currentTarget);
      }}
    >
      <fieldset
        disabled={!ready || pending}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
      >
        <legend className="sr-only">{t("edit")}</legend>
        <Field
          label={t("nameLine")}
          error={problems.includes("nickname") && t("nicknameError")}
        >
          <Input
            autoComplete="off"
            maxLength={80}
            value={answers.nickname}
            onChange={(event) => change({ nickname: event.target.value })}
          />
        </Field>
        <ul className={answerLines}>
          <MenuLine
            name="place"
            label={t("bankLine")}
            options={[
              { value: otherPlace, label: t("noInstitution") },
              ...institutionOptions(),
            ]}
            value={answers.place}
            onChoose={(place) => change({ place })}
          />
          <MenuLine
            name="type"
            label={t("typeLine")}
            options={accountTypes.map((type) => ({
              value: type,
              label: t(type),
            }))}
            value={answers.type}
            onChoose={(type) => change({ type })}
          />
          <FixedLine label={extras("currency")}>
            {currencyName(answers.currency, locale)}
          </FixedLine>
          <InputLine
            label={t("endingLine")}
            help={extras("identifierHint")}
            placeholder={t("noEnding")}
            maxLength={8}
            value={answers.maskedIdentifier}
            error={
              problems.includes("maskedIdentifier") && extras("identifierError")
            }
            onChange={(event) =>
              change({ maskedIdentifier: event.target.value })
            }
          />
        </ul>
        <p className="-mt-2 text-[13px] leading-[1.125rem] text-muted-foreground">
          {t("currencyKept")}
        </p>
        <Switch
          label={t("favorite")}
          note={t("favoriteNote")}
          checked={answers.favorite}
          onChange={(favorite) => change({ favorite })}
        />
      </fieldset>
      <div className="mt-3 empty:hidden">
        <MutationError error={error} reviewHref={href} />
      </div>
      <FormFooter>
        <Button
          type="submit"
          className="max-sm:grow"
          disabled={!ready || pending}
          aria-busy={pending}
        >
          {t(pending ? "saving" : "save")}
        </Button>
      </FormFooter>
    </form>
  );
}
