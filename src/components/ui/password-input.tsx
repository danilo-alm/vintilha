"use client";

import { useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";
import { fieldAdornmentButton } from "./field-styles";
import { Input } from "./input";

type PasswordInputProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "trailing" | "leading" | "currency"
>;

export function PasswordInput(props: PasswordInputProps) {
  const t = useTranslations("Common"),
    [visible, setVisible] = useState(false);

  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          className={fieldAdornmentButton}
          aria-label={visible ? t("hidePassword") : t("showPassword")}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      }
    />
  );
}
