"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { FileInput } from "@/components/ui/file-input";
import { Notice } from "@/components/ui/notice";
import {
  formatOfFile,
  maxFileBytes,
  type TargetKind,
} from "../read-models/csv-mapping";
import { decodeFile } from "./decode-file";
import type { LoadedFile } from "./wizard-types";

type Problem = "tooLarge" | "wrongType" | "empty" | "unreadable";

export function FileStep({
  kind,
  file,
  onFile,
}: {
  kind: TargetKind;
  file: LoadedFile | null;
  onFile: (file: LoadedFile | null) => void;
}) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  const [problem, setProblem] = useState<Problem | null>(null);
  async function read(chosen: File | undefined) {
    if (!chosen) return;
    const type = formatOfFile(chosen.name);
    const fail = (reason: Problem) => {
      setProblem(reason);
      onFile(null);
    };
    if (!type || (kind === "operations" && type !== "csv"))
      return fail("wrongType");
    if (chosen.size > maxFileBytes) return fail("tooLarge");
    if (chosen.size === 0) return fail("empty");
    try {
      const { text, encoding } = decodeFile(await chosen.arrayBuffer());
      if (!text.trim()) return fail("empty");
      setProblem(null);
      onFile({
        key: `${chosen.name}:${chosen.size}:${chosen.lastModified}`,
        name: chosen.name,
        size: chosen.size,
        format: type,
        encoding,
        content: text,
      });
    } catch {
      fail("unreadable");
    }
  }
  const mismatch = kind === "operations" && file?.format === "ofx";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5">
        <FileInput
          className="min-w-0 flex-1"
          accept={kind === "operations" ? ".csv" : ".csv,.ofx"}
          aria-label={t("fileChoose")}
          hint={t(kind === "operations" ? "fileRulesOperations" : "fileRules")}
          invalid={!!problem || mismatch}
          file={
            file && {
              name: file.name,
              meta: `${format.number(file.size / 1024, {
                style: "unit",
                unit: "kilobyte",
                maximumFractionDigits: 0,
              })} · ${file.format.toUpperCase()}${
                file.encoding === "windows-1252"
                  ? ` · ${t("fileEncodingLegacy")}`
                  : ""
              }`,
            }
          }
          onFile={(chosen) => void read(chosen)}
          onRemove={() => {
            setProblem(null);
            onFile(null);
          }}
        />
        <HelpPopover label={t("fileChoose")}>{t("fileLocalNote")}</HelpPopover>
      </div>
      {problem && (
        <Notice tone="danger" role="alert">
          {t(
            problem === "wrongType" && kind === "operations"
              ? "fileProblem_wrongTypeOperations"
              : `fileProblem_${problem}`,
          )}
        </Notice>
      )}
      {mismatch && (
        <Notice tone="danger" role="alert">
          {t("fileProblem_wrongTypeOperations")}
        </Notice>
      )}
    </div>
  );
}
