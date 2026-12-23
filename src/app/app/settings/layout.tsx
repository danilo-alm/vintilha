import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import Api from "./api/loading";
import General from "./loading";

/** What each page of the area shows while a finger brings it in. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <AreaPreviews
      value={{
        "/app/settings": <General />,
        "/app/settings/api": <Api />,
      }}
    >
      {children}
    </AreaPreviews>
  );
}
