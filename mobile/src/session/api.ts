import * as SecureStore from "expo-secure-store";
import { cookieHeader, readSetCookie, type CookieJar } from "./cookies";

/** Origin of the server; every write declares it, as the web does. */
export const apiOrigin = (
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

const storageKey = "vintilha.session";
const options: SecureStore.SecureStoreOptions = {
  // Never restored on another device, and only readable while this one is unlocked.
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

let jar: CookieJar = {};
try {
  jar = JSON.parse(SecureStore.getItem(storageKey, options) ?? "{}");
} catch {
  jar = {};
}

function keep(next: CookieJar) {
  if (next === jar) return;
  jar = next;
  SecureStore.setItem(storageKey, JSON.stringify(jar), options);
}

/** Whether there is a session to try; the server decides if it still stands. */
export const hasSession = () =>
  Object.keys(jar).some((name) => name.endsWith("session_token"));

export async function forgetSession() {
  jar = {};
  await SecureStore.deleteItemAsync(storageKey, options);
}

/** A request to the product's API with the session of this device. `path` starts with `/api/`. */
export async function api(path: string, init: RequestInit = {}) {
  const cookie = cookieHeader(jar);
  const response = await fetch(`${apiOrigin}${path}`, {
    ...init,
    // The jar above is the only one: the system's own keeps nothing.
    credentials: "omit",
    cache: "no-store",
    headers: {
      ...(init.headers as Record<string, string>),
      Origin: apiOrigin,
      ...(cookie ? { Cookie: cookie } : {}),
    },
  });
  keep(readSetCookie(jar, response.headers.get("set-cookie"), Date.now()));
  return response;
}

export const postJson = (path: string, body: unknown) =>
  api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
