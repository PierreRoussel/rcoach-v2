import { Link } from '@tanstack/react-router'
import { Bug, Heart, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { RoadmapCard } from '@/components/marketing/roadmap/RoadmapCard'
import { RoadmapDetailSheet } from '@/components/marketing/roadmap/RoadmapDetailSheet'
import { MyRoadmapContributions } from '@/components/marketing/roadmap/MyRoadmapContributions'
import { RoadmapSubmitDialog } from '@/components/marketing/roadmap/RoadmapSubmitDialog'
import { Button } from '@/components/ui/button'
import { ROADMAP_ITEMS } from '@/content/roadmap/items'
import { useMyProfile } from '@/hooks/useProfile'
import { useMyRoadmapVotes, useRoadmapStats, useToggleRoadmapVote } from '@/hooks/useRoadmap'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'
import {
  ROADMAP_CATEGORIES,
  ROADMAP_COLUMNS,
  columnItems,
  filterRoadmapItems,
  findRoadmapItem,
  type RoadmapCategory,
  type RoadmapStatus,
  type SubmissionKind,
} from '@/lib/roadmap/roadmap'
import { PageMeta } from '@/lib/seo/PageMeta'
import { cn } from '@/lib/utils'

export type RoadmapSearch = {
  carte?: string
  envoyer?: SubmissionKind
}

const DOT: Record<RoadmapStatus, string> = {
  idea: 'bg-prot',
  soon: 'bg-brand-accent',
  in_progress: 'bg-flame',
  shipped: 'bg-sage',
}

const SHIPPED_PREVIEW = 12

export function RoadmapView({ search }: { search: RoadmapSearch }) {
  const { isAuthenticated } = useAuth()
  const profile = useMyProfile()
  const isAdmin = isAdminProfile(profile.data)
  const stats = useRoadmapStats().data ?? {}
  const myVotes = useMyRoadmapVotes().data
  const toggleVote = useToggleRoadmapVote()

  const [category, setCategory] = useState<RoadmapCategory | null>(null)
  const [onlyMine, setOnlyMine] = useState(false)
  const [query, setQuery] = useState('')
  const [mobileColumn, setMobileColumn] = useState<RoadmapStatus>('in_progress')
  const [showAllShipped, setShowAllShipped] = useState(false)

  const visible = useMemo(
    () =>
      filterRoadmapItems(ROADMAP_ITEMS, {
        category,
        query,
        onlySlugs: onlyMine ? (myVotes ?? new Set()) : null,
      }),
    [category, query, onlyMine, myVotes],
  )

  // Ouverture pilotée en local (le lien `?carte=` ouvre la fiche au chargement) :
  // les panneaux gèrent eux-mêmes l'entrée d'historique du bouton retour.
  const [openSlug, setOpenSlug] = useState(search.carte)
  const [submitKind, setSubmitKind] = useState<SubmissionKind | null>(search.envoyer ?? null)
  const setSearch = (next: RoadmapSearch) => {
    setOpenSlug(next.carte)
    setSubmitKind(next.envoyer ?? null)
  }
  const openItem = findRoadmapItem(ROADMAP_ITEMS, openSlug)
  const loginSearch = { returnTo: `/roadmap${openSlug ? `?carte=${openSlug}` : ''}` }
  const submitLoginSearch = (kind: SubmissionKind) => ({ returnTo: `/roadmap?envoyer=${kind}` })

  const onToggleVote = (slug: string, liked: boolean) =>
    toggleVote.mutate(
      { slug, liked },
      { onError: () => toast.error('Ton j’aime n’a pas pu être enregistré, réessaie.') },
    )

  const submitButtons = (compact: boolean) =>
    (['bug', 'idea'] as const).map((kind) => {
      const label = kind === 'idea' ? 'Proposer une idée' : compact ? 'Bug' : 'Signaler un bug'
      const Icon = kind === 'idea' ? Plus : Bug
      const className = cn('px-5', compact && 'flex-1', kind === 'bug' && 'bg-surface')
      const variant = kind === 'idea' ? 'default' : 'outline'
      return isAuthenticated ? (
        <Button
          key={kind}
          type="button"
          variant={variant}
          className={className}
          onClick={() => setSearch({ envoyer: kind })}
          data-testid={`roadmap-open-${kind}${compact ? "-mobile" : ""}`}
        >
          <Icon aria-hidden />
          {label}
        </Button>
      ) : (
        <Button key={kind} asChild variant={variant} className={className} data-testid={`roadmap-open-${kind}${compact ? "-mobile" : ""}`}>
          <Link to="/auth/login" search={submitLoginSearch(kind)}>
            <Icon aria-hidden />
            {label}
          </Link>
        </Button>
      )
    })

  return (
    <>
      <PageMeta
        title="Roadmap RCoach : les fonctionnalités qui arrivent"
        description="Découvre les fonctionnalités de RCoach disponibles, en cours et à venir. Vote pour celles qui comptent pour toi, commente et propose tes idées."
        path="/roadmap"
      />

      <div className="mx-auto max-w-7xl px-4 pb-28 pt-8 md:px-8 md:pb-16 md:pt-12" data-testid="roadmap-page">
        <header className="flex flex-col gap-6 md:flex-row md:items-end">
          <div className="max-w-xl">
            <h1 className="text-3xl font-extrabold leading-[1.05] tracking-tight text-balance md:text-5xl">
              Ce qu’on construit pour toi
            </h1>
            <p className="mt-3 text-base leading-relaxed text-text2">
              Suis ce qui arrive dans RCoach, booste les fonctionnalités qui comptent pour toi avec un j’aime, et
              propose tes idées.
            </p>
          </div>
          <div className="hidden gap-2 md:ml-auto md:flex">{submitButtons(false)}</div>
        </header>

        <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filtrer par catégorie">
            <FilterChip active={!category && !onlyMine} onClick={() => { setCategory(null); setOnlyMine(false) }}>
              Tout
            </FilterChip>
            {ROADMAP_CATEGORIES.map((entry) => (
              <FilterChip
                key={entry.value}
                active={category === entry.value}
                onClick={() => setCategory(category === entry.value ? null : entry.value)}
              >
                {entry.label}
              </FilterChip>
            ))}
            {isAuthenticated ? (
              <FilterChip active={onlyMine} onClick={() => setOnlyMine(!onlyMine)}>
                <Heart className="size-3.5" aria-hidden /> Mes votes
              </FilterChip>
            ) : null}
          </div>
          <label className="relative md:ml-auto md:w-72">
            <span className="sr-only">Rechercher une fonctionnalité</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text3" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher une fonctionnalité"
              className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-4 text-sm text-foreground placeholder:text-text3"
            />
          </label>
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto md:hidden" role="tablist" aria-label="Colonnes">
          {ROADMAP_COLUMNS.map((column) => (
            <button
              key={column.status}
              type="button"
              role="tab"
              aria-selected={mobileColumn === column.status}
              onClick={() => setMobileColumn(column.status)}
              className={cn(
                'shrink-0 rounded-full bg-surface2 px-4 py-2 text-sm font-bold text-text2',
                mobileColumn === column.status && 'bg-foreground text-background',
              )}
            >
              {column.shortLabel} {visible.filter((item) => item.status === column.status).length}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-2 xl:grid-cols-4">
          {ROADMAP_COLUMNS.map((column) => {
            let cards = columnItems(visible, column.status, stats)
            const total = cards.length
            if (column.status === 'shipped' && !showAllShipped) cards = cards.slice(0, SHIPPED_PREVIEW)
            return (
              <section
                key={column.status}
                aria-labelledby={`roadmap-col-${column.status}`}
                data-testid={`roadmap-column-${column.status}`}
                className={cn(
                  'flex flex-col gap-2.5 rounded-[20px] md:bg-surface2 md:p-3.5',
                  mobileColumn !== column.status && 'hidden md:flex',
                )}
              >
                <h2 id={`roadmap-col-${column.status}`} className="hidden items-center gap-2 px-1.5 py-1 text-sm font-extrabold md:flex">
                  <span className={cn('size-2.5 rounded-full', DOT[column.status])} aria-hidden />
                  {column.label}
                  <span className="font-semibold text-text3">{total}</span>
                </h2>
                {cards.map((item) => (
                  <RoadmapCard
                    key={item.slug}
                    item={item}
                    votes={stats[item.slug]?.votes ?? 0}
                    comments={stats[item.slug]?.comments ?? 0}
                    liked={myVotes?.has(item.slug) ?? false}
                    onOpen={(slug) => setSearch({ carte: slug })}
                  />
                ))}
                {total === 0 ? <p className="px-2 py-4 text-sm text-text3">Aucune carte ne correspond.</p> : null}
                {column.status === 'shipped' && total > SHIPPED_PREVIEW && !showAllShipped ? (
                  <button type="button" className="p-2 text-sm font-bold text-brand-accent" onClick={() => setShowAllShipped(true)}>
                    Voir tout l’historique
                  </button>
                ) : null}
              </section>
            )
          })}
        </div>

        {isAuthenticated ? <MyRoadmapContributions /> : null}
      </div>

      <div className="fixed inset-x-4 bottom-4 z-30 flex gap-2 md:hidden">{submitButtons(true)}</div>

      <RoadmapDetailSheet
        item={openItem}
        votes={openItem ? (stats[openItem.slug]?.votes ?? 0) : 0}
        liked={openItem ? (myVotes?.has(openItem.slug) ?? false) : false}
        isAdmin={isAdmin}
        loginSearch={loginSearch}
        onToggleVote={onToggleVote}
        onClose={() => setSearch({})}
      />

      <RoadmapSubmitDialog
        kind={isAuthenticated ? submitKind : null}
        items={ROADMAP_ITEMS}
        onKindChange={(kind) => setSearch({ envoyer: kind })}
        onClose={() => setSearch({})}
        onOpenItem={(slug) => setSearch({ carte: slug })}
        onSubmitted={() => setSearch({})}
      />
    </>
  )
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm text-text2',
        active && 'border-foreground bg-foreground text-background',
      )}
    >
      {children}
    </button>
  )
}
