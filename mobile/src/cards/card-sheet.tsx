import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { useCardDetail } from "@/lib/entity-selectors";
import { PendingSheet } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { Notice } from "~/ui/layout";
import type { CardPage } from "./parts";

/** A form over one card: what it changes is read first, and says so when it cannot be. */
export function CardSheet({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: (page: CardPage) => ReactNode;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("OverviewExtras");
  const { data, error, retry } = useCardDetail(id);
  if (error)
    return (
      <Sheet title={title}>
        <Notice
          tone="danger"
          action={{ title: extras("retry"), onPress: retry }}
        >
          {t("detailFailed")}
        </Notice>
      </Sheet>
    );
  if (!data) return <PendingSheet title={title} />;
  if (data.missing)
    return (
      <Sheet title={title}>
        <Notice tone="warning">{t("notFoundNote")}</Notice>
      </Sheet>
    );
  return children(data.page);
}
