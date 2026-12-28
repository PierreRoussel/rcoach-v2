import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Navigate } from '@tanstack/react-router'
import { Download, Pause, Trash2, Upload } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { CycleHeader } from '@/components/cycle/CycleHeader'
import { ImportCopyButton } from '@/components/cycle/ImportCopyButton'
import { CycleLengthCard } from '@/components/cycle/CycleLengthCard'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { eraseWorkoutMarkers, exportCycleCopy } from '@/lib/cycle/actions'
import { eraseCycle, setPrivate } from '@/lib/cycle/private-store'
import { dayLabel, setPaused, useCycleView } from '@/lib/cycle/view'
import { clearSavedFiles } from '@/lib/device/save-file'
import { useAuth } from '@/lib/nhost/AuthProvider'

export const Route = createFileRoute('/app/suivi/reglages')({ component: CycleSettingsPage })

function Toggle({ label, help, checked, onChange }: { label: string; help: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div>
        <Label htmlFor={id} className="text-[15px]">{label}</Label>
        <p className="mt-1 mb-0 text-[13px] leading-[1.45] text-text2">{help}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} className="mt-1" />
    </div>
  )
}

function CycleSettingsPage() {
  const view = useCycleView()
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const [eraseOpen, setEraseOpen] = useState(false)
  const [eraseMarkers, setEraseMarkers] = useState(false)
  const dates = `${view.periods.length} ${view.periods.length > 1 ? 'dates' : 'date'}`

  async function erase() {
    if (!(await eraseCycle(eraseMarkers))) return
    void clearSavedFiles()
    setEraseOpen(false)
    if (!eraseMarkers || !user) {
      toast('Suivi effacé de ce téléphone.')
      return
    }
    const done = await eraseWorkoutMarkers(nhost, queryClient, user.id)
    if (done) await setPrivate({ eraseMarkersPending: false })
    toast(done ? 'Suivi effacé, en ligne aussi.' : 'Suivi effacé de ce téléphone. Les mentions en ligne partiront au retour du réseau.')
  }

  if (!view.ready) return null
  if (!view.active) return <Navigate to="/app/suivi" replace />
  const row = 'flex min-h-14 w-full items-center gap-3 text-left text-[15px] font-semibold'
  return (
    <div className="space-y-4 pb-8">
      <CycleHeader title="Réglages du cycle" back="/app/suivi" />
      <section className="divide-y divide-line rounded-[20px] bg-surface px-5 py-1.5">
        <Toggle label="Estimer mes prochaines règles" help="À couper sous contraception hormonale, enceinte ou à la ménopause." checked={view.estimateEnabled} onChange={(estimateEnabled) => void setPrivate({ estimateEnabled })} />
        <Toggle label="Afficher ailleurs dans l’app" help="Gouttes du calendrier et explication du poids." checked={view.showElsewhere} onChange={(showElsewhere) => void setPrivate({ showElsewhere })} />
        <Toggle label="Mes règles sont abondantes" help="Ajoute des idées d’aliments riches en fer dans Diète." checked={view.heavy} onChange={(heavy) => void setPrivate({ heavy })} />
      </section>
      <CycleLengthCard settings />
      <section className="rounded-[20px] bg-surface p-5">
        <h2 className="m-0 text-base font-bold">Mettre en pause</h2>
        <p className="mt-1 mb-3 text-sm leading-[1.45] text-text2">Sans question, sans durée ni rappel. Vos dates sont gardées.</p>
        <Button variant="tonal" className="w-full" onClick={() => void setPaused(!view.paused)}>
          <Pause className="size-[18px]" strokeWidth={1.75} /> {view.paused ? 'Reprendre le suivi' : 'Mettre en pause'}
        </Button>
      </section>
      <section className="rounded-[20px] bg-surface px-5 pt-5 pb-1.5">
        <h2 className="m-0 text-base font-bold">Vos données</h2>
        <p className="mt-1 mb-1 text-sm text-text2">
          {dates} sur ce téléphone. {view.lastExport ? `Dernière copie : ${dayLabel(view.lastExport)}` : 'Aucune copie.'}
        </p>
        <div className="divide-y divide-line">
          <button type="button" className={row} onClick={() => void exportCycleCopy()}><Download className="size-5 text-text2" strokeWidth={1.75} /> Exporter une copie</button>
          <ImportCopyButton>
            {(open) => <button type="button" className={row} onClick={open}><Upload className="size-5 text-text2" strokeWidth={1.75} /> Importer un fichier</button>}
          </ImportCopyButton>
          <button type="button" className={`${row} text-destructive`} onClick={() => { setEraseMarkers(false); setEraseOpen(true) }}><Trash2 className="size-5" strokeWidth={1.75} /> Tout effacer</button>
        </div>
      </section>
      <AlertDialog open={eraseOpen} onOpenChange={setEraseOpen}>
        <AlertDialogContent className="gap-3">
          <AlertDialogTitle>Tout effacer ?</AlertDialogTitle>
          <AlertDialogDescription className="text-left leading-[1.5]">
            {dates} de règles, vos symptômes et vos réponses sur la forme seront supprimés de ce téléphone. RCoach
            n’en a aucune copie : c’est définitif. Vos séances restent sur votre compte.
          </AlertDialogDescription>
          <label htmlFor="cycle-reglages-accord" className="flex items-start gap-3 py-1 text-sm leading-[1.45] text-text2">
            <Checkbox id="cycle-reglages-accord" checked={eraseMarkers} onCheckedChange={(value) => setEraseMarkers(value === true)} className="mt-0.5 size-6 shrink-0 rounded-[7px] border-line-strong" />
            Effacer aussi en ligne la mention « séance allégée ». Vos prochaines charges pourront repartir de ces séances.
          </label>
          <Button variant="tonal" onClick={() => void exportCycleCopy()}><Download className="size-[18px]" /> Exporter d’abord</Button>
          <Button variant="tonal" className="text-destructive" onClick={() => void erase()}><Trash2 className="size-[18px]" /> Tout effacer</Button>
          <Button variant="ghost" onClick={() => setEraseOpen(false)}>Annuler</Button>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
