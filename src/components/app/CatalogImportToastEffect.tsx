import { useEffect, useRef } from 'react'
import { toast } from 'sonner'

import { Toaster } from '@/components/ui/sonner'
import { consumeCatalogImportToastMessage } from '@/lib/catalog/workout-generator-storage'

/** Affiche le toast post-import générateur (sessionStorage, une fois). */
export function CatalogImportToastEffect() {
  const shownRef = useRef(false)

  useEffect(() => {
    if (shownRef.current) {
      return
    }
    const message = consumeCatalogImportToastMessage()
    if (!message) {
      return
    }
    shownRef.current = true
    toast(message, { duration: 6000 })
  }, [])

  return <Toaster position="top-center" />
}