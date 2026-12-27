import { redirect } from "next/navigation";

/** The area opens on its first page; links to the area itself keep working. */
export default function Planning() {
  redirect("/app/planning/agenda");
}
