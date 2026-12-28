import { readFileSync } from "node:fs";

// Disposable containers run the same images as compose.yaml, which Dependabot keeps up to date.
export function composeImage(service) {
  const compose = readFileSync(
    new URL("../compose.yaml", import.meta.url),
    "utf8",
  );
  const block = compose.split(/^ {2}(?=\S)/m).find((part) => {
    return part.startsWith(`${service}:`);
  });
  const image = block?.match(/^ {4}image: (\S+@sha256:[0-9a-f]{64})$/m)?.[1];
  if (!image) throw new Error(`compose.yaml has no pinned image: ${service}`);
  return image;
}
