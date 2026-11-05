"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowLeftRight, ChevronRight, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormDialog, useFormDialog } from "@/components/ui/form-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { SplitForm, type LinkableEntry } from "./split-form";
import { ObligationForm } from "./obligation-form";

type Props = { today: string; people: string[]; entries: LinkableEntry[] };
type RecordKind = "split" | "obligation";

function RecordFields({
  kind,
  onChange,
  onReset,
  ...props
}: Props & {
  kind: RecordKind | null;
  onChange: (kind: RecordKind | null) => void;
  onReset: () => void;
}) {
  const t = useTranslations("Sharing");
  const dialog = useFormDialog();
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef<RecordKind>("split");
  const returningToChoices = useRef(false);
  const [visited, setVisited] = useState<RecordKind[]>([]);

  // Forms stay mounted while choosing a different type, and unmount with this dialog on close.
  useEffect(() => onReset, [onReset]);
  useEffect(() => {
    if (!kind) {
      if (returningToChoices.current) {
        root.current
          ?.querySelector<HTMLElement>(
            `[data-record-choice="${previous.current}"]`,
          )
          ?.focus({ preventScroll: true });
        returningToChoices.current = false;
      }
      return;
    }
    const target = root.current?.querySelector<HTMLElement>(
      `[data-record-form="${kind}"] [data-step-focus]`,
    );
    target?.focus({ preventScroll: true });
    previous.current = kind;
    returningToChoices.current = true;
    root.current?.parentElement?.scrollTo({ top: 0 });
  }, [kind]);

  return (
    <div ref={root}>
      <div hidden={kind !== null}>
        <div className="flex flex-col gap-2.5">
          {(["split", "obligation"] as const).map((value) => (
            <Button
              key={value}
              variant="outline"
              data-record-choice={value}
              onClick={() => {
                setVisited((items) =>
                  items.includes(value) ? items : [...items, value],
                );
                onChange(value);
              }}
              className="min-h-16 w-full justify-start gap-3 rounded-xl px-3 py-3 text-start whitespace-normal"
            >
              <IconTile
                icon={value === "split" ? Users : ArrowLeftRight}
                tone={value === "split" ? "sky" : "primary"}
                size="sm"
              />
              <span className="min-w-0 flex-1 leading-5">
                {t(value === "split" ? "splitType" : "obligationType")}
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-foreground"
              />
            </Button>
          ))}
        </div>
      </div>
      <div hidden={kind === null}>
        <Button
          variant="ghost"
          size="sm"
          className="-ms-2.5 mb-3"
          disabled={dialog?.pending}
          onClick={() => onChange(null)}
        >
          <ArrowLeft aria-hidden="true" />
          {t("changeType")}
        </Button>
        <div hidden={kind !== "split"} data-record-form="split">
          {visited.includes("split") && <SplitForm {...props} />}
        </div>
        <div hidden={kind !== "obligation"} data-record-form="obligation">
          {visited.includes("obligation") && (
            <ObligationForm today={props.today} people={props.people} />
          )}
        </div>
      </div>
    </div>
  );
}

export function NewRecordAction(props: Props) {
  const t = useTranslations("Sharing");
  const [kind, setKind] = useState<RecordKind | null>(null);
  const reset = useCallback(() => setKind(null), []);
  return (
    <FormDialog
      title={t(
        kind === "split"
          ? "splitType"
          : kind === "obligation"
            ? "createObligation"
            : "new",
      )}
      description={
        kind
          ? t(kind === "split" ? "newNote" : "obligationNote")
          : t("chooseTypeHelp")
      }
      triggerLabel={t("new")}
      size={kind === "split" ? "lg" : "md"}
    >
      <RecordFields {...props} kind={kind} onChange={setKind} onReset={reset} />
    </FormDialog>
  );
}
