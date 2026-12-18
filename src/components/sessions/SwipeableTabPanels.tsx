import useEmblaCarousel from 'embla-carousel-react'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

import { expandMountedIndices, setsAreEqual } from '@/components/sessions/swipeable-tab-mount'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

const TabPanelActiveContext = createContext(true)

export function useTabPanelActive() {
  return useContext(TabPanelActiveContext)
}

export type SwipeableTabDefinition<T extends string> = {
  id: T
  label: string
  panel: ReactNode
}

type SwipeableTabPanelsProps<T extends string> = {
  value: T
  onChange: (value: T) => void
  tabs: SwipeableTabDefinition<T>[]
  className?: string
}

export function SwipeableTabPanels<T extends string>({
  value,
  onChange,
  tabs,
  className,
}: SwipeableTabPanelsProps<T>) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const activeIndex = tabs.findIndex((tab) => tab.id === value)
  const resolvedIndex = activeIndex >= 0 ? activeIndex : 0
  const [activeTabId, setActiveTabId] = useState(value)
  // Voisins montés à la première interaction (appui sur le carrousel, changement d'onglet).
  const [neighborsReady, setNeighborsReady] = useState(false)
  const [mountedIndices, setMountedIndices] = useState(
    () => expandMountedIndices(new Set(), resolvedIndex, tabs.length, false),
  )

  const [carouselRef, api] = useEmblaCarousel({
    loop: false,
    align: 'start',
    containScroll: 'trimSnaps',
    duration: prefersReducedMotion ? 0 : 20,
    dragFree: false,
    watchDrag: true,
  })

  useEffect(() => {
    setActiveTabId(value)
  }, [value])

  useEffect(() => {
    setMountedIndices((current) => {
      const next = expandMountedIndices(current, resolvedIndex, tabs.length, neighborsReady)
      return setsAreEqual(current, next) ? current : next
    })
  }, [resolvedIndex, tabs.length, neighborsReady])

  useEffect(() => {
    if (!api || neighborsReady) {
      return
    }

    const prepareSwipe = () => setNeighborsReady(true)
    api.on('pointerDown', prepareSwipe)
    return () => {
      api.off('pointerDown', prepareSwipe)
    }
  }, [api, neighborsReady])

  const syncFromSwipe = useCallback(() => {
    if (!api) {
      return
    }

    const index = api.selectedScrollSnap()
    const tab = tabs[index]
    if (!tab) {
      return
    }

    setActiveTabId(tab.id)
    if (tab.id !== value) {
      onChange(tab.id)
    }
  }, [api, onChange, tabs, value])

  useEffect(() => {
    if (!api) {
      return
    }

    api.on('select', syncFromSwipe)
    return () => {
      api.off('select', syncFromSwipe)
    }
  }, [api, syncFromSwipe])

  useEffect(() => {
    if (!api || api.selectedScrollSnap() === resolvedIndex) {
      return
    }

    api.scrollTo(resolvedIndex, !prefersReducedMotion)
  }, [api, prefersReducedMotion, resolvedIndex])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [value])

  function handleTabChange(next: string) {
    if (next === activeTabId) {
      return
    }

    const tab = tabs.find((item) => item.id === next)
    if (!tab) {
      return
    }

    const index = tabs.findIndex((item) => item.id === tab.id)
    setNeighborsReady(true)
    setActiveTabId(tab.id)
    api?.scrollTo(index, !prefersReducedMotion)
    if (tab.id !== value) {
      onChange(tab.id)
    }
  }

  return (
    <Tabs value={activeTabId} onValueChange={handleTabChange} className={cn('gap-4', className)}>
      <TabsList className="grid h-auto w-full grid-cols-3 rounded-2xl bg-surface p-1">
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.id}
            value={tab.id}
            className="min-h-11 rounded-2xl py-2 text-sm font-semibold text-foreground data-[state=active]:bg-surface2 data-[state=active]:font-bold data-[state=active]:text-foreground dark:data-[state=active]:bg-surface2 dark:data-[state=active]:text-foreground"
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <div ref={carouselRef} className="overflow-hidden touch-pan-y">
        <div className="flex">
          {tabs.map((tab, index) => (
            // Panneaux toujours montés (carrousel) : `role="tabpanel"` relié à son onglet ;
            // les panneaux hors écran sont `inert` (ni lecteur d'écran, ni Tab clavier).
            <TabsContent
              key={tab.id}
              value={tab.id}
              forceMount
              inert={tab.id !== value}
              className="min-w-0 shrink-0 grow-0 basis-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            >
              <TabPanelActiveContext.Provider value={tab.id === value}>
                {mountedIndices.has(index) ? tab.panel : null}
              </TabPanelActiveContext.Provider>
            </TabsContent>
          ))}
        </div>
      </div>
    </Tabs>
  )
}
