import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { useAssetDetail } from "@/lib/entity-selectors";
import { PendingSheet } from "~/forms/record";
import { AssetForm } from "~/investments/asset-form";

export default function EditAsset() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("Investments");
  const { data } = useAssetDetail(id);
  const asset = data && !data.missing ? data.page.view.asset : null;
  return asset ? (
    <AssetForm asset={asset} />
  ) : (
    <PendingSheet title={t("editAsset")} />
  );
}
