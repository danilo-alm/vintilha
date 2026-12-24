/**
 * What was typed in a flow that was closed before the end. It lives only in the memory of the tab
 * and belongs to the entity store of who is signed in (D-36): another person gets another store,
 * and signing out reloads the page, so a draft never outlives its owner.
 */
const drafts = new WeakMap<object, Map<string, unknown>>();

export const readDraft = <T>(owner: object, key: string) =>
  drafts.get(owner)?.get(key) as T | undefined;

export function keepDraft(owner: object, key: string, draft: unknown) {
  const own = drafts.get(owner) ?? new Map<string, unknown>();
  own.set(key, draft);
  drafts.set(owner, own);
}

export const dropDraft = (owner: object, key: string) => {
  drafts.get(owner)?.delete(key);
};
