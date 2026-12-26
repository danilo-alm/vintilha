"use client";

import type { ComponentProps } from "react";
import { CardCreate } from "./card-create";
import { CardEdit } from "./card-edit";

/** Creating starts from the bank; editing has everything in one screen. */
export function CardForm(
  props:
    | ComponentProps<typeof CardEdit>
    | (ComponentProps<typeof CardCreate> & { card?: undefined }),
) {
  return props.card ? (
    <CardEdit {...props} />
  ) : (
    <CardCreate accounts={props.accounts} today={props.today} />
  );
}
