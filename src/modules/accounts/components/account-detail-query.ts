"use client";

import { useAccountDetail } from "@/lib/entity-selectors";
import type { accountDetailPage } from "../read-models/account-detail";

export type AccountDetailQueryResult = ReturnType<typeof accountDetailPage>;
export { useAccountDetail };
