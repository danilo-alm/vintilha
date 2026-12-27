"use client";

import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { financeRequest } from "../finance-request";

export function useFinanceRequest() {
  const client = useQueryClient();
  return useMemo(
    () => financeRequest((url, init) => fetch(url, init), client),
    [client],
  );
}
