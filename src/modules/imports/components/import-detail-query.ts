"use client";

import type { importDetailPage } from "../read-models/imports";

/** One batch's detail as the import detail screen reads it from the entity store. */
export type ImportDetailQueryResult = ReturnType<typeof importDetailPage>;
export { useImportDetail } from "@/lib/entity-selectors";
