import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import Loading from "./loading";

/** What each part of the page shows while a finger brings it in; the three share one frame. */
export default function OrganizationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AreaPreviews
      value={{
        category: <Loading />,
        tag: <Loading />,
        rules: <Loading />,
      }}
    >
      {children}
    </AreaPreviews>
  );
}
