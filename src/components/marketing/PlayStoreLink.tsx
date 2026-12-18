import { PLAY_STORE_URL } from '@/lib/seo/site'
import { cn } from '@/lib/utils'

type PlayStoreLinkProps = {
  className?: string
  /** Visually denser for hero CTAs */
  size?: 'default' | 'lg'
}

/**
 * Lien officiel Google Play (`com.rcoach.app`).
 * Ouverture nouvel onglet — hors router SPA.
 * Nom accessible commençant par le texte visible (WCAG 2.5.3, commande vocale).
 */
export function PlayStoreLink({ className, size = 'default' }: PlayStoreLinkProps) {
  return (
    <a
      href={PLAY_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2.5 rounded-[28px] bg-foreground text-background transition-[transform,opacity] duration-120 hover:opacity-90 active:scale-[0.97]',
        size === 'lg' ? 'h-14 min-w-[11.5rem] px-5 text-sm font-bold' : 'h-12 min-w-[10.5rem] px-4 text-sm font-semibold',
        className,
      )}
      aria-label="Disponible sur Google Play : télécharger RCoach"
    >
      <PlayStoreGlyph className={size === 'lg' ? 'size-6' : 'size-5'} />
      <span className="flex flex-col items-start leading-none">
        <span className="text-[10px] font-medium opacity-80">Disponible sur</span>
        {' '}
        <span className={size === 'lg' ? 'mt-0.5 text-sm font-bold' : 'mt-0.5 text-[13px] font-bold'}>
          Google Play
        </span>
      </span>
    </a>
  )
}

function PlayStoreGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path fill="currentColor" d="M4 3.2v17.6c0 .7.8 1.1 1.4.7l14.2-8.8c.6-.4.6-1.2 0-1.6L5.4 2.5C4.8 2.1 4 2.5 4 3.2z" />
    </svg>
  )
}
