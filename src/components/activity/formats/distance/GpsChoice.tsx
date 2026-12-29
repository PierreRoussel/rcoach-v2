import type { TrackerStatus } from '@rcoach/capacitor-activity-tracker'
import { useEffect, useRef, useState } from 'react'

import type { DistanceSetup } from '@/components/activity/formats/distance/setup'
import { SignalPill } from '@/components/activity/formats/distance/SignalPill'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { hasTracker, tracker } from '@/lib/activity/gps/tracker'
import { cn } from '@/lib/utils'

/** Au-delà, le point ne compterait pas dans la distance. */
const READY_ACCURACY = 30
/** Sous cette longueur, l'erreur du GPS pèse trop sur le temps d'une répétition. */
const MIN_REPEAT = 400

/** Relu au retour des réglages d'Android. */
function useTrackerStatus() {
  const [status, setStatus] = useState<TrackerStatus | null>(null)
  useEffect(() => {
    if (!hasTracker()) return
    const read = () => {
      if (document.visibilityState === 'visible') void tracker().status().then(setStatus, () => undefined)
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])
  return [status, setStatus] as const
}

function useSignal(searching: boolean) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!searching) return
    const listener = tracker().addListener('signal', ({ accuracy }) => setReady(accuracy <= READY_ACCURACY))
    void tracker().startSearch().catch(() => undefined)
    return () => {
      setReady(false)
      void listener.then((handle) => handle.remove())
      void tracker().stopSearch().catch(() => undefined)
    }
  }, [searching])
  return ready
}

/** « GPS » ou « Sans GPS », en haut de « Préparer ». Rien si la version ou le téléphone n'a pas de GPS. */
export default function GpsChoice({ setup, onChange }: { setup: DistanceSetup; onChange: (gps: boolean) => void }) {
  const [status, setStatus] = useTrackerStatus()
  const [explaining, setExplaining] = useState(false)
  const [asking, setAsking] = useState(false)
  const allowed = status?.supported === true && status.permission === 'granted'
  const ready = useSignal(setup.gps && allowed && status.locationOn)
  const turnOff = useRef(() => onChange(false))
  useEffect(() => {
    turnOff.current = () => onChange(false)
  })
  // Choix gardé de la dernière fois, mais autorisation retirée depuis : on repart sans GPS.
  const stale = setup.gps && status !== null && !allowed
  useEffect(() => {
    if (stale) turnOff.current()
  }, [stale])

  if (!status?.supported) return null

  const refused = status.permission === 'denied' || status.permission === 'approximate'

  async function allow() {
    setAsking(true)
    try {
      const next = await tracker().requestAccess()
      setStatus(next)
      if (next.permission === 'granted') {
        onChange(true)
        setExplaining(false)
      }
    } catch {
      setExplaining(false)
    } finally {
      setAsking(false)
    }
  }

  return (
    <>
      <div role="group" aria-label="Mesure de la distance" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
        {[true, false].map((gps) => (
          <button
            key={String(gps)}
            type="button"
            aria-pressed={setup.gps === gps}
            onClick={() => {
              if (gps && !allowed) setExplaining(true)
              else onChange(gps)
            }}
            className={cn(
              'min-h-11 rounded-xl text-sm font-bold outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
              setup.gps === gps ? 'bg-(--sport) text-bg' : 'text-text2',
            )}
          >
            {gps ? 'GPS' : 'Sans GPS'}
          </button>
        ))}
      </div>

      {setup.gps ? (
        <section className="space-y-3 rounded-[20px] bg-surface p-5" aria-label="Signal GPS">
          <SignalPill state={!status.locationOn ? 'off' : ready ? 'ready' : 'searching'} />
          <p className="text-sm text-text2">
            {status.locationOn
              ? 'Tes kilomètres se comptent seuls, même écran éteint.'
              : 'La localisation est coupée dans les réglages de ton téléphone.'}
          </p>
          {status.locationOn ? null : (
            <Button type="button" variant="soft" className="w-full bg-surface2" onClick={() => void tracker().openSettings()}>
              Ouvrir les réglages
            </Button>
          )}
          {setup.mode === 'intervals' && setup.workKind === 'distance' && setup.workM < MIN_REPEAT ? (
            <p className="text-sm text-text2">
              Sous {MIN_REPEAT} m, le GPS manque de précision : sur piste, « Sans GPS » est plus juste.
            </p>
          ) : null}
        </section>
      ) : null}

      <Drawer open={explaining} onOpenChange={setExplaining}>
        <DrawerContent>
          <DrawerHeader className="text-left">
            <DrawerTitle className="text-xl font-bold">Mesurer avec le GPS</DrawerTitle>
            <DrawerDescription className="text-base text-foreground">
              RCoach utilise ta position pour mesurer ta distance et dessiner ton tracé, même quand l’app est fermée ou
              que l’écran est éteint. Seulement pendant une séance GPS.
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 px-4 pb-6">
            <p className="text-base">Le tracé reste sur ton téléphone, sauf si tu partages son image.</p>
            {refused ? (
              <p role="alert" className="text-sm text-destructive">
                {status.permission === 'approximate'
                  ? 'Android ne donne à RCoach qu’une position approximative. Choisis « Position exacte » pour mesurer une distance.'
                  : 'La position est refusée à RCoach. Tu peux l’autoriser dans les réglages d’Android.'}
              </p>
            ) : null}
            <div className="grid gap-2">
              <Button type="button" variant="pill" disabled={asking} onClick={() => void allow()}>
                Autoriser
              </Button>
              {refused ? (
                <Button type="button" variant="soft" className="h-14 rounded-full" onClick={() => void tracker().openSettings()}>
                  Ouvrir les réglages
                </Button>
              ) : null}
              <Button
                type="button"
                variant="soft"
                className="h-14 rounded-full text-base"
                onClick={() => {
                  onChange(false)
                  setExplaining(false)
                }}
              >
                Continuer sans GPS
              </Button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
