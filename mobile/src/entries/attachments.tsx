import { useState } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  Share,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { confirmWrite } from "@/lib/confirmed-write";
import { useEntityStore } from "@/lib/private-query-client";
import {
  attachmentFailure,
  attachmentRefusal,
  attachmentSize,
  attachmentTypes,
  sendAttachment,
  type AttachmentFailure,
  type AttachmentItem,
} from "@/modules/transactions/presentation/attachments";
import { multipartFile } from "~/entries/receipt";
import {
  pickReceipt,
  receiptToShare,
  type ReceiptSource,
} from "~/entries/receipt-files";
import { api, apiOrigin } from "~/session/api";
import { useSession } from "~/session/session";
import { Sign } from "~/ui/icon";
import { Notice, Panel } from "~/ui/layout";
import { Text } from "~/ui/text";

/**
 * Receipts of one movement. A file is opened with the system's own sheet (look, save, send) and
 * leaves nothing behind on this device, and neither does one that is added.
 */
export function Attachments({
  entryId,
  files,
}: {
  entryId: string;
  files: readonly AttachmentItem[];
}) {
  const x = useTranslations("LedgerExtras");
  const t = useTranslations("Mobile");
  const common = useTranslations("Common");
  const client = useQueryClient();
  const entities = useEntityStore();
  const { expired } = useSession();
  const locale = useLocale();
  const [opening, setOpening] = useState<string | null>(null);
  const [failure, setFailure] = useState<AttachmentFailure | "camera" | null>(
    null,
  );
  /** From the choice of where the file comes from until the answer of the server. */
  const [adding, setAdding] = useState(false);
  const [sending, setSending] = useState(false);
  const page = `${apiOrigin}/app/transactions/${entryId}`;

  async function open(item: AttachmentItem) {
    // Android shares only text this way.
    if (Platform.OS !== "ios") return void Linking.openURL(page);
    setFailure(null);
    setOpening(item.id);
    let file: ReturnType<typeof receiptToShare> | null = null;
    try {
      const response = await api(`/api/attachments/${item.id}`);
      if (!response.ok) return setFailure(attachmentFailure(response.status));
      file = receiptToShare(
        item.fileName,
        new Uint8Array(await response.arrayBuffer()),
      );
      await Share.share({ url: file.uri });
    } catch {
      setFailure("failed");
    } finally {
      if (file?.exists) file.delete();
      setOpening(null);
    }
  }

  async function add(source: ReceiptSource) {
    setFailure(null);
    setAdding(true);
    try {
      const file = await pickReceipt(source, t("receiptName"));
      if (!file) return;
      if (file === "denied") return setFailure("camera");
      const refusal = attachmentRefusal(file);
      if (refusal) return setFailure(refusal);
      setSending(true);
      const { body, contentType } = multipartFile(file);
      const sent = await sendAttachment(entryId, async (url) => {
        const response = await api(url, {
          method: "POST",
          headers: { "Content-Type": contentType },
          body,
        });
        if (!response.ok) {
          const refused = await response
            .clone()
            .json()
            .catch(() => null);
          expired(response.status, refused?.error);
        }
        return response;
      });
      if ("failure" in sent) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return setFailure(sent.failure);
      }
      await confirmWrite(client, sent.sync, entities);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      setFailure("failed");
    } finally {
      setAdding(false);
      setSending(false);
    }
  }

  function choose() {
    const sources = [
      ["camera", t("receiptCamera")],
      ["photos", t("receiptPhotos")],
      ["files", t("receiptFiles")],
    ] as const;
    if (Platform.OS === "ios")
      return ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [...sources.map(([, label]) => label), common("cancel")],
          cancelButtonIndex: sources.length,
        },
        (index) => {
          const source = sources[index];
          if (source) void add(source[0]);
        },
      );
    // Three buttons are all that Android's alert has; touching outside cancels.
    Alert.alert(
      x("attachmentAdd"),
      undefined,
      sources.map(([source, text]) => ({
        text,
        onPress: () => void add(source),
      })),
      { cancelable: true },
    );
  }

  return (
    <Panel title={x("attachments")}>
      {failure === "camera" ? (
        <Notice
          tone="warning"
          action={{
            title: t("openSettings"),
            onPress: () => void Linking.openSettings(),
          }}
        >
          {t("receiptCameraOff")}
        </Notice>
      ) : (
        failure && (
          <Notice tone={failure === "storage" ? "warning" : "danger"}>
            {x(`attachmentError_${failure}`)}
          </Notice>
        )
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
        accessible
        accessibilityRole="button"
        accessibilityLabel={x(
          sending ? "attachmentUploading" : "attachmentAdd",
        )}
        accessibilityState={{ busy: sending, disabled: adding }}
        disabled={adding}
        onPress={choose}
        style={({ pressed }) => [line, pressed && { opacity: 0.6 }]}
      >
        <Sign size={20} name={{ ios: "plus", android: "add" }} tone="primary" />
        <Text
          weight="semibold"
          tone={sending ? "muted-foreground" : "primary"}
          style={{ flex: 1 }}
        >
          {x(sending ? "attachmentUploading" : "attachmentAdd")}
        </Text>
        {sending && <ActivityIndicator />}
      </Pressable>
    </Panel>
  );
}

const line = {
  minHeight: 48,
  flexDirection: "row",
  alignItems: "center",
  gap: spacing[3],
} as const;
