import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { attachmentLimit } from "@/modules/attachments/contracts/files";
import { attachmentTypes } from "@/modules/transactions/presentation/attachments";
import { photoName, photoSize, type ReceiptFile } from "./receipt";

export type ReceiptSource = "camera" | "photos" | "files";

/** Where the system's pickers, the photo editor and the share sheet leave readable copies. */
const folders = ["ImagePicker", "ImageManipulator", "Receipts"];

function erase(item: File | Directory) {
  try {
    if (item.exists) item.delete();
  } catch {
    // The next start tries again.
  }
}

/** Receipts are readable on this device only while they are being sent or opened. */
export function eraseReceiptFiles() {
  for (const name of folders) erase(new Directory(Paths.cache, name));
  if (Platform.OS !== "ios") return;
  try {
    // iOS hands over a copy of the chosen document in a folder of its own.
    const temporary = new Directory(Paths.cache, "..", "..", "tmp");
    for (const item of temporary.list())
      if (item instanceof Directory && /-Inbox\/?$/.test(item.uri)) erase(item);
  } catch {
    // Nothing was ever chosen.
  }
}

/** A readable copy for the system's share sheet; whoever asks for it deletes it. */
export function receiptToShare(fileName: string, bytes: Uint8Array) {
  const folder = new Directory(Paths.cache, "Receipts");
  folder.create({ idempotent: true, intermediates: true });
  const file = new File(
    folder,
    fileName.replace(/[^\p{L}\p{N}. _-]/gu, "_").slice(-100),
  );
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  return file;
}

/** The file to send, already in memory; null when the person gives up. */
export async function pickReceipt(
  source: ReceiptSource,
  label: string,
): Promise<ReceiptFile | "denied" | null> {
  try {
    if (source === "files") return await pickDocument();
    if (
      source === "camera" &&
      !(await ImagePicker.requestCameraPermissionsAsync()).granted
    )
      return "denied";
    const options = { mediaTypes: ["images" as const], quality: 1 };
    const { assets } = await (source === "camera"
      ? ImagePicker.launchCameraAsync(options)
      : ImagePicker.launchImageLibraryAsync(options));
    const photo = assets?.[0];
    return photo ? await preparePhoto(photo, label) : null;
  } finally {
    eraseReceiptFiles();
  }
}

async function pickDocument(): Promise<ReceiptFile | null> {
  const { result: file } = await File.pickFileAsync({
    mimeTypes: Object.keys(attachmentTypes),
  });
  if (!file) return null;
  // Too large to be accepted: refused by its size, without reading it.
  const bytes =
    file.size > attachmentLimit ? new Uint8Array() : await file.bytes();
  // On Android this is the person's own file, not a copy: it is never deleted here.
  return {
    name: file.name.normalize("NFC"),
    type: file.type,
    size: file.size,
    bytes,
  };
}

/** A new JPEG that fits the limit, without the place and the device that the original records. */
async function preparePhoto(
  photo: ImagePicker.ImagePickerAsset,
  label: string,
): Promise<ReceiptFile> {
  for (let attempt = 0; ; attempt++) {
    const { width, height } = photoSize(photo, attempt);
    const image = await ImageManipulator.manipulate(photo.uri, {
      maxWidth: width,
      maxHeight: height,
    }).renderAsync();
    const saved = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.8,
    });
    const file = new File(saved.uri);
    if (file.size > attachmentLimit && attempt < 3) continue;
    const bytes = await file.bytes();
    return {
      name: photoName(photo.fileName, label, new Date()),
      type: "image/jpeg",
      size: bytes.length,
      bytes,
    };
  }
}
