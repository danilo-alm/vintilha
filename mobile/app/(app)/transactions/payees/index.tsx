import { Redirect } from "expo-router";

/** The web's address of the list, which here is a side of the entries area. */
export default function Payees() {
  return <Redirect href={"/transactions?view=payees" as never} />;
}
