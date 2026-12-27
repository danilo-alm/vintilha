import { useState } from "react";
import { useTranslations } from "next-intl";
import { isConflict, type FinanceRequest } from "./finance-request";
import { canRead, type ConnectionsView } from "./read-models/connections";

/** Reads one bank again, one at a time, and says what went wrong. Draws nothing. */
export function useBankUpdate(
  request: FinanceRequest,
  reload: () => Promise<ConnectionsView | null>,
  /** How many movements came; not called when something did not, which the page names. */
  onUpdated: (entries: number) => void,
) {
  const t = useTranslations("Connections");
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function update(id: string) {
    if (updating !== null) return;
    setUpdating(id);
    setError("");
    try {
      await request(`/${encodeURIComponent(id)}/sync`, "POST");
      const next = await reload();
      const [latest] =
        next?.connections.find((connection) => connection.id === id)
          ?.readings ?? [];
      if (latest && !latest.failed) onUpdated(latest.entries);
    } catch (failure) {
      const next = await reload();
      // Keys that stopped working have their own notice on the page.
      if (!next || canRead(next))
        setError(
          t(isConflict(failure) ? "askedToConfirmNote" : "requestError"),
        );
    } finally {
      setUpdating(null);
    }
  }
  return { updating, error, update };
}
