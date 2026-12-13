import type { ComponentPropsWithoutRef } from 'react'

import { slugifyBlogHeading } from '@/lib/seo/blog-headings'

export function MdxH2({ children, className, ...props }: ComponentPropsWithoutRef<'h2'>) {
  const text =
    typeof children === 'string'
      ? children
      : Array.isArray(children)
        ? children.map((child) => (typeof child === 'string' ? child : '')).join('')
        : ''
  const id = slugifyBlogHeading(text)
  return (
    <h2 id={id} className={className} {...props}>
      {children}
    </h2>
  )
}