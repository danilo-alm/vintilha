/** The rules of a receipt taken on this device; the pickers are in `receipt-files`. */
export interface ReceiptFile {
  name: string;
  type: string;
  size: number;
  bytes: Uint8Array;
}

/** Enough for small print on a whole page; a camera's 48 megapixels would pass the size limit. */
const photoPixels = 12_000_000;

/**
 * Size a photo is sent with, never larger than it is. It bounds the area and not the side, so that
 * the long capture of a receipt stays readable. Each `attempt` halves the area.
 */
export function photoSize(
  photo: { width: number; height: number },
  attempt = 0,
) {
  const area = photo.width * photo.height;
  const scale = Math.min(1, Math.sqrt(photoPixels / 2 ** attempt / area));
  return {
    width: Math.max(1, Math.floor(photo.width * scale)),
    height: Math.max(1, Math.floor(photo.height * scale)),
  };
}

/** Photos leave as JPEG, so the name follows; one from the camera has no name and gets the time. */
export function photoName(
  original: string | null | undefined,
  label: string,
  now: Date,
) {
  const known = original?.replace(/\.[^.]*$/, "").trim();
  if (known) return `${known}.jpg`;
  const two = (value: number) => String(value).padStart(2, "0");
  const day = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())];
  return `${label} ${day.join("-")} ${two(now.getHours())}h${two(now.getMinutes())}.jpg`;
}

/**
 * The form with one `file`, as a browser writes it. Expo's own `FormData` escapes the whole name,
 * and "nota fiscal.pdf" would be kept as "nota%20fiscal.pdf".
 */
export function multipartFile(file: Omit<ReceiptFile, "size">) {
  const boundary = `----Vintilha${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const name = file.name
    .replace(/"/g, "%22")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A");
  const text = new TextEncoder();
  const head = text.encode(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: ${file.type}\r\n\r\n`,
  );
  const tail = text.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + file.bytes.length + tail.length);
  body.set(head);
  body.set(file.bytes, head.length);
  body.set(tail, head.length + file.bytes.length);
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}
