import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { PageSkeleton, SkeletonLine } from "@/components/ui/page-skeleton";
import { renderUi } from "./render";

// The same frame serves a route's `loading.tsx` and the first read of a browser screen.
it.each([
  ["pt-BR", "Aguarde…"],
  ["en", "Please wait…"],
] as const)("announces a loading screen in %s", (locale, pending) => {
  renderUi(
    <PageSkeleton>
      <SkeletonLine />
    </PageSkeleton>,
    { locale },
  );
  const status = screen.getByRole("status");
  expect(status).toHaveAttribute("data-page-skeleton");
  expect(status).toHaveTextContent(pending);
});
