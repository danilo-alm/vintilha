import { useRef, useState } from "react";
import * as Haptics from "expo-haptics";
import { useQueryClient } from "@tanstack/react-query";
import { confirmWrite } from "@/lib/confirmed-write";
import { useEntityStore } from "@/lib/private-query-client";
import {
  createOnce,
  failureOf,
  type MutationFailure,
  type SendWrite,
} from "@/lib/private-write";
import { api } from "~/session/api";
import { useSession } from "~/session/session";

/**
 * Sends a write and applies the confirmed change to every screen. Returns the answer, or null with
 * `error` set. `create` gives the item its own id, so that sending it again never duplicates it.
 */
export function useWrite() {
  const client = useQueryClient();
  const entities = useEntityStore();
  const { expired } = useSession();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MutationFailure | null>(null);
  const send: SendWrite = async (url, method, body, headers, recover) => {
    if (lock.current) return null;
    lock.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await api(url, {
        method,
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const recovered = await recover?.(response.clone());
        if (recovered) {
          await confirmWrite(client, undefined, entities);
          return recovered;
        }
        const failure = await response.json().catch(() => null);
        expired(response.status, failure?.error);
        setError(failureOf(response.status));
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return null;
      }
      const result = await response.json();
      await confirmWrite(client, result?.sync, entities);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return result;
    } catch {
      setError("unavailable");
      return null;
    } finally {
      lock.current = false;
      setPending(false);
    }
  };
  return {
    pending,
    error,
    send,
    create: (url: string, body: unknown, id: string) =>
      createOnce(entities, send, url, body, id),
  };
}
