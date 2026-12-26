"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormFooter } from "@/components/ui/form-footer";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  type MutationFailure,
} from "@/modules/transactions/components/mutation";

/** A whole form in one screen: its fields, what the server refused and the actions at the foot. */
export function OneScreenForm({
  legend,
  submitLabel,
  pending,
  error,
  reviewHref,
  secondary,
  onSubmit,
  children,
}: {
  /** Name of the group of fields, for a screen reader. */
  legend: string;
  submitLabel: string;
  pending: boolean;
  error: MutationFailure | null;
  reviewHref: string;
  /** What else can be done, before the main action. */
  secondary?: ReactNode;
  onSubmit: (form: HTMLFormElement) => void;
  children: ReactNode;
}) {
  const t = useTranslations("Planning");
  const ready = useHydrated();
  return (
    <form
      noValidate
      className="@container"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(event.currentTarget);
      }}
    >
      <fieldset
        disabled={!ready || pending}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4.5"
      >
        <legend className="sr-only">{legend}</legend>
        {children}
      </fieldset>
      <div className="mt-3 empty:hidden">
        <MutationError error={error} reviewHref={reviewHref} />
      </div>
      <FormFooter>
        {secondary}
        <Button
          type="submit"
          className="max-sm:grow"
          disabled={!ready || pending}
          aria-busy={pending}
        >
          {pending ? t("saving") : submitLabel}
        </Button>
      </FormFooter>
    </form>
  );
}

/** Two fields side by side where there is room. */
export const twoFields =
  "grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 gap-y-4.5 @min-[34rem]:grid-cols-2";
