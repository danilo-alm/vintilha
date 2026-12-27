import { useState } from "react";
import { Alert } from "react-native";
import { useTranslations } from "use-intl";
import { useWrite } from "~/data/use-write";

type Ask = {
  title: string;
  note: string;
  confirm: string;
  destructive?: boolean;
};

/** What the detail of a movement may do to it, each asked first with the system's own alert. */
export function useEntryWrites() {
  const x = useTranslations("LedgerExtras");
  const shared = useTranslations("Shared");
  const common = useTranslations("Common");
  const { send, pending, error } = useWrite();
  const [removing, setRemoving] = useState(false);
  const ask = ({ title, note, confirm, destructive }: Ask, run: () => void) =>
    Alert.alert(title, note, [
      { text: common("cancel"), style: "cancel" },
      {
        text: confirm,
        style: destructive ? "destructive" : "default",
        onPress: run,
      },
    ]);
  return {
    pending,
    error,
    /** The record is on its way out: the page has nothing to say about it. */
    removing,
    remove(
      entry: {
        id: string;
        version: number;
        reconciled: boolean;
        merged: boolean;
      },
      done: () => void,
    ) {
      const { id, version, reconciled, merged } = entry;
      ask(
        {
          title: x("deleteTitle"),
          note: [
            x("deleteNote"),
            reconciled && x("deleteReconciledNote"),
            merged && x("deleteMergedNote"),
          ]
            .filter(Boolean)
            .join("\n\n"),
          confirm: x(reconciled ? "deleteReconciledConfirm" : "deleteConfirm"),
          destructive: true,
        },
        async () => {
          setRemoving(true);
          const removed = await send(`/api/ledger/entries/${id}`, "DELETE", {
            version,
            ...(reconciled ? { confirmReconciled: true } : {}),
          });
          if (!removed) return setRemoving(false);
          done();
          // The way back that the question promised.
          Alert.alert(x("deleted"), undefined, [
            {
              text: shared("undo"),
              onPress: async () => {
                const restored = await send(
                  `/api/ledger/entries/${id}/restore`,
                  "POST",
                  { version },
                );
                Alert.alert(restored ? x("restored") : shared("undoFailed"));
              },
            },
            { text: common("closeDialog"), style: "cancel" },
          ]);
        },
      );
    },
    link(
      ends: {
        outflow: { id: string; version: number };
        inflow: { id: string; version: number };
      },
      /** The money that came in leaves the list; the page follows the record that stays. */
      done: (id: string) => void,
    ) {
      ask(
        {
          title: x("transferLinkTitle"),
          note: x("transferLinkConfirmNote"),
          confirm: x("transferLinkConfirm"),
        },
        async () => {
          const result = await send("/api/ledger/transfers", "POST", {
            outflowId: ends.outflow.id,
            inflowId: ends.inflow.id,
            outflowVersion: ends.outflow.version,
            inflowVersion: ends.inflow.version,
          });
          if (result) done(result.entry.id);
        },
      );
    },
    unlink(id: string) {
      ask(
        {
          title: x("transferUnlinkTitle"),
          note: x("transferUnlinkNote"),
          confirm: x("transferUnlinkConfirm"),
        },
        () => void send(`/api/ledger/transfers/${id}`, "DELETE", {}),
      );
    },
  };
}
