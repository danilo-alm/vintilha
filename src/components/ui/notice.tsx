import type { ReactNode } from "react";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";

const tones = {
  info: { icon: Info, box: "bg-info-soft", mark: "text-info" },
  warning: {
    icon: TriangleAlert,
    box: "bg-warning-soft",
    mark: "text-warning",
  },
  danger: { icon: CircleAlert, box: "bg-danger-soft", mark: "text-danger" },
} satisfies Record<string, { icon: IconComponent; box: string; mark: string }>;

/** Inline message about coverage, review or failure. Replaces bordered paragraphs. */
export function Notice({
  tone = "info",
  title,
  role = "status",
  className,
  children,
}: {
  tone?: keyof typeof tones;
  title?: string;
  role?: "status" | "alert" | "note";
  className?: string;
  children?: ReactNode;
}) {
  const { icon: Icon, box, mark } = tones[tone];
  return (
    <div
      role={role}
      className={cn(
        "motion-fade flex items-start gap-2 rounded-lg px-3 py-2 text-[13px] leading-5",
        box,
        className,
      )}
    >
      <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", mark)} />
      <div className="min-w-0">
        {title && <strong className="font-semibold">{title}. </strong>}
        {children}
      </div>
    </div>
  );
}
