import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { attachmentLimit } from "@/modules/attachments/contracts/files";
import { AttachmentsPanel } from "@/modules/transactions/components/attachments-panel";
import { renderUi } from "./render";

afterEach(() => vi.unstubAllGlobals());

const entryId = "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e";
const show = (answer: () => Promise<Response>) => {
  const fetch =
    vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(answer);
  vi.stubGlobal("fetch", fetch);
  renderUi(<AttachmentsPanel entryId={entryId} initial={[]} />, {
    locale: "pt-BR",
  });
  return fetch;
};
const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText("Anexar"), {
    target: { files: [file] },
  });

it("sends the receipt and lists it", async () => {
  const fetch = show(async () =>
    Response.json({
      attachment: {
        id: "a",
        fileName: "recibo.pdf",
        contentType: "application/pdf",
        size: 4,
      },
      sync: { cursor: 1, changes: [] },
    }),
  );
  const file = new File(["%PDF"], "recibo.pdf", { type: "application/pdf" });
  choose(file);
  expect(
    await screen.findByRole("button", { name: "Baixar recibo.pdf" }),
  ).toBeInTheDocument();
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe(`/api/ledger/entries/${entryId}/attachments`);
  expect((init?.body as FormData).get("file")).toBe(file);
});

it("refuses a file over the limit without sending it", async () => {
  const fetch = show(async () => new Response());
  const file = new File(["x"], "foto.jpg", { type: "image/jpeg" });
  Object.defineProperty(file, "size", { value: attachmentLimit + 1 });
  choose(file);
  expect(await screen.findByRole("alert")).toHaveTextContent("limite de 5 MB");
  expect(fetch).not.toHaveBeenCalled();
});

it("says why the server refused", async () => {
  show(async () => new Response(null, { status: 503 }));
  choose(new File(["%PDF"], "recibo.pdf", { type: "application/pdf" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "armazenamento de arquivos não está disponível",
  );
});
