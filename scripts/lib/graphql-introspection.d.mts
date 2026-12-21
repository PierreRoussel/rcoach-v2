export const ANONYMOUS_INTROSPECTION_QUERY: string

export function isIntrospectionOpen(payload: unknown): boolean

export function probeAnonymousIntrospection(
  endpoint: string,
  fetchImpl?: typeof fetch,
): Promise<{ open: boolean; status: number; payload: unknown }>
