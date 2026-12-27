import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  Share,
  View,
} from "react-native";
import { File, Paths } from "expo-file-system";
import { useLocale, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import {
  attachmentFailure,
  attachmentSize,
  attachmentTypes,
  type AttachmentFailure,
  type AttachmentItem,
} from "@/modules/transactions/presentation/attachments";
import { api, apiOrigin } from "~/session/api";
import { Sign } from "~/ui/icon";
import { Notice, Panel } from "~/ui/layout";
import { Text } from "~/ui/text";

/**
 * Receipts of one movement. A file is opened with the system's own sheet (look, save, send) and
 * leaves nothing behind on this device; adding one is done on the website.
 */
export function Attachments({
  entryId,
  files,
}: {
  entryId: string;
  files: readonly AttachmentItem[];
}) {
  const x = useTranslations("LedgerExtras");
  const locale = useLocale();
  const [opening, setOpening] = useState<string | null>(null);
  const [failure, setFailure] = useState<AttachmentFailure | null>(null);
  const page = `${apiOrigin}/app/transactions/${entryId}`;

  async function open(item: AttachmentItem) {
    // Android shares only text this way.
    if (Platform.OS !== "ios") return void Linking.openURL(page);
    setFailure(null);
    setOpening(item.id);
    let file: File | null = null;
    try {
      const response = await api(`/api/attachments/${item.id}`);
      if (!response.ok) return setFailure(attachmentFailure(response.status));
      file = new File(
        Paths.cache,
        item.fileName.replace(/[^\p{L}\p{N}. _-]/gu, "_").slice(-100),
      );
      if (file.exists) file.delete();
      file.create();
      file.write(new Uint8Array(await response.arrayBuffer()));
      await Share.share({ url: file.uri });
    } catch {
      setFailure("failed");
    } finally {
      if (file?.exists) file.delete();
      setOpening(null);
    }
  }

  return (
    <Panel title={x("attachments")}>
      {failure && (
        <Notice tone={failure === "storage" ? "warning" : "danger"}>
          {x(`attachmentError_${failure}`)}
        </Notice>
      )}
      {files.map((item) => (
        <Pressable
          key={item.id}
          accessible
          accessibilityRole="button"
          accessibilityLabel={x("attachmentDownload", { name: item.fileName })}
          disabled={opening !== null}
          onPress={() => void open(item)}
          style={({ pressed }) => [line, pressed && { opacity: 0.6 }]}
        >
          <Sign
            size={20}
            name={
              item.contentType.startsWith("image/")
                ? { ios: "photo", android: "image" }
                : { ios: "doc.text", android: "description" }
            }
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="medium" numberOfLines={1} ellipsizeMode="middle">
              {item.fileName}
            </Text>
            <Text size="small" tone="muted-foreground">
              {attachmentTypes[item.contentType] ?? item.contentType},{" "}
              {attachmentSize(item.size, locale)}
            </Text>
          </View>
          {opening === item.id ? (
            <ActivityIndicator />
          ) : (
            <Sign
              name={{ ios: "square.and.arrow.up", android: "open_in_new" }}
              tone="primary"
            />
          )}
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(page)}
        style={({ pressed }) => [line, pressed && { opacity: 0.6 }]}
      >
        <Text weight="semibold" tone="primary" style={{ flex: 1 }}>
          {x("attachmentAdd")}
        </Text>
        <Text size="small" tone="muted-foreground">
          <WebNote />
        </Text>
        <Sign
          name={{ ios: "arrow.up.right", android: "open_in_new" }}
          size={13}
        />
      </Pressable>
    </Panel>
  );
}

function WebNote() {
  return useTranslations("Mobile")("onWeb");
}

const line = {
  minHeight: 48,
  flexDirection: "row",
  alignItems: "center",
  gap: spacing[3],
} as const;
