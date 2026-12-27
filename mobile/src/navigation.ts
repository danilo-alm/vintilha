import type { Href } from "expo-router";

/**
 * The read models and the notifications speak in addresses of the web (`/app/cards/x?invoice=y`).
 * The app's routes have the same paths without `/app`, so one rule turns one into the other.
 */
export function appPath(address: string): Href {
  const path = address.replace(/^\/app(?=\/|\?|$)/, "");
  // The first page of the web has a name of its own; here it is the first tab.
  if (/^\/overview(?=\?|$)/.test(path)) return "/";
  // Forms have a page on the web and a sheet here.
  if (/\/(new|edit)(?=\?|$)/.test(path) && !path.startsWith("/sheet"))
    return `/sheet${path}` as Href;
  return (path.startsWith("/") ? path : `/${path}`) as Href;
}
