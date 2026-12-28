import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

import { groupClassPathFromUrl } from '@/lib/group-class/urls'
import { parseOAuthCallbackUrl } from '@/lib/auth/oauth-callback-url'

export function OAuthCallbackListener() {
  const router = useRouter()

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      return
    }

    let active = true

    const handleCallbackUrl = async (url: string) => {
      const callback = parseOAuthCallbackUrl(url)
      if (!callback) {
        const path = groupClassPathFromUrl(url)
        if (path) router.history.push(path)
        return
      }

      try {
        await Browser.close()
      } catch {
        // Browser may already be closed.
      }

      await router.navigate({
        to: '/auth/verify',
        search: {
          code: callback.code,
          refreshToken: callback.refreshToken,
          flow: callback.flow,
          error: callback.error,
          errorDescription: callback.errorDescription,
        },
      })
    }

    const listenerPromise = App.addListener('appUrlOpen', ({ url }) => {
      void handleCallbackUrl(url)
    })

    void App.getLaunchUrl().then((launchUrl) => {
      if (!active || !launchUrl?.url) {
        return
      }

      void handleCallbackUrl(launchUrl.url)
    })

    return () => {
      active = false
      void listenerPromise.then((listener) => listener.remove())
    }
  }, [router])

  return null
}
