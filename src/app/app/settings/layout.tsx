import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import { SettingsTabs } from "@/modules/settings/components/settings-tabs";
import Api from "./api/loading";
import General from "./loading";

/** The strip stays while its pages change; each one also has what a finger shows of it coming in. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <AreaPreviews
      value={{
        "/app/settings": <General />,
        "/app/settings/api": <Api />,
      }}
    >
      <SettingsTabs />
      {children}
    </AreaPreviews>
  );
}
