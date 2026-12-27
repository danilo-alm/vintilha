import { useLocalSearchParams } from "expo-router";
import { useAssetDetail } from "@/lib/entity-selectors";

/** The asset a sheet writes on, and the record it changes, from the address. */
export function useAssetPage() {
  const { assetId, id } = useLocalSearchParams<{
    assetId: string;
    id?: string;
  }>();
  const { data } = useAssetDetail(assetId);
  return { id, page: data && !data.missing ? data.page : null };
}
export type AssetPage = NonNullable<ReturnType<typeof useAssetPage>["page"]>;
/** The accounts where a position may be. */
export const brokerOptions = (page: AssetPage) =>
  page.brokers.map(({ id, nickname }) => ({ value: id, label: nickname }));
