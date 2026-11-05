import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormDialog, FormDialogCancel } from "@/components/ui/form-dialog";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { navigation, renderUi } from "./render";

const open = async (name = "Abrir") => {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name }));
  return user;
};
const hidden = { hidden: true };
const surface = () => document.querySelector("dialog") as HTMLElement;
const backdropClick = (dialog: HTMLElement) => fireEvent.click(dialog);
const esc = (dialog: HTMLElement) =>
  fireEvent(dialog, new Event("cancel", { cancelable: true, bubbles: true }));

function Busy() {
  const dialog = useFormDialog()!;
  return (
    <>
      <button onClick={() => dialog.setPending(true)}>Ocupar</button>
      <button onClick={() => dialog.complete("Salvo!")}>Concluir</button>
      <FormDialogCancel />
    </>
  );
}

describe("FormDialog", () => {
  const setup = (props = {}) =>
    renderUi(
      <FormDialog title="Novo item" triggerLabel="Abrir" {...props}>
        <input aria-label="Nome" />
        <Busy />
      </FormDialog>,
    );
  it("renders nothing until opened", () => {
    setup();
    expect(document.querySelector("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
  it("opens named by its title, with focus on the first field", async () => {
    setup();
    await open();
    expect(surface()).toHaveAccessibleName("Novo item");
    expect(surface()).toHaveAttribute("data-state", "open");
    expect(screen.getByLabelText("Nome")).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");
  });
  it("closes by Escape, the backdrop, the X and Cancel", async () => {
    setup();
    const closes: (() => unknown)[] = [
      () => esc(surface()),
      () => backdropClick(surface()),
      () =>
        userEvent
          .setup()
          .click(
            screen.getByRole("button", { name: /fechar/iu, hidden: true }),
          ),
      () =>
        userEvent
          .setup()
          .click(
            screen.getByRole("button", { name: /cancelar/iu, hidden: true }),
          ),
    ];
    for (const close of closes) {
      await open();
      await act(async () => {
        await close();
      });
      await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    }
  });
  it("does not close from a click inside its content", async () => {
    setup();
    await open();
    fireEvent.click(screen.getByLabelText("Nome"));
    expect(surface()).toHaveAttribute("data-state", "open");
  });
  it("stays open while its content is working", async () => {
    setup();
    const user = await open();
    await user.click(
      screen.getByRole("button", { name: "Ocupar", hidden: true }),
    );
    esc(surface());
    backdropClick(surface());
    expect(surface()).toHaveAttribute("data-state", "open");
    expect(
      screen.getByRole("button", { name: /fechar/iu, hidden: true }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /cancelar/iu, hidden: true }),
    ).toBeDisabled();
  });
  it("returns focus to its trigger and restores the page scroll", async () => {
    setup();
    await open();
    esc(surface());
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Abrir" })).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });
  it("announces success next to the trigger after closing", async () => {
    setup();
    const user = await open();
    await user.click(
      screen.getByRole("button", { name: "Concluir", hidden: true }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Salvo!"),
    );
  });
  it("clears the old success message on reopening", async () => {
    setup();
    let user = await open();
    await user.click(
      screen.getByRole("button", { name: "Concluir", hidden: true }),
    );
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    user = await open();
    expect(screen.getByRole("status", hidden)).toBeEmptyDOMElement();
    void user;
  });
  it("navigates to closeHref on dismissal", async () => {
    setup({ closeHref: "/app/accounts", defaultOpen: true });
    esc(await waitFor(() => surface()));
    expect(navigation.router.push).toHaveBeenCalledWith("/app/accounts", {
      scroll: false,
    });
  });
  it("moves its description to contextual help (D-42)", async () => {
    setup({ description: "Explicação longa" });
    await open();
    expect(surface()).not.toHaveAttribute("aria-describedby");
    expect(
      screen.getByRole("button", {
        name: /ajuda sobre novo item/iu,
        hidden: true,
      }),
    ).toBeInTheDocument();
  });
  it("waits for the exit animation before unmounting", async () => {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    setup();
    await open();
    const dialog = surface();
    const animation = { effect: { target: dialog }, finished };
    Object.assign(dialog, { getAnimations: () => [animation] });
    esc(dialog);
    await waitFor(() =>
      expect(dialog).toHaveAttribute("data-state", "closing"),
    );
    expect(surface()).toBe(dialog);
    await act(async () => {
      finish();
      await finished;
    });
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
  });
  it("ignores the animations of what is inside, like a spinner", async () => {
    setup();
    await open();
    const dialog = surface();
    const never = new Promise<void>(() => undefined);
    Object.assign(dialog, {
      getAnimations: () => [
        { effect: { target: dialog.firstChild }, finished: never },
      ],
    });
    esc(dialog);
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
  });
});

describe("ConfirmDialog", () => {
  const setup = (onConfirm: () => unknown, props = {}) => {
    const onComplete = vi.fn();
    renderUi(
      <ConfirmDialog
        title="Excluir conta?"
        description="Isto não pode ser desfeito."
        confirmLabel="Excluir"
        triggerLabel="Abrir"
        onConfirm={onConfirm as never}
        onComplete={onComplete}
        {...props}
      />,
    );
    return { onComplete };
  };
  const confirm = () =>
    screen.getByRole("button", { name: "Excluir", hidden: true });
  const cancel = () =>
    screen.getByRole("button", { name: /cancelar/iu, hidden: true });
  it("keeps the consequence visible and starts on the safe choice", async () => {
    setup(() => undefined);
    await open();
    expect(surface()).toHaveAccessibleDescription(
      "Isto não pode ser desfeito.",
    );
    expect(screen.getByText("Isto não pode ser desfeito.")).toBeVisible();
    expect(cancel()).toHaveFocus();
  });
  it("closes and reports the result on success", async () => {
    const { onComplete } = setup(async () => "feito");
    const user = await open();
    await user.click(confirm());
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith("feito"));
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
  });
  it.each([
    ["returns false", () => false],
    [
      "throws",
      () => {
        throw new Error("internal detail");
      },
    ],
    [
      "rejects",
      async () => {
        throw new Error("internal detail");
      },
    ],
  ])("stays open with a generic message when it %s", async (_, action) => {
    const { onComplete } = setup(action);
    const user = await open();
    await user.click(confirm());
    const alert = await screen.findByRole("alert", hidden);
    expect(alert.textContent).not.toContain("internal detail");
    expect(surface()).toHaveAttribute("data-state", "open");
    expect(onComplete).not.toHaveBeenCalled();
  });
  it("shows a message the action returned", async () => {
    setup(() => ({ error: "Saldo vinculado" }));
    const user = await open();
    await user.click(confirm());
    expect(await screen.findByRole("alert", hidden)).toHaveTextContent(
      "Saldo vinculado",
    );
  });
  it("clears a previous error when reopened", async () => {
    setup(() => false);
    const user = await open();
    await user.click(confirm());
    await screen.findByRole("alert", hidden);
    await user.click(cancel());
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    await open();
    expect(screen.queryByRole("alert", hidden)).toBeNull();
  });
  it("runs only once on a double click, and blocks dismissal meanwhile", async () => {
    let release!: () => void;
    const action = vi.fn(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    setup(action);
    const user = await open();
    await user.dblClick(confirm());
    expect(action).toHaveBeenCalledOnce();
    esc(surface());
    await user.click(cancel());
    expect(surface()).toHaveAttribute("data-state", "open");
    expect(confirm()).toHaveAttribute("aria-busy", "true");
    await act(async () => release());
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
  });
  it("does nothing while a required choice is missing", async () => {
    const action = vi.fn();
    setup(action, { confirmDisabled: true });
    const user = await open();
    await user.click(confirm());
    expect(action).not.toHaveBeenCalled();
    expect(confirm()).toHaveAttribute("aria-disabled", "true");
  });
  it("can be controlled from outside", async () => {
    const onOpenChange = vi.fn();
    renderUi(
      <ConfirmDialog
        title="Controlado"
        confirmLabel="Ok"
        open
        onOpenChange={onOpenChange}
        onConfirm={() => undefined}
      />,
    );
    esc(surface());
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
