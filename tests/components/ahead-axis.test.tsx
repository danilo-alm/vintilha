import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { useAheadAxis } from "@/modules/planning/components/ahead-marks";
import { renderUi } from "./render";

function Axis({ until }: { until: string }) {
  const axis = useAheadAxis();
  return (
    <p>
      {axis("2026-11-10", until)
        .map(({ text }) => text)
        .join(", ")}
    </p>
  );
}

it.each([
  ["2027-01-09", "10 nov, 15 nov, 1 dez, 15 dez, 1 jan"],
  ["2027-02-08", "10 nov, 1 dez, 1 jan, 1 fev"],
  // A whole year stays covered, with no more dates than the shorter ones.
  ["2027-11-10", "10 nov, 1 mar, 1 jul"],
])("names the dates ahead up to %s", (until, dates) => {
  renderUi(<Axis until={until} />);
  expect(screen.getByText(dates)).toBeVisible();
});
