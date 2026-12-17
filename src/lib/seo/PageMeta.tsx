import { Helmet } from 'react-helmet-async'

import { SITE_DEFAULT_OG_IMAGE, SITE_NAME, absoluteUrl } from '@/lib/seo/site'

type PageMetaProps = {
  title: string
  description: string
  path: string
  ogImage?: string
  ogType?: 'website' | 'article'
  noIndex?: boolean
  /** Avec `noIndex` : laisser les robots suivre les liens (`noindex, follow`). */
  followLinks?: boolean
  /** Articles (`ogType="article"`) : dates ISO AAAA-MM-JJ → article:published_time / modified_time. */
  publishedTime?: string
  modifiedTime?: string
  /** Mots-clés FR ciblés AEO (macros, poids, séances) — optionnel. */
  keywords?: string
}

export function PageMeta({
  title,
  description,
  path,
  ogImage = SITE_DEFAULT_OG_IMAGE,
  ogType = 'website',
  noIndex = false,
  followLinks = false,
  publishedTime,
  modifiedTime,
  keywords,
}: PageMetaProps) {
  const canonical = absoluteUrl(path)
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} — ${SITE_NAME}`
  const imageUrl = ogImage.startsWith('http') ? ogImage : absoluteUrl(ogImage)

  return (
    <Helmet>
      <html lang="fr" />
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {keywords ? <meta name="keywords" content={keywords} /> : null}
      <link rel="canonical" href={canonical} />
      <link rel="alternate" type="text/plain" href={absoluteUrl('/llms.txt')} title="llms.txt" />
      {noIndex ? (
        <meta name="robots" content={followLinks ? 'noindex, follow' : 'noindex, nofollow'} />
      ) : null}
      <meta property="og:locale" content="fr_FR" />
      <meta property="og:type" content={ogType} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={imageUrl} />
      {ogType === 'article' && publishedTime ? (
        <meta property="article:published_time" content={publishedTime} />
      ) : null}
      {ogType === 'article' && (modifiedTime ?? publishedTime) ? (
        <meta property="article:modified_time" content={modifiedTime ?? publishedTime} />
      ) : null}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={imageUrl} />
    </Helmet>
  )
}
