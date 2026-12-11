import { useCallback, useRef, type MouseEvent, type PointerEvent } from 'react'

const DEFAULT_DELAY_MS = 500
const MOVE_THRESHOLD_PX = 10

type LongPressHandlers = {
  onPointerDown: (event: PointerEvent) => void
  onPointerMove: (event: PointerEvent) => void
  onPointerUp: (event: PointerEvent) => void
  onPointerCancel: (event: PointerEvent) => void
  onContextMenu: (event: MouseEvent | PointerEvent) => void
}

type UseLongPressOptions = {
  delayMs?: number
  disabled?: boolean
  onLongPress: () => void
}

/**
 * Pointer-based long-press for touch + mouse. Cancels on movement or early release.
 * Suppresses the following click after a successful long-press.
 */
export function useLongPress({
  delayMs = DEFAULT_DELAY_MS,
  disabled = false,
  onLongPress,
}: UseLongPressOptions): LongPressHandlers {
  const timerRef = useRef<number | null>(null)
  const startRef = useRef<{ x: number; y: number } | null>(null)
  const didLongPressRef = useRef(false)

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const reset = useCallback(() => {
    clearTimer()
    startRef.current = null
  }, [clearTimer])

  const onPointerDown = useCallback(
    (event: PointerEvent) => {
      if (disabled || event.button !== 0) {
        return
      }

      // Ignore long-press that starts on interactive controls.
      const target = event.target
      if (
        target instanceof Element &&
        target.closest('button, a, input, textarea, select, [role="button"]')
      ) {
        return
      }

      didLongPressRef.current = false
      startRef.current = { x: event.clientX, y: event.clientY }
      clearTimer()
      timerRef.current = window.setTimeout(() => {
        didLongPressRef.current = true
        onLongPress()
        reset()
      }, delayMs)
    },
    [clearTimer, delayMs, disabled, onLongPress, reset],
  )

  const onPointerMove = useCallback(
    (event: PointerEvent) => {
      if (!startRef.current || timerRef.current == null) {
        return
      }

      const dx = Math.abs(event.clientX - startRef.current.x)
      const dy = Math.abs(event.clientY - startRef.current.y)
      if (dx > MOVE_THRESHOLD_PX || dy > MOVE_THRESHOLD_PX) {
        reset()
      }
    },
    [reset],
  )

  const onPointerUp = useCallback(
    (event: PointerEvent) => {
      if (didLongPressRef.current) {
        event.preventDefault()
        event.stopPropagation()
        // Swallow the synthetic click that follows a long-press.
        const swallowClick = (clickEvent: Event) => {
          clickEvent.preventDefault()
          clickEvent.stopPropagation()
          window.removeEventListener('click', swallowClick, true)
        }
        window.addEventListener('click', swallowClick, true)
        window.setTimeout(() => {
          window.removeEventListener('click', swallowClick, true)
        }, 500)
        didLongPressRef.current = false
      }
      reset()
    },
    [reset],
  )

  const onPointerCancel = useCallback(() => {
    reset()
  }, [reset])

  const onContextMenu = useCallback((event: MouseEvent | PointerEvent) => {
    // Desktop right-click / long-press context menu → same action sheet.
    event.preventDefault()
    if (!disabled) {
      onLongPress()
    }
  }, [disabled, onLongPress])

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onContextMenu,
  }
}
