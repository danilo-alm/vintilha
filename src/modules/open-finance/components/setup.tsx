"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LockKeyhole } from "lucide-react";
import { StateDot, type DotState } from "@/components/financial/state-dot";
import { ChoiceGrid } from "@/components/forms/choices";
import { AccountsIcon, CardsIcon, InvestmentsIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { bankName } from "../connection-texts";
import { banksToAdd, pluggyAddress } from "../read-models/connect-flow";
import type { ConnectionsView } from "../read-models/connections";
import type { ChosenBank } from "../use-connect-flow";
import { BankMark } from "./connection-words";
import { KeysForm } from "./keys-form";
import { PluggyLink } from "./pluggy-link";

const arrivals = [
  ["accounts", AccountsIcon],
  ["cards", CardsIcon],
  ["investments", InvestmentsIcon],
] as const;
const note = "text-[15px] leading-6 text-muted-foreground";
const inline =
  "font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Until the first bank is here: the three things to do, in order, and what they bring. */
export function Setup({
  view,
  onKeys,
  onKeysSaved,
  onAdd,
}: {
  view: ConnectionsView;
  onKeys: () => void;
  onKeysSaved: () => Promise<unknown>;
  /** Without a bank, the person looks for it. */
  onAdd: (bank?: ChosenBank) => void;
}) {
  const t = useTranslations("Connections");
  const { keys } = view;
  const banks = banksToAdd(view, "");
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="p-5 sm:p-6">
        <ol aria-label={t("setup")}>
          <Stage state={keys ? "done" : "today"} title={t("setupBanks")}>
            {keys ? (
              <p className={note}>
                {t.rich("setupMissing", {
                  link: (chunks) => (
                    <a
                      href={pluggyAddress}
                      target="_blank"
                      rel="noreferrer"
                      className={inline}
                    >
                      {chunks}
                    </a>
                  ),
                })}
              </p>
            ) : (
              <>
                <p className={cn(note, "mb-3")}>{t("setupBanksNote")}</p>
                <PluggyLink />
              </>
            )}
          </Stage>
          <Stage
            state={keys ? "done" : "plan"}
            title={t(keys ? "keysKept" : "pasteKeys")}
          >
            {keys ? (
              <p className={note}>
                {t("clientIdEndsIn", { end: keys.hint })}{" "}
                <button type="button" className={inline} onClick={onKeys}>
                  {t("change")}
                </button>
              </p>
            ) : (
              <>
                <p className={cn(note, "mb-3.5")}>{t("pasteKeysNote")}</p>
                <KeysForm onSaved={onKeysSaved} />
              </>
            )}
          </Stage>
          <Stage
            state={keys ? "today" : "plan"}
            title={t("setupAdd")}
            quiet={!keys}
            last
          >
            {keys ? (
              <>
                <p className={cn(note, "mb-3.5")}>{t("setupChoose")}</p>
                <div className="@container">
                  <ChoiceGrid
                    label={t("whichBank")}
                    searchable={false}
                    paired
                    choices={banks.map((item) => ({
                      value: item.id,
                      label: bankName({ catalogId: item.id, name: item.name }),
                      mark: <BankMark catalogId={item.id} />,
                    }))}
                    onChoose={(id) => {
                      const { name } = banks.find((item) => item.id === id)!;
                      onAdd({ catalogId: id, name });
                    }}
                  />
                </div>
                <Button
                  variant="outline"
                  className="mt-3"
                  aria-haspopup="dialog"
                  onClick={() => onAdd()}
                >
                  {t("otherBank")}
                </Button>
              </>
            ) : (
              <p className={note}>{t("setupAddNote")}</p>
            )}
          </Stage>
        </ol>
      </Card>
      <Card className="p-5">
        <h2 className="text-[17px] leading-6 font-semibold">{t("arrives")}</h2>
        <ul className="mt-1 mb-3 divide-y divide-divider">
          {arrivals.map(([kind, Icon]) => (
            <li key={kind} className="flex min-h-14.5 items-center gap-3 py-2">
              <Icon
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
              <span>
                <span className="block text-[15px] leading-5 font-medium">
                  {t(`arrives_${kind}`)}
                </span>
                <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
                  {t(`arrivesNote_${kind}`)}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="flex gap-3 rounded-lg bg-background px-3.5 py-3 text-[15px] leading-[1.35rem]">
          <LockKeyhole
            aria-hidden="true"
            className="size-5 shrink-0 text-muted-foreground"
          />
          {t("onlyReads")}
        </p>
        <p className={cn(note, "mt-3.5")}>
          {t.rich("withoutPluggy", {
            link: (chunks) => (
              <Link href="/app/imports/new" className={inline}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      </Card>
    </div>
  );
}

function Stage({
  state,
  title,
  quiet = false,
  last = false,
  children,
}: {
  state: DotState;
  title: string;
  /** Its turn has not come. */
  quiet?: boolean;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      aria-current={state === "today" ? "step" : undefined}
      className={cn("relative flex gap-3.5 sm:gap-4", !last && "pb-6")}
    >
      {!last && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute start-[5px] top-4 -bottom-1.5 w-0.5",
            state === "done" ? "bg-trail" : "trail-dotted-y",
          )}
        />
      )}
      <StateDot state={state} size={12} className="relative mt-1.5" />
      <div className="min-w-0 flex-1">
        <h2
          className={cn(
            "text-[17px] leading-6 font-semibold",
            quiet && "text-muted-foreground",
          )}
        >
          {title}
        </h2>
        {children}
      </div>
    </li>
  );
}
