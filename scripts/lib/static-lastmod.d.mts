export function routeFileCandidates(routePath: string): string[]
export function pageSourceFiles(routePath: string, readFile?: (file: string) => string): string[]
export function listStaticPageLastmodByPath(paths: readonly string[]): Record<string, string>
