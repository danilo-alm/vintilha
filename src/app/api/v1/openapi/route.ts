import { json } from "@/entrypoints/http";
import { openApiDocument } from "@/modules/api-tokens/openapi";

/** Public on purpose: it describes the contract and holds no data. */
export async function GET() {
  return json(openApiDocument);
}
