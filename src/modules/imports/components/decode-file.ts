/** Brazilian statements are often Windows-1252: a replacement character reveals the wrong guess. */
export function decodeFile(buffer: ArrayBuffer) {
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  if (!utf8.includes("�")) return { text: utf8, encoding: "utf-8" as const };
  return {
    text: new TextDecoder("windows-1252").decode(buffer),
    encoding: "windows-1252" as const,
  };
}
