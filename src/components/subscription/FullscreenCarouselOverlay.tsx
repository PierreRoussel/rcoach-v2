import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from '@/components/ui/carousel'
import { cn } from '@/lib/utils'

type FullscreenCarouselOverlayProps = {
  open: boolean
  ariaLabel: string
  backgroundClassName?: string
  slides: ReactNode[]
  footer?: ReactNode
  onDismissLastStep?: () => void
}

export function FullscreenCarouselOverlay({
  open,
  ariaLabel,
  backgroundClassName = 'bg-bg',
  slides,
  footer,
  onDismissLastStep,
}: FullscreenCarouselOverlayProps) {
  const [api, setApi] = useState<CarouselApi>()
  const [selectedIndex, setSelectedIndex] = useState(0)
  const stepCount = slides.length
  const isLastStep = selectedIndex === stepCount - 1

  useEffect(() => {
    if (!api) {
      return
    }

    const onSelect = () => {
      setSelectedIndex(api.selectedScrollSnap())
    }

    onSelect()
    api.on('select', onSelect)

    return () => {
      api.off('select', onSelect)
    }
  }, [api])

  useEffect(() => {
    if (!open) {
      setSelectedIndex(0)
      api?.scrollTo(0)
    }
  }, [api, open])

  useEffect(() => {
    if (!open || !onDismissLastStep) {
      return
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && isLastStep) {
        onDismissLastStep()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isLastStep, onDismissLastStep, open])

  if (!open) {
    return null
  }

  return (
    <div
      className={cn(
        'fixed inset-0 z-[70] flex flex-col',
        backgroundClassName,
        'animate-workout-celebration-enter',
      )}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div className="relative flex min-h-0 flex-1 flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <Carousel
          setApi={setApi}
          opts={{ align: 'start', loop: false }}
          className="flex min-h-0 w-full flex-1 flex-col justify-center"
        >
          <CarouselContent className="ml-0 h-full items-stretch">
            {slides.map((slide, index) => (
              <CarouselItem
                key={index}
                className="flex basis-full flex-col justify-center pl-0"
              >
                {slide}
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>

        <div className="relative z-10 mt-6 flex flex-col items-center gap-4">
          <div className="flex items-center justify-center gap-2">
            {Array.from({ length: stepCount }).map((_, index) => (
              <button
                key={index}
                type="button"
                className={cn(
                  'h-2 rounded-full transition-all duration-300',
                  index === selectedIndex
                    ? 'w-6 bg-accent-ui'
                    : 'w-2 bg-surface2',
                )}
                aria-label={`Étape ${index + 1}`}
                onClick={() => api?.scrollTo(index)}
              />
            ))}
          </div>

          {!isLastStep ? (
            <Button
              type="button"
              variant="tonal"
              className="px-10"
              onClick={() => api?.scrollNext()}
            >
              Suivant
            </Button>
          ) : null}

          {footer}
        </div>
      </div>
    </div>
  )
}
