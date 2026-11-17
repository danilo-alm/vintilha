"use client";

import type { cardDetailPage } from "../read-models/cards";

/** The card detail as the card and charge pages read it from the entity store. */
export type CardDetailQueryResult = ReturnType<typeof cardDetailPage>;
