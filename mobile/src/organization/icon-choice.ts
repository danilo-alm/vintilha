import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";

/** What the sheet of icons shows. Routes only carry text, and the answer is a function. */
interface IconChoice {
  value: LabelIconKey;
  onChange: (icon: LabelIconKey) => void;
}
let offered: IconChoice | null = null;
export const offerIcons = (choice: IconChoice) => {
  offered = choice;
};
export const offeredIcons = () => offered;
