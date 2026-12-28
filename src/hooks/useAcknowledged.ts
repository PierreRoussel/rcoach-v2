import { useCallback, useState } from 'react'

const PREFIX = 'group-class:'

function read(key: string): boolean {
  try {
    return localStorage.getItem(PREFIX + key) !== null
  } catch {
    return false
  }
}

/** Bandeaux « horaire modifié » et « cours annulé » déjà lus sur cet appareil. */
export function useAcknowledged() {
  const [, setVersion] = useState(0)
  const acknowledge = useCallback((key: string) => {
    try {
      localStorage.setItem(PREFIX + key, '1')
    } catch {
      // Stockage bloqué : le bandeau reviendra, sans conséquence.
    }
    setVersion((value) => value + 1)
  }, [])
  return { isAcknowledged: read, acknowledge }
}
