import { describe, expect, it } from "vitest";
import { multipartFile, photoName, photoSize } from "~/entries/receipt";

describe("the photo of a receipt", () => {
  it("bounds the area and keeps the proportion", () => {
    const { width, height } = photoSize({ width: 8064, height: 6048 });
    expect(width * height).toBeLessThanOrEqual(12_000_000);
    expect(width).toBeGreaterThan(3900);
    expect(width / height).toBeCloseTo(8064 / 6048, 2);
  });
  it("never enlarges, and keeps a long capture readable", () => {
    expect(photoSize({ width: 640, height: 480 })).toEqual({
      width: 640,
      height: 480,
    });
    expect(photoSize({ width: 1170, height: 8000 }).width).toBe(1170);
  });
  it("gets smaller with each attempt", () => {
    const photo = { width: 4000, height: 3000 };
    expect(photoSize(photo, 1).width).toBeLessThan(photoSize(photo).width);
  });
  it("is named after the original, or after the time when there is none", () => {
    const now = new Date(2026, 11, 7, 9, 5);
    expect(photoName("IMG_0001.HEIC", "Comprovante", now)).toBe("IMG_0001.jpg");
    expect(photoName(null, "Comprovante", now)).toBe(
      "Comprovante 2026-12-07 09h05.jpg",
    );
    expect(photoName(".png", "Receipt", now)).toBe(
      "Receipt 2026-12-07 09h05.jpg",
    );
  });
});

describe("the form that carries it", () => {
  const read = async (name: string, bytes: Uint8Array) => {
    const { body, contentType } = multipartFile({
      name,
      type: "application/pdf",
      bytes,
    });
    const form = await new Response(body.slice().buffer, {
      headers: { "Content-Type": contentType },
    }).formData();
    // The app's types know another FormData, without `get`.
    return (form as unknown as Map<string, File>).get("file")!;
  };
  it("arrives with the same name, type and bytes", async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 13, 10, 45, 45, 0]);
    const file = await read("Nota fiscal de março.pdf", bytes);
    expect(file.name).toBe("Nota fiscal de março.pdf");
    expect(file.type).toBe("application/pdf");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(bytes);
  });
  it("does not let a name end its own header", async () => {
    const file = await read(
      'a"\r\nContent-Type: text/html.pdf',
      new Uint8Array([1]),
    );
    expect(file.type).toBe("application/pdf");
  });
});
