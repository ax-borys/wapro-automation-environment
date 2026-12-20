export type SyncCursor = {
   lastSyncUpdatedAt: Date;
};

export type SerializedSyncCursor = Record<keyof SyncCursor, string>;

/** The only place that builds a cursor, so its shape stays inside this package. */
export const createCursor = (lastSyncUpdatedAt: Date): SyncCursor => ({
   lastSyncUpdatedAt,
});

export const serializeSyncCursor = (
   cursor: SyncCursor,
): SerializedSyncCursor => ({
   lastSyncUpdatedAt: cursor.lastSyncUpdatedAt.toISOString(),
});

export const parseSyncCursor = (
   serializedCursor: SerializedSyncCursor,
): SyncCursor => createCursor(new Date(serializedCursor.lastSyncUpdatedAt));
