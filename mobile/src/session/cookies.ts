/** Cookies of the session, kept by the app and not by the system, so that signing out erases them. */
export type CookieJar = Record<string, string>;

/**
 * Applies a `Set-Cookie` answer. React Native joins several cookies with commas, and a date inside
 * `Expires` has one too, so a new cookie only starts where a name and `=` follow the comma.
 */
export function readSetCookie(
  jar: CookieJar,
  header: string | null,
  now: number,
): CookieJar {
  if (!header) return jar;
  const next = { ...jar };
  for (const cookie of header.split(/,(?=\s*[^;,=\s]+=)/)) {
    const [pair = "", ...attributes] = cookie.split(";");
    const at = pair.indexOf("=");
    if (at < 1) continue;
    const name = pair.slice(0, at).trim();
    const value = pair.slice(at + 1).trim();
    const read = (key: string) =>
      attributes
        .map((attribute) => attribute.trim())
        .find((attribute) => attribute.toLowerCase().startsWith(`${key}=`))
        ?.slice(key.length + 1);
    const age = read("max-age");
    const expires = read("expires");
    const gone =
      !value ||
      (age !== undefined
        ? Number(age) <= 0
        : expires !== undefined && Date.parse(expires) <= now);
    if (gone) delete next[name];
    else next[name] = value;
  }
  return next;
}

export const cookieHeader = (jar: CookieJar) =>
  Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
