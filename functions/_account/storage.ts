import { graphqlAdminRequest, resolveNhostEndpoints } from '../_exercise/hasura.ts'
import { PERSONAL_STORAGE_BUCKETS } from './account-deletion.ts'

export async function listPersonalStorageFileIds(userId: string): Promise<string[]> {
  const data = await graphqlAdminRequest<{ files: Array<{ id: string }> }>(
    `query PersonalFiles($userId: uuid!, $buckets: [String!]!) {
      files(where: { uploadedByUserId: { _eq: $userId }, bucketId: { _in: $buckets } }) {
        id
      }
    }`,
    { userId, buckets: [...PERSONAL_STORAGE_BUCKETS] },
  )
  return data.files.map((file) => file.id)
}

/** Supprime l'objet et ses métadonnées via hasura-storage (un 404 vaut suppression). */
export async function deleteStorageFile(fileId: string): Promise<void> {
  const { storageUrl, adminSecret } = resolveNhostEndpoints()
  const response = await fetch(`${storageUrl}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { 'x-hasura-admin-secret': adminSecret },
  })

  if (!response.ok && response.status !== 404) {
    throw new Error(`Storage delete failed (${response.status}).`)
  }
}
