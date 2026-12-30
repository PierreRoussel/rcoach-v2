import { useEffect } from 'react'

import { startActivityWatchSync } from '@/components/activity/watch-sync'

export default function ActivityWatchSync() {
  useEffect(startActivityWatchSync, [])
  return null
}
