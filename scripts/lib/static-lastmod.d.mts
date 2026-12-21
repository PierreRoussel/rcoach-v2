export function routeFileCandidates(routePath: string): string[]
export function pageSourceFiles(routePath: string, readFile?: (file: string) => string): string[]
export function ensureFullGitHistory(
  run?: (args: string[]) => string | null,
  env?: Record<string, string | undefined>,
): boolean
export function listStaticPageLastmodByPath(
  paths: readonly string[],
  options?: { hasHistory?: () => boolean },
): Record<string, string>
