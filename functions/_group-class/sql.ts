import { graphqlAdminRequest } from '../_exercise/hasura.ts'

export type SqlValue = Record<string, unknown> & { error?: string }

/** Fonctions SQL réservées au serveur (aucune permission de rôle). */
export const LIVE_MEDIA = `mutation GroupClassLiveMedia($op: String!, $input: jsonb!) {
  group_class_live_media(args: { p_op: $op, p_input: $input }) { value }
}`
export const GUEST = `mutation GroupClassGuest($action: String!, $input: jsonb!) {
  group_class_guest(args: { p_action: $action, p_input: $input }) { value }
}`
export const LIVE_READY = `mutation SetGroupClassLiveReady($ready: Boolean!) {
  set_group_class_live_ready(args: { p_ready: $ready }) { value }
}`

export async function adminValue(document: string, variables: Record<string, unknown>): Promise<SqlValue> {
  const data = await graphqlAdminRequest<Record<string, { value: SqlValue }>>(document, variables)
  return Object.values(data)[0].value
}

export const liveMedia = (op: string, input: Record<string, unknown>) => adminValue(LIVE_MEDIA, { op, input })
