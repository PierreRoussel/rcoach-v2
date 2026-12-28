export function versionOf(name: string): number
export function missingReferences(
  metadata: { tables: unknown[]; functions: unknown[] },
  schema: { columns: string[]; functions: string[] },
): string[]
