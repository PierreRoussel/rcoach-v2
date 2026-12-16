import { db, type SessionImportDraft } from '@/lib/db/dexie'

export const IMPORT_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000

export async function saveImportDraft(
  draft: Omit<SessionImportDraft, 'createdAt' | 'updatedAt'> & { createdAt?: number },
) {
  const now = Date.now()
  await db.importDrafts.put({ ...draft, createdAt: draft.createdAt ?? now, updatedAt: now })
}

export async function loadImportDraft(id: string, userId: string) {
  const draft = await db.importDrafts.get(id)
  if (!draft || draft.userId !== userId) return null
  if (Date.now() - draft.updatedAt > IMPORT_DRAFT_TTL_MS) {
    await db.importDrafts.delete(id)
    return null
  }
  return draft
}

export async function latestImportDraft(userId: string) {
  const drafts = await db.importDrafts.where('userId').equals(userId).sortBy('updatedAt')
  const latest = drafts.at(-1)
  if (!latest || Date.now() - latest.updatedAt > IMPORT_DRAFT_TTL_MS) return null
  return latest
}

export async function deleteImportDraft(id: string) {
  await db.importDrafts.delete(id)
}

/** Purge des brouillons de plus de 7 jours. */
export async function purgeExpiredImportDrafts(now = Date.now()) {
  await db.importDrafts.where('updatedAt').below(now - IMPORT_DRAFT_TTL_MS).delete()
}
