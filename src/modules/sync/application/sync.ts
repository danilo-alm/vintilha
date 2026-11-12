import {
  ApplicationFailure,
  isApplicationFailure,
  type AccessContext,
  type AccountCapability,
  type IdentityAccess,
} from "@/modules/access/application/access";
import {
  syncCollections,
  type SyncChange,
  type SyncCollection,
} from "../contracts/collections";
import {
  changesQuerySchema,
  snapshotQuerySchema,
  type SyncChangesPage,
  type SyncEntity,
  type SyncEntityChange,
  type SyncSnapshot,
  type SyncWriteResult,
} from "../contracts/protocol";

export interface SyncGrant {
  context: AccessContext;
  capability: AccountCapability;
}
/** Every method runs in one tenant transaction that verifies all the given grants. */
export interface SyncRepository {
  snapshot(
    grants: readonly SyncGrant[],
    collections: readonly SyncCollection[],
  ): Promise<SyncSnapshot>;
  changes(
    grants: readonly SyncGrant[],
    readable: ReadonlySet<SyncCollection>,
    since: number,
    limit: number,
  ): Promise<SyncChangesPage>;
  entities(
    grants: readonly SyncGrant[],
    readable: ReadonlySet<SyncCollection>,
    changes: readonly SyncChange[],
  ): Promise<SyncEntityChange[]>;
}

const allCollections = Object.keys(syncCollections) as SyncCollection[];

/**
 * Entity sync (D-54): a consistent snapshot of collections, the change feed after a cursor, and
 * the entities a write changed. Each collection needs the read capability of its module.
 */
export class Sync {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: SyncRepository,
  ) {}
  /**
   * Authorizes the read capability of each collection. `strict` refuses the whole request when
   * one is missing; otherwise the collections without it are left out.
   */
  private async authorize(
    session: string | undefined,
    collections: readonly SyncCollection[],
    strict: boolean,
  ) {
    const capabilities = [
      ...new Set(collections.map((name) => syncCollections[name].read)),
    ];
    const grants: SyncGrant[] = [];
    for (const capability of capabilities)
      try {
        grants.push({
          context: await this.access.authorize(session, capability),
          capability,
        });
      } catch (error) {
        if (
          strict ||
          !isApplicationFailure(error) ||
          error.code !== "forbidden"
        )
          throw error;
      }
    if (!grants.length) throw new ApplicationFailure("forbidden");
    const allowed = new Set(grants.map((grant) => grant.capability));
    const readable = new Set(
      collections.filter((name) => allowed.has(syncCollections[name].read)),
    );
    return { grants, readable };
  }
  async snapshot(session: string | undefined, input: unknown) {
    const parsed = snapshotQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { collections } = parsed.data;
    const { grants } = await this.authorize(session, collections, true);
    return this.repository.snapshot(grants, collections);
  }
  async changes(session: string | undefined, input: unknown) {
    const parsed = changesQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { grants, readable } = await this.authorize(
      session,
      allCollections,
      false,
    );
    return this.repository.changes(
      grants,
      readable,
      parsed.data.since,
      parsed.data.limit,
    );
  }
  /** The current entity a conflict is about, so the client can show both versions. */
  async current(
    session: string | undefined,
    subject: { collection: SyncCollection; id: string },
  ): Promise<SyncEntity | null> {
    const { grants, readable } = await this.authorize(
      session,
      [subject.collection],
      true,
    );
    const [change] = await this.repository.entities(grants, readable, [
      { ...subject, version: 0, op: "upsert" },
    ]);
    return change?.entity ?? null;
  }
  /** The entities a confirmed write changed, for the `sync` field of its answer. */
  async written(
    session: string | undefined,
    committed: { cursor: number; changes: readonly SyncChange[] },
  ): Promise<SyncWriteResult> {
    const collections = [
      ...new Set(committed.changes.map((change) => change.collection)),
    ];
    const { grants, readable } = await this.authorize(
      session,
      collections,
      false,
    );
    return {
      cursor: committed.cursor,
      changes: await this.repository.entities(
        grants,
        readable,
        committed.changes,
      ),
    };
  }
}
