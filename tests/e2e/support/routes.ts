import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const appDirectory = join(process.cwd(), "src/app");
function walk(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const toRoute = (file: string) =>
  `/${relative(appDirectory, file).split(sep).slice(0, -1).join("/")}`
    .split("/")
    // Route groups do not appear in the URL.
    .filter((part) => !/^\(.*\)$/u.test(part))
    .join("/") || "/";

/** Every page in src/app, in its declared form (`/app/accounts/[id]`). */
export const pageRoutes = () =>
  walk(appDirectory)
    .filter((file) => file.endsWith("/page.tsx"))
    .map(toRoute)
    .sort();
/** Every handler in src/app/api, in its declared form. */
export const apiRoutes = () =>
  walk(appDirectory)
    .filter((file) => file.endsWith("/route.ts"))
    .map(toRoute)
    .sort();

const placeholder = "00000000-0000-4000-8000-000000000000";
/** A concrete URL that makes the server load the route, whatever the answer it gives. */
export const concrete = (route: string) =>
  route
    .replace(/\[\.\.\.[^\]]+\]/gu, "get-session")
    .replace(/\[[^\]]+\]/gu, placeholder);
