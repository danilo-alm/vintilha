"use client";
import {
  createContext,
  useContext,
  useState,
  useRef,
  type Dispatch,
  type SetStateAction,
  type ReactNode,
} from "react";
import { markReveal } from "@/lib/motion";
import { visualPrivacyCookie } from "@/lib/visual-privacy";

const PrivacyContext = createContext<{
  hidden: boolean;
  setHidden: Dispatch<SetStateAction<boolean>>;
} | null>(null);
/** Visual preference only; contains no financial data, identity or authorization. */
export function FinancialPrivacyProvider({
  children,
  initialHidden,
}: {
  children: ReactNode;
  initialHidden: boolean;
}) {
  const [hidden, setValue] = useState(initialHidden);
  const currentHidden = useRef(initialHidden);
  const setHidden: Dispatch<SetStateAction<boolean>> = (action) => {
    const next =
      typeof action === "function" ? action(currentHidden.current) : action;
    currentHidden.current = next;
    document.cookie = `${visualPrivacyCookie}=${next ? "hidden" : "visible"};Path=/;SameSite=Lax${window.location.protocol === "https:" ? ";Secure" : ""}`;
    markReveal(!next);
    setValue(next);
  };
  return (
    <PrivacyContext.Provider value={{ hidden, setHidden }}>
      {children}
    </PrivacyContext.Provider>
  );
}
export function useFinancialPrivacy() {
  const context = useContext(PrivacyContext);
  if (!context) throw new Error("FinancialPrivacyProvider required");
  return context;
}
