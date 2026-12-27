import { useCallback, useMemo, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEntityStore } from "@/lib/private-query-client";
import {
  financeRequest,
  useConnections,
} from "@/modules/open-finance/finance-request";
import { api } from "~/session/api";
import { useSession } from "~/session/session";

export function useFinanceRequest() {
  const client = useQueryClient();
  const entities = useEntityStore();
  const { expired } = useSession();
  return useMemo(
    () =>
      financeRequest(api, client, {
        entities,
        async onRefused(response) {
          const failure = await response.json().catch(() => null);
          expired(response.status, failure?.error);
        },
      }),
    [client, entities, expired],
  );
}

/** The connections, read again on the way back from a sheet that may have changed them. */
export function useConnectionsPage() {
  const request = useFinanceRequest();
  const page = useConnections(request);
  const { reload } = page;
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else void reload();
    }, [reload]),
  );
  return { ...page, request };
}
