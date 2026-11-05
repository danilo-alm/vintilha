import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import type { Attachment } from "@/modules/transactions/domain/ledger";

/** Private object storage. Keys are built by the application and never come from the user. */
export interface ObjectStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
}
/** Seals a file under the tenant's key, bound to the attachment so it cannot be moved. */
export interface ObjectCipher {
  seal(
    context: AccessContext,
    id: string,
    plain: Uint8Array,
  ): Promise<Uint8Array>;
  open(
    context: AccessContext,
    id: string,
    sealed: Uint8Array,
  ): Promise<Uint8Array>;
}
const allowed = new Map([
  ["application/pdf", [0x25, 0x50, 0x44, 0x46]],
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/webp", [0x52, 0x49, 0x46, 0x46]],
]);
export const attachmentLimit = 5 * 1024 * 1024;
/** Receipts stay in the same access scope as their entry (RF-02), encrypted before leaving. */
export class Attachments {
  constructor(
    private readonly access: IdentityAccess,
    private readonly ledger: LedgerRepository,
    private readonly storage: ObjectStorage | null,
    private readonly cipher: ObjectCipher,
    private readonly runtime: { id(): string; now(): string },
  ) {}
  private available() {
    if (!this.storage) throw new ApplicationFailure("serviceUnavailable");
    return this.storage;
  }
  async list(session: string | undefined, entryId: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const { attachments } = await this.ledger.readLedger(context);
    return attachments
      .filter((item) => item.entryId === entryId)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }
  async upload(
    session: string | undefined,
    entryId: string,
    file: { name: string; type: string; bytes: Uint8Array },
  ) {
    const storage = this.available();
    const context = await this.access.authorize(session, "ledger:write");
    const signature = allowed.get(file.type);
    const name = file.name.trim().slice(0, 200);
    // The declared type must match the file's own signature.
    if (
      !signature ||
      !name ||
      /[\u0000-\u001f\u007f]/u.test(name) ||
      file.bytes.byteLength === 0 ||
      file.bytes.byteLength > attachmentLimit ||
      signature.some((byte, index) => file.bytes[index] !== byte)
    )
      throw new ApplicationFailure("invalid");
    const readContext = await this.access.authorize(session, "ledger:read");
    const { entries, attachments } = await this.ledger.readLedger(readContext);
    if (!entries.some((entry) => entry.id === entryId))
      throw new ApplicationFailure("notFound");
    if (attachments.filter((item) => item.entryId === entryId).length >= 20)
      throw new ApplicationFailure("capacity");
    const id = this.runtime.id();
    const objectKey = `tenants/${context.tenantId}/attachments/${id}`;
    const sealed = await this.cipher.seal(context, id, file.bytes);
    await storage.put(objectKey, sealed, "application/octet-stream");
    return this.ledger.changeLedger(context, (state) => {
      if (!state.entries.some((entry) => entry.id === entryId))
        throw new ApplicationFailure("notFound");
      const attachment: Attachment = {
        id,
        version: 0,
        entryId,
        fileName: name,
        contentType: file.type,
        size: file.bytes.byteLength,
        objectKey,
        recordedAt: this.runtime.now(),
      };
      state.attachments.push(attachment);
      return attachment;
    });
  }
  async download(session: string | undefined, id: string) {
    const storage = this.available();
    const context = await this.access.authorize(session, "ledger:read");
    const { attachments } = await this.ledger.readLedger(context);
    const attachment = attachments.find((item) => item.id === id);
    if (!attachment) throw new ApplicationFailure("notFound");
    const sealed = await storage.get(attachment.objectKey);
    return {
      attachment,
      bytes: await this.cipher.open(context, id, sealed),
    };
  }
  async remove(session: string | undefined, id: string) {
    const storage = this.available();
    const context = await this.access.authorize(session, "ledger:write");
    const removed = await this.ledger.changeLedger(context, (state) => {
      const attachment = state.attachments.find((item) => item.id === id);
      if (!attachment) throw new ApplicationFailure("notFound");
      state.attachments = state.attachments.filter((item) => item.id !== id);
      return attachment;
    });
    // The record is already gone; a failed cleanup leaves only an unreachable sealed object.
    await storage.delete(removed.objectKey).catch(() => undefined);
    return { id };
  }
}
