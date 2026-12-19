import { useId, useState } from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  AFFILIATE_RULES,
  formatEuros,
  simulateAthleteEarnings,
  simulateCoachEarnings,
} from '@/lib/affiliate/earnings'

export type AffiliateAudience = 'coach' | 'athlete'

type Props = {
  defaultAudience?: AffiliateAudience
}

/** Simulateur public : combien un coach ou un athlète gagne en parrainant. */
export function AffiliateEarningsSimulator({ defaultAudience = 'coach' }: Props) {
  return (
    <Tabs defaultValue={defaultAudience} className="w-full" data-testid="affiliate-simulator">
      <TabsList className="w-full sm:w-auto">
        <TabsTrigger value="coach">Je suis coach</TabsTrigger>
        <TabsTrigger value="athlete">Je suis athlète</TabsTrigger>
      </TabsList>
      <TabsContent value="coach" className="mt-4">
        <CoachSimulator />
      </TabsContent>
      <TabsContent value="athlete" className="mt-4">
        <AthleteSimulator />
      </TabsContent>
    </Tabs>
  )
}

function CoachSimulator() {
  const [clients, setClients] = useState(15)
  const [premiumPct, setPremiumPct] = useState(30)
  const [annualPct, setAnnualPct] = useState(30)
  const [coachRefs, setCoachRefs] = useState(2)
  const r = simulateCoachEarnings({
    clients,
    premiumShare: premiumPct / 100,
    annualShare: annualPct / 100,
    coachReferrals: coachRefs,
  })
  const coverage = Math.round(r.proCoverage * 100)

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Votre activité</CardTitle>
          <CardDescription className="text-sm">
            Vos clients utilisent l’app gratuitement. Quand l’un d’eux passe Premium, vous touchez{' '}
            {Math.round(AFFILIATE_RULES.coachCommissionRate * 100)} % pendant{' '}
            {AFFILIATE_RULES.commissionMonths} mois.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <SliderField label="Clients suivis" value={clients} min={0} max={100} onChange={setClients} testId="coach-clients" />
          <SliderField label="Clients qui passent Premium" value={premiumPct} min={0} max={100} step={5} suffix=" %" onChange={setPremiumPct} />
          <SliderField label="Dont en abonnement annuel" value={annualPct} min={0} max={100} step={5} suffix=" %" onChange={setAnnualPct} />
          <SliderField label="Coachs que vous parrainez dans l’année" value={coachRefs} min={0} max={10} onChange={setCoachRefs} />
        </CardContent>
      </Card>
      <Card className="bg-surface2">
        <CardHeader>
          <CardTitle className="text-base">Vos gains estimés</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <BigFigure value={formatEuros(r.monthlyCommissionCents)} label={`par mois avec ${r.premiumClients} client${r.premiumClients > 1 ? 's' : ''} Premium`} testId="coach-monthly" />
          <BigFigure value={formatEuros(r.totalYearlyValueCents)} label="sur 12 mois, mois Pro offerts compris" testId="coach-yearly" />
          <ul className="space-y-1 text-sm text-text2">
            <li>Commissions sur l’année : {formatEuros(r.yearlyCommissionCents)}</li>
            <li>
              {r.freeProMonths} mois Coach Pro offert{r.freeProMonths > 1 ? 's' : ''} par vos parrainages ({formatEuros(r.freeProValueCents)}, plafond{' '}
              {AFFILIATE_RULES.coachFreeMonthsCap} par an)
            </li>
            <li>
              {coverage >= 100
                ? 'Votre abonnement Coach Pro est entièrement remboursé, le surplus vous est versé.'
                : `Soit ${coverage} % de votre abonnement Coach Pro remboursé chaque mois.`}
            </li>
          </ul>
        </CardContent>
      </Card>
      <Disclaimer />
    </div>
  )
}

function AthleteSimulator() {
  const [friends, setFriends] = useState(3)
  const r = simulateAthleteEarnings({ friendsSubscribed: friends })

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Vos parrainages</CardTitle>
          <CardDescription className="text-sm">
            Partagez votre code. Pour chaque ami qui s’abonne à Premium, vous recevez chacun un mois offert.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <SliderField label="Amis qui s’abonnent dans l’année" value={friends} min={0} max={20} onChange={setFriends} testId="athlete-friends" />
        </CardContent>
      </Card>
      <Card className="bg-surface2">
        <CardHeader>
          <CardTitle className="text-base">Ce que vous gagnez</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <BigFigure value={`${r.freeMonths} mois`} label="de Premium offerts" testId="athlete-months" />
          <BigFigure value={formatEuros(r.freeValueCents)} label="économisés sur l’année" testId="athlete-value" />
          <p className="text-sm text-text2">
            {r.overCap > 0
              ? `Plafond de ${AFFILIATE_RULES.athleteFreeMonthsCap} mois atteint : vous avez une année de Premium gratuite.`
              : `Vos amis gagnent aussi un mois offert chacun, soit ${formatEuros(r.friendsValueCents)} au total.`}
          </p>
        </CardContent>
      </Card>
      <Disclaimer />
    </div>
  )
}

function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
  testId,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  suffix?: string
  onChange: (v: number) => void
  testId?: string
}) {
  const id = useId()
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <label id={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="text-base font-semibold tabular-nums" data-testid={testId ? `${testId}-value` : undefined}>
          {value}
          {suffix}
        </span>
      </div>
      <Slider
        aria-labelledby={id}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v ?? min)}
        data-testid={testId}
      />
    </div>
  )
}

function BigFigure({ value, label, testId }: { value: string; label: string; testId?: string }) {
  return (
    <div>
      <p className="font-display text-3xl font-black tabular-nums" data-testid={testId}>
        {value}
      </p>
      <p className="text-sm text-text2">{label}</p>
    </div>
  )
}

function Disclaimer() {
  return (
    <p className="text-xs text-text3 lg:col-span-2">
      Estimation indicative. Commission calculée sur le montant encaissé hors TVA et frais de paiement, versée
      après 30 jours. Programme de parrainage en préparation : les conditions définitives seront précisées dans les
      CGU.
    </p>
  )
}
