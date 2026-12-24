"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { flushSync } from "react-dom";
import { Monitor, Moon, Sun } from "lucide-react";
import { saveLocale } from "@/app/actions";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import {
  contrastChoices,
  contrastIcons,
  contrastLabels,
  setContrast,
  useContrast,
} from "@/lib/contrast";
import { crossfade } from "@/lib/motion";
import { useHydrated } from "@/lib/use-hydrated";

/** Portalled selects keep the other preferences visible when a choice opens inside the card. */
export function DisplayPreferences() {
  const t = useTranslations("Common");
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  const contrast = useContrast();
  const ready = useHydrated();
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid gap-3 px-4 pt-3 pb-4 sm:grid-cols-3">
      <Field label={t("language")}>
        <Select
          value={locale}
          disabled={pending}
          aria-busy={pending}
          options={[
            { value: "pt-BR", label: t("portuguese") },
            { value: "en", label: t("english") },
          ]}
          onValueChange={(value) => {
            startTransition(async () => {
              await saveLocale(value);
            });
          }}
        />
      </Field>
      <Field label={t("theme")}>
        <Select
          value={ready ? (theme ?? "system") : "system"}
          disabled={!ready}
          options={[
            {
              value: "system",
              label: t("system"),
              icon: <Monitor className="size-4" />,
            },
            {
              value: "light",
              label: t("light"),
              icon: <Sun className="size-4" />,
            },
            {
              value: "dark",
              label: t("dark"),
              icon: <Moon className="size-4" />,
            },
          ]}
          onValueChange={(next) =>
            crossfade(() => flushSync(() => setTheme(next)))
          }
        />
      </Field>
      <Field label={t("contrast")}>
        <Select
          value={contrast}
          disabled={!ready}
          options={contrastChoices.map((value) => {
            const Icon = contrastIcons[value];
            return {
              value,
              label: t(contrastLabels[value]),
              icon: <Icon className="size-4" />,
            };
          })}
          onValueChange={(value) => {
            const choice = contrastChoices.find((item) => item === value);
            if (choice) crossfade(() => setContrast(choice));
          }}
        />
      </Field>
    </div>
  );
}
