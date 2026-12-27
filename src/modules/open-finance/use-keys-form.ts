import { useState } from "react";
import { useTranslations } from "next-intl";
import type { FinanceRequest } from "./finance-request";
import type { KeysOutcome } from "./read-models/connect-flow";

/** The pair typed here is sent once and forgotten when it is accepted. Draws nothing. */
export function useKeysForm(
  request: FinanceRequest,
  onSaved: () => void | Promise<unknown>,
) {
  const t = useTranslations("Connections");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [error, setError] = useState("");
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const clear = () => {
    setError("");
    setRefused(false);
  };
  const ready = !!clientId.trim() && !!clientSecret.trim();
  return {
    clientId,
    clientSecret,
    /** Pluggy looked at the pair and said no. */
    refused,
    error,
    busy,
    ready,
    setClientId(value: string) {
      setClientId(value);
      clear();
    },
    setClientSecret(value: string) {
      setClientSecret(value);
      clear();
    },
    async save() {
      if (!ready || busy) return;
      setBusy(true);
      clear();
      try {
        const { outcome } = await request<{ outcome: KeysOutcome }>(
          "/keys",
          "PUT",
          { clientId: clientId.trim(), clientSecret: clientSecret.trim() },
        );
        if (outcome === "refused") {
          setRefused(true);
          setError(t("keysRefused"));
        } else {
          setClientId("");
          setClientSecret("");
          await onSaved();
        }
      } catch {
        setError(t("keysNotChecked"));
      } finally {
        setBusy(false);
      }
    },
  };
}
export type KeysFormState = ReturnType<typeof useKeysForm>;
