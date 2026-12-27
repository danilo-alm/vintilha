"use client";

import { useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { EyeIcon } from "./eye-icon";
import { fieldAdornmentButton } from "./field-styles";
import { Input } from "./input";

type PasswordInputProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "leading" | "currency"
>;

/** `trailing` takes the place of the eye, such as while there is nothing to look at. */
export function PasswordInput({ trailing, ...props }: PasswordInputProps) {
  const t = useTranslations("Common"),
    [visible, setVisible] = useState(false);

  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        trailing ?? (
          <button
            type="button"
            className={fieldAdornmentButton}
            aria-label={visible ? t("hidePassword") : t("showPassword")}
            aria-pressed={visible}
            onClick={() => setVisible((current) => !current)}
          >
            <EyeIcon crossed={visible} />
          </button>
        )
      }
    />
  );
}
