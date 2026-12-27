import { getRandomBytes } from "expo-crypto";
import { Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { deleteDatabaseSync, openDatabaseSync } from "expo-sqlite";
import type { EntityState } from "@/modules/sync/read-models/entity-state";
import type { SyncCollection } from "@/modules/sync/contracts/collections";
import type { SyncEntity } from "@/modules/sync/contracts/protocol";

/**
 * The copy of the entities on this device, so that the app opens with the last known values and
 * without a connection (D-55). It is a SQLCipher database whose key stays in the Keychain or
 * Keystore of this device. It lives in the cache folder, which no backup includes, and is rebuilt
 * from the server whenever it is missing or cannot be opened.
 */
const file = "entities.db";
const folder = Paths.cache.uri.replace(/^file:\/\//, "");
/** Changes when the shape of an entity does; a copy of another version is discarded. */
const version = 1;

const keyName = "vintilha.local-key";
const keyOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
/** 256 random bits in hexadecimal, created with the first copy. */
function localKey() {
  const known = SecureStore.getItem(keyName, keyOptions);
  if (known && /^[0-9a-f]{64}$/.test(known)) return known;
  const key = [...getRandomBytes(32)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  SecureStore.setItem(keyName, key, keyOptions);
  return key;
}

type Database = ReturnType<typeof openDatabaseSync>;
let open: Database | null = null;
function connect() {
  const db = openDatabaseSync(file, undefined, folder);
  try {
    // The key comes before anything else; as a raw key it is not derived again.
    db.execSync(`PRAGMA key = "x'${localKey()}'"`);
    // Without SQLCipher in the build the key would be ignored and the file, readable.
    if (!db.getFirstSync("PRAGMA cipher_version"))
      throw new Error("SQLCipher missing from this build");
    db.execSync("PRAGMA busy_timeout = 2000");
    const current = db.getFirstSync<{ user_version: number }>(
      "PRAGMA user_version",
    );
    db.execSync("PRAGMA journal_mode = WAL");
    if (current?.user_version !== version)
      db.execSync(
        `DROP TABLE IF EXISTS copies;
         CREATE TABLE copies (name TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL);
         PRAGMA user_version = ${version};`,
      );
    return db;
  } catch (error) {
    db.closeSync();
    throw error;
  }
}
function database() {
  if (open) return open;
  try {
    open = connect();
  } catch {
    // Another key or a damaged file: the server has the original.
    deleteDatabaseSync(file, folder);
    open = connect();
  }
  return open;
}

export interface LocalCopy {
  cursor: number;
  collections: Partial<Record<SyncCollection, SyncEntity[]>>;
}

export function readLocalCopy(): LocalCopy | null {
  try {
    const rows = database().getAllSync<{ name: string; body: string }>(
      "SELECT name, body FROM copies",
    );
    const cursor = rows.find((row) => row.name === "cursor");
    if (!cursor) return null;
    return {
      cursor: Number(cursor.body),
      collections: Object.fromEntries(
        rows
          .filter((row) => row !== cursor)
          .map((row) => [row.name, JSON.parse(row.body)]),
      ),
    };
  } catch {
    return null;
  }
}

let saved: Partial<Record<SyncCollection, ReadonlyMap<string, SyncEntity>>> =
  {};

/**
 * Writes only the collections that changed since the last time, together with the cursor. A failure
 * (a full disk, for instance) keeps the previous copy whole, and the next change tries again.
 */
export function writeLocalCopy(state: EntityState) {
  if (state.cursor === null) return;
  try {
    write(state);
  } catch (error) {
    console.warn("Local copy not written", error);
  }
}
function write(state: EntityState) {
  const db = database();
  db.withTransactionSync(() => {
    const put = (name: string, revision: number, body: string) =>
      db.runSync(
        "INSERT OR REPLACE INTO copies (name, revision, body) VALUES (?, ?, ?)",
        name,
        revision,
        body,
      );
    for (const [name, list] of Object.entries(state.collections) as [
      SyncCollection,
      ReadonlyMap<string, SyncEntity>,
    ][])
      if (saved[name] !== list)
        put(
          name,
          state.revisions[name] ?? 0,
          JSON.stringify([...list.values()]),
        );
    put("cursor", 0, String(state.cursor));
  });
  saved = state.collections;
}

/** Signing out leaves nothing behind, not even the key. */
export function eraseLocalCopy() {
  saved = {};
  void SecureStore.deleteItemAsync(keyName, keyOptions);
  try {
    open?.closeSync();
    open = null;
    deleteDatabaseSync(file, folder);
  } catch {
    // Never created.
  }
}
