export const PLAY_MAX_VERSION_CODE: number
export function parseGradleExt(text: string): Record<string, string | number>
export function parseDefaultConfig(text: string): {
  applicationId?: string
  versionCode?: string
  versionName?: string
}
export function resolveGradleExpression(
  expression: string | undefined,
  ext: Record<string, string | number>,
): string | number | undefined

interface ResolvedModule {
  applicationId?: string
  versionCode?: string | number
  versionName?: string | number
  raw: ReturnType<typeof parseDefaultConfig>
}

export function checkAndroidVersions(sources: { variables: string; app: string; wear: string }): {
  ok: boolean
  errors: string[]
  phone: ResolvedModule
  wear: ResolvedModule
}
