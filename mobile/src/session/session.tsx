import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EntityStore } from "@/lib/entity-store";
import {
  EntityStoreProvider,
  entityPreloadDelayMs,
  entitySyncIntervalMs,
} from "@/lib/private-query-client";
import {
  syncCollections,
  type SyncCollection,
} from "@/modules/sync/contracts/collections";
import {
  eraseLocalCopy,
  readLocalCopy,
  writeLocalCopy,
} from "~/data/local-copy";
import { syncReader } from "~/data/reader";
import { eraseReceiptFiles } from "~/entries/receipt-files";
import { api, forgetSession, hasSession, postJson } from "./api";

type Status = "out" | "in" | "password";
const SessionContext = createContext<{
  status: Status;
  /** After the server accepted the sign-in: opens the space of the person. */
  enter: () => Promise<"ok" | "password" | "admin" | "failed">;
  leave: () => Promise<void>;
  /** The server refused the session in the middle of something. */
  expired: (status: number, code?: string | null) => boolean;
} | null>(null);

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("SessionProvider required");
  return session;
}

const pageOf = (destination: unknown) =>
  destination === "/app"
    ? ("ok" as const)
    : destination === "/change-password"
      ? ("password" as const)
      : ("admin" as const);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(hasSession() ? "in" : "out");
  /** Each sign-in has its own store, so nothing of a person reaches the next. */
  const [turn, setTurn] = useState(0);
  // What an app closed in the middle of sending or opening a receipt left behind.
  useEffect(eraseReceiptFiles, []);
  const drop = useCallback(async () => {
    eraseLocalCopy();
    eraseReceiptFiles();
    await forgetSession();
    setTurn((value) => value + 1);
    setStatus("out");
  }, []);
  const expired = useCallback(
    (code: number, reason?: string | null) => {
      if (
        code !== 401 &&
        !(code === 403 && reason === "passwordChangeRequired")
      )
        return false;
      void drop();
      return true;
    },
    [drop],
  );
  const value = useMemo(
    () => ({
      status,
      async enter() {
        const response = await api("/api/access/destination");
        if (!response.ok) return "failed" as const;
        const page = pageOf((await response.json()).destination);
        if (page === "ok") {
          eraseLocalCopy();
          setTurn((now) => now + 1);
          setStatus("in");
        } else await forgetSession();
        return page;
      },
      async leave() {
        await postJson("/api/auth/sign-out", {}).catch(() => null);
        await drop();
      },
      expired,
    }),
    [status, drop, expired],
  );
  return (
    <SessionContext.Provider value={value}>
      <DataProvider key={turn} active={status === "in"} onRefused={expired}>
        {children}
      </DataProvider>
    </SessionContext.Provider>
  );
}

function DataProvider({
  active,
  onRefused,
  children,
}: {
  active: boolean;
  onRefused: (status: number, code?: string | null) => boolean;
  children: ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, gcTime: 15 * 60_000, retry: false },
        },
      }),
  );
  const [store] = useState(
    () =>
      new EntityStore(
        (error) => onRefused(error.status, error.code),
        syncReader((path) => api(path), active ? readLocalCopy() : null),
      ),
  );
  useEffect(() => {
    if (!active) return;
    const catchUp = () => {
      if (AppState.currentState === "active") void store.catchUp();
    };
    const timer = setInterval(catchUp, entitySyncIntervalMs);
    // The first screen asks for what it needs; the rest comes right after, for the other areas.
    const preload = setTimeout(() => {
      void store
        .ensure(Object.keys(syncCollections) as SyncCollection[])
        .then(catchUp)
        .catch(() => undefined);
    }, entityPreloadDelayMs);
    let writing: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      clearTimeout(writing);
      writing = setTimeout(() => writeLocalCopy(store.getState()), 800);
    };
    const stop = store.subscribe(save);
    const state = AppState.addEventListener("change", catchUp);
    return () => {
      clearInterval(timer);
      clearTimeout(preload);
      clearTimeout(writing);
      stop();
      state.remove();
      client.clear();
      store.clear();
    };
  }, [active, client, store]);
  return (
    <QueryClientProvider client={client}>
      <EntityStoreProvider value={store}>{children}</EntityStoreProvider>
    </QueryClientProvider>
  );
}
