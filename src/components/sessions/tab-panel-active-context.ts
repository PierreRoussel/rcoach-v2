import { createContext, useContext } from 'react'

export const TabPanelActiveContext = createContext(true)

export function useTabPanelActive() {
  return useContext(TabPanelActiveContext)
}
