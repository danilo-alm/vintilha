"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The remaining rows of a table behind one control. `Disclosure` cannot hold table rows, and a
 * second table would not keep the columns in line, so this is its look on a row of the same table.
 */
export function MoreRows({
  label,
  columns,
  children,
}: {
  label: string;
  columns: number;
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <tbody className="max-sm:block">
        <tr className="hover:bg-transparent! max-sm:block">
          <td colSpan={columns} className="py-1! max-sm:block max-sm:px-4!">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen(!open)}
              className="-ms-1 flex min-h-11 w-fit cursor-pointer items-center gap-1.5 text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-8"
            >
              <ChevronRight
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0 transition-transform",
                  open && "rotate-90",
                )}
              />
              {label}
            </button>
          </td>
        </tr>
      </tbody>
      <tbody id={id} hidden={!open} className="max-sm:block">
        {children}
      </tbody>
    </>
  );
}
