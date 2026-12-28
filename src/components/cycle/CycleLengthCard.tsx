import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { BREAK_DAYS, MIN_CYCLE_DAYS } from '@/lib/cycle/cycle'
import { setPrivate } from '@/lib/cycle/private-store'
import { rangeLabel, useCycleView } from '@/lib/cycle/view'

const DAYS = Array.from({ length: BREAK_DAYS - MIN_CYCLE_DAYS + 1 }, (_, i) => MIN_CYCLE_DAYS + i)

function DaysSelect({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] text-text2">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 w-full rounded-2xl border border-line-strong bg-surface2 px-3 text-[15px] font-semibold text-foreground">
        <option value="">Choisir</option>
        {DAYS.map((n) => <option key={n} value={n}>{n} jours</option>)}
      </select>
    </div>
  )
}

/** Durée de ses cycles, dite avec ses mots. Aucune valeur n'est proposée d'avance. */
export function CycleLengthCard({ settings = false }: { settings?: boolean }) {
  const { declared, profile } = useCycleView()
  const [shortest, setShortest] = useState(declared ? String(declared.shortest) : '')
  const [longest, setLongest] = useState(declared ? String(declared.longest) : '')
  const both = [Number(shortest || longest), Number(longest || shortest)]
  const next = shortest || longest ? { shortest: Math.min(...both), longest: Math.max(...both) } : null
  const unchanged = next?.shortest === declared?.shortest && next?.longest === declared?.longest

  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-5">
      <div>
        <h2 className="m-0 text-base font-bold">{settings ? 'Durée de mes cycles' : 'Vos cycles durent combien de jours ?'}</h2>
        <p className="mt-1 mb-0 text-sm leading-[1.5] text-text2">
          {settings && profile.source === 'noted' && profile.range
            ? `L’app suit vos ${profile.lengths.length} derniers cycles notés : ${rangeLabel(profile.range)}. La durée indiquée ici ne sert plus que de repère.`
            : 'Du premier jour des règles au premier jour des suivantes. Vos dates notées prendront ensuite le relais.'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <DaysSelect label="Le plus court" value={shortest} onChange={setShortest} />
        <DaysSelect label="Le plus long" value={longest} onChange={setLongest} />
      </div>
      {settings ? (
        <Button variant="tonal" disabled={unchanged} onClick={() => void setPrivate({ declared: next })}>Enregistrer</Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="tonal" disabled={!next} onClick={() => void setPrivate({ declared: next })}>Enregistrer</Button>
          <Button variant="ghost" onClick={() => void setPrivate({ declareSkipped: true })}>Je ne sais pas</Button>
        </div>
      )}
    </section>
  )
}
