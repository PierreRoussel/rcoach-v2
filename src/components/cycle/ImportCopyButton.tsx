import { type ReactNode, useId, useRef, useState } from 'react'
import { toast } from 'sonner'

import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { activateCycle } from '@/lib/cycle/actions'
import { COPY_MAX_BYTES, copyConflicts, mergeCopy, parseCopy } from '@/lib/cycle/copy-file'
import { usePrivateStore } from '@/lib/cycle/private-store'
import { dayLabel, keyOf } from '@/lib/cycle/view'

type Copy = NonNullable<ReturnType<typeof parseCopy>>
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

/** Importe une copie : vérifiée, résumée, puis fusionnée en une seule fois. */
export function ImportCopyButton({ children, disabled }: { children: (open: () => void) => ReactNode; disabled?: () => string | null }) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [copy, setCopy] = useState<Copy | null>(null)
  const [keep, setKeep] = useState<'phone' | 'file'>('phone')
  const [agreed, setAgreed] = useState(false)
  const [missing, setMissing] = useState(false)
  const periods = usePrivateStore((state) => state.periods)
  const conflicts = copy ? copyConflicts(periods, copy.periods).length : 0
  const symptomDays = copy ? Object.values(copy.symptoms).filter((names) => names.length > 0).length : 0

  async function read(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = ''
    if (!file) return
    const parsed = file.size <= COPY_MAX_BYTES ? parseCopy(await file.text().catch(() => ''), keyOf(new Date())) : null
    if (!parsed) {
      toast.error('Ce fichier n’est pas une copie RCoach valide. Rien n’a été modifié.')
      return
    }
    setKeep('phone')
    setAgreed(false)
    setMissing(false)
    setCopy(parsed)
  }

  async function confirm() {
    if (!copy) return
    if (!agreed) {
      setMissing(true)
      return
    }
    const done = await activateCycle(mergeCopy(usePrivateStore.getState(), copy, keep))
    setCopy(null)
    if (done) toast('Copie importée.')
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-label="Fichier de copie"
        onChange={(event) => void read(event.target.files?.[0])}
      />
      {children(() => {
        const refusal = disabled?.()
        if (refusal) toast.error(refusal)
        else inputRef.current?.click()
      })}
      <AlertDialog open={copy != null} onOpenChange={(open) => { if (!open) setCopy(null) }}>
        <AlertDialogContent className="gap-3">
          <AlertDialogTitle>Importer cette copie ?</AlertDialogTitle>
          <AlertDialogDescription className="text-left leading-[1.5]">
            {copy ? (
              <>
                {plural(copy.periods.length, 'date de règles', 'dates de règles')}
                {copy.periods.length ? `, du ${dayLabel(copy.periods[0]!.start, 'd MMM yyyy')} au ${dayLabel(copy.periods.at(-1)!.start, 'd MMM yyyy')}` : ''}
                {`, et ${plural(symptomDays, 'jour noté', 'jours notés')}. Elles s’ajoutent à ce que contient ce téléphone.`}
              </>
            ) : null}
          </AlertDialogDescription>
          {conflicts > 0 ? (
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 text-sm font-semibold">
                {plural(conflicts, 'date diffère', 'dates diffèrent')}. Laquelle garder ?
              </legend>
              <RadioGroup value={keep} onValueChange={(value) => setKeep(value as 'phone' | 'file')}>
                {([['phone', 'Celle de ce téléphone'], ['file', 'Celle du fichier']] as const).map(([value, label]) => (
                  <div key={value} className="flex min-h-11 items-center gap-3">
                    <RadioGroupItem id={`${id}-${value}`} value={value} />
                    <Label htmlFor={`${id}-${value}`} className="text-sm">{label}</Label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>
          ) : null}
          <label htmlFor={`${id}-accord`} className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <Checkbox id={`${id}-accord`} checked={agreed} onCheckedChange={(v) => { setAgreed(v === true); setMissing(false) }} className="size-6 shrink-0 rounded-[7px] border-line-strong" />
            J’accepte de garder ces données sur ce téléphone
          </label>
          {missing ? <p role="alert" className="m-0 text-sm text-destructive">Cochez la case pour importer la copie.</p> : null}
          <Button variant="pill" onClick={() => void confirm()}>Importer</Button>
          <Button variant="ghost" onClick={() => setCopy(null)}>Annuler</Button>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
