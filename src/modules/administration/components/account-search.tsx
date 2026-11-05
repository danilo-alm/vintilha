"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SearchInput } from "@/components/ui/search-input";

const settleMs = 250;

/** Filters as the person types and keeps the query in the address, along with the status filter. */
export function AccountSearch({
  query,
  status,
}: {
  query: string;
  status: string;
}) {
  const t = useTranslations("Administration"),
    router = useRouter(),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [value, setValue] = useState(query);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <SearchInput
      aria-label={t("searchAccounts")}
      placeholder={t("searchAccounts")}
      clearLabel={t("clearSearch")}
      value={value}
      onChange={(event) => {
        const next = event.target.value;
        setValue(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          const params = new URLSearchParams();
          if (next.trim()) params.set("q", next.trim());
          if (status !== "all") params.set("status", status);
          const search = params.toString();
          router.replace(`/admin/users${search ? `?${search}` : ""}`, {
            scroll: false,
          });
        }, settleMs);
      }}
    />
  );
}
