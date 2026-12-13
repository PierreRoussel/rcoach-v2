import type { MDXComponents } from 'mdx/types'

import { marketingMdxComponents } from '@/components/marketing/mdx/mdx-components'

export function useMDXComponents(): MDXComponents {
  return marketingMdxComponents
}