import { describe, expect, it } from "vitest";
import { composeImage } from "../../scripts/compose-image.mjs";

describe("images of the disposable containers", () => {
  it.each([
    ["postgres", /^postgres:18\.\S+@sha256:[0-9a-f]{64}$/],
    ["redis", /^redis:\S+@sha256:[0-9a-f]{64}$/],
    ["garage", /^dxflrs\/garage:\S+@sha256:[0-9a-f]{64}$/],
  ])("reads %s from compose.yaml, pinned by digest", (service, image) => {
    expect(composeImage(service)).toMatch(image);
  });

  it("refuses a service that has no pinned image", () => {
    expect(() => composeImage("missing")).toThrow("missing");
  });
});
