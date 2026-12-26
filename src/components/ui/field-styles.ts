import { cn } from "@/lib/utils";

/**
 * The one source of field styles. Text, money, date, month, search, multiline and select controls
 * share a frame, so they read as one family side by side. Touch keeps 44 px targets and 16 px text,
 * which stops iOS zooming; a mouse gets 36 px.
 *
 * Rings are box shadows, which forced-colors removes, so focus there falls back to an outline.
 *
 * - `fieldControl`: for a control that is its own frame (select trigger, textarea).
 * - `fieldGroup`: for a frame around an inner `<input>` and adornments (`fieldInner`).
 */
const fieldFrame =
  "field-frame min-h-11 w-full min-w-0 rounded-lg border border-input bg-card text-base text-foreground transition-[border-color,box-shadow] hover:border-primary sm:text-sm pointer-fine:min-h-9";

export const fieldControl = `${fieldFrame} outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger aria-invalid:ring-danger forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-offset-2 forced-colors:focus-visible:outline-solid`;

/** Read-only uses a data attribute: `:read-only` also matches hidden and checkbox inputs. */
export const fieldGroup = `${fieldFrame} flex items-stretch has-[input:focus-visible]:border-primary has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-background has-[input:disabled]:cursor-not-allowed has-[input:disabled]:opacity-50 has-[input[aria-invalid=true]]:border-danger has-[input[aria-invalid=true]]:ring-danger data-readonly:bg-subtle data-readonly:text-muted-foreground data-readonly:hover:border-input forced-colors:has-[input:focus-visible]:outline-2 forced-colors:has-[input:focus-visible]:outline-offset-2 forced-colors:has-[input:focus-visible]:outline-solid`;

export const fieldInner =
  "min-w-0 flex-1 rounded-[inherit] border-0 bg-transparent px-3 py-1.5 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_var(--card)] [&:-webkit-autofill]:[-webkit-text-fill-color:var(--foreground)]";

/** An icon button inside a field: fills the height and keeps the target sizes. */
export const fieldAdornmentButton =
  "flex w-11 shrink-0 items-center justify-center rounded-control text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed pointer-fine:w-9 [&_svg]:size-4";

export const fieldLabel = "field-label text-[13px] leading-5 font-medium";
export const fieldHint = "mt-1 text-xs leading-4 text-muted-foreground";
export const fieldError = "mt-1 text-xs leading-4 text-danger";

/** The surface every panel opened from a field uses, the same as the Select menu. */
export const fieldPanel =
  "rounded-lg border border-divider bg-card text-foreground shadow-lg shadow-black/10";

/** Footer action of a field panel, the same as the MultiSelect actions. */
export const fieldPanelAction =
  "min-h-11 flex-1 rounded-control px-2 text-center text-xs font-medium text-primary transition-colors pointer-fine:min-h-8 hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60 disabled:hover:bg-transparent";

/** A tinted box for choices that hide their native control. */
export const choiceIndicator =
  "peer m-0 shrink-0 cursor-pointer appearance-none border border-input bg-card transition-colors hover:border-primary checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger";

/** A filter as a pill: violet once it narrows something. */
export const filterChip = (on: boolean) =>
  cn(
    "group inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full px-3.5 text-sm leading-5 font-medium whitespace-nowrap ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-9 [&_svg]:size-3.5",
    on
      ? "bg-primary-soft text-primary ring-[1.5px] ring-primary"
      : "bg-card text-foreground ring-1 ring-divider hover:bg-subtle",
  );
