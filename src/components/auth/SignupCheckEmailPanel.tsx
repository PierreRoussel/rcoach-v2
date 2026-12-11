import { Link } from '@tanstack/react-router'
import { Mail } from 'lucide-react'

import { Button } from '@/components/ui/button'

type SignupCheckEmailPanelProps = {
  email: string
}

export function SignupCheckEmailPanel({ email }: SignupCheckEmailPanelProps) {
  return (
    <div className="flex flex-col items-center gap-5 text-center" role="status">
      <div className="flex size-14 items-center justify-center rounded-full bg-surface2 text-brand-accent">
        <Mail className="size-7" aria-hidden />
      </div>
      <div className="space-y-2">
        <h3 className="m-0 text-xl font-bold text-foreground">Vérifiez votre email</h3>
        <p className="text-sm leading-relaxed text-text2">
          Un message a été envoyé à{' '}
          <span className="font-semibold text-foreground">{email}</span>. Ouvrez le lien pour
          valider votre adresse — ça fonctionne depuis l’app mail ou n’importe quel navigateur.
        </p>
        <p className="text-sm leading-relaxed text-text2">
          Pensez à regarder dans les spams si vous ne voyez rien d’ici quelques minutes.
        </p>
      </div>
      <Button variant="pill" className="w-full" asChild>
        <Link to="/auth/login">Retour à la connexion</Link>
      </Button>
    </div>
  )
}
