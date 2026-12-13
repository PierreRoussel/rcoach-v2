import type { MDXComponents } from 'mdx/types'

import { AppScreenshot } from '@/components/marketing/mdx/AppScreenshot'
import { MdxH2 } from '@/components/marketing/mdx/MdxH2'

export const marketingMdxComponents: MDXComponents = {
  AppScreenshot,
  h2: MdxH2,
}