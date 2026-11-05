import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { CollectionCard } from "@/components/ui/collection-card";
import { BatchCounts, type BatchCountValues } from "./batch-counts";

export function BatchCard({
  id,
  fileName,
  format: fileFormat,
  recordedAt,
  counts,
  destination,
}: {
  id: string;
  fileName: string;
  format: "csv" | "ofx";
  recordedAt: string;
  counts: BatchCountValues;
  destination: {
    label: string;
    logo?: string;
    accent?: string;
    secondaryAccent?: string;
  };
}) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  return (
    <li className="min-w-0">
      <CollectionCard
        id={`import-${id}`}
        href={`/app/imports/${id}`}
        title={fileName}
        subtitle={t("batchSubtitle", {
          destination: destination.label,
          date: format.dateTime(new Date(recordedAt), {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "America/Sao_Paulo",
          }),
        })}
        logo={destination.logo}
        accent={destination.accent}
        secondaryAccent={destination.secondaryAccent}
        badges={<Badge>{fileFormat.toUpperCase()}</Badge>}
        primary={<BatchCounts counts={counts} />}
      />
    </li>
  );
}
