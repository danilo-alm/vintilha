import type { publicHomeDestination } from "@/entrypoints/public-home";

type Destination = Awaited<ReturnType<typeof publicHomeDestination>>;

export interface EntryActions {
  /** The one button repeated down the page. */
  primary: {
    href: Destination | "/register";
    label: "createAccount" | "signIn" | "openWorkspace";
  };
  /** Whether to offer signing in beside it, for who already has an account. */
  signIn: boolean;
  /** Sign-up exists but is closed: the page says so instead of only omitting it. */
  closed: boolean;
}

/** What the public page offers: a workspace to who is signed in, an account only while sign-up is open. */
export function entryActions(
  destination: Destination,
  registrationOpen: boolean,
): EntryActions {
  if (destination !== "/login")
    return {
      primary: { href: destination, label: "openWorkspace" },
      signIn: false,
      closed: false,
    };
  return registrationOpen
    ? {
        primary: { href: "/register", label: "createAccount" },
        signIn: true,
        closed: false,
      }
    : {
        primary: { href: "/login", label: "signIn" },
        signIn: false,
        closed: true,
      };
}
