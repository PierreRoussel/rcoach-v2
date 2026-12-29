import { useMemo, type CSSProperties, type ReactNode, type Ref } from 'react'
import { renderSVG } from 'uqr'

import type { InviteModel, InviteStyle } from '@/lib/group-class/invite'
import { capitalize } from '@/lib/group-class/format'

/**
 * Invitation à un cours, 360 × 640. Instagram recouvre le haut et le bas des stories :
 * rien d'utile au-dessus de 64 px ni en dessous de 560 px.
 */
type StoryProps = { model: InviteModel; ref?: Ref<HTMLDivElement> }

/** Taille du titre : 80 caractères au plus tiennent en 5 lignes. */
function titleSize(title: string, [short, medium, long, huge]: [number, number, number, number]): number {
  const longestWord = Math.max(...title.split(/\s+/).map((word) => word.length))
  const size = title.length <= 14 ? short : title.length <= 28 ? medium : title.length <= 48 ? long : huge
  // Un mot long (« chorégraphié ») ne doit pas déborder de la largeur utile.
  return Math.min(size, Math.floor(480 / longestWord))
}

const clamp = (lines: number): CSSProperties => ({
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: lines,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
})

function Qr({ url, size }: { url: string; size: number }) {
  // Noir sur blanc, avec sa marge : un QR teinté n'est pas lu par tous les téléphones.
  const image = useMemo(() => `data:image/svg+xml,${encodeURIComponent(renderSVG(url, { border: 2 }))}`, [url])
  return <img src={image} alt="" style={{ width: size, height: size, borderRadius: 12, flex: 'none' }} />
}

function BookingLine({ model, muted }: { model: InviteModel; muted: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <Qr url={model.url} size={92} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.15 }}>{model.callToAction}</div>
        <div style={{ fontSize: 14, marginTop: 4, lineHeight: 1.3, color: muted }}>Scanne le code pour réserver</div>
      </div>
    </div>
  )
}

const Brand = ({ children }: { children?: ReactNode }) => (
  <div style={{ position: 'absolute', left: 28, right: 28, bottom: 26, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
    <b style={{ letterSpacing: '.2em' }}>RCOACH</b>
    {children}
  </div>
)

const joined = (...values: Array<string | null>) => values.filter(Boolean).join(' · ')

/** Obsidienne, avec la date dans un grand disque doré. */
function NightStory({ model, ref }: StoryProps) {
  return (
    <div ref={ref} className="rcp rcp-story" style={{ background: 'var(--recap-bg)' }} data-testid="invite-story">
      <div style={{ position: 'absolute', top: -70, right: -80, width: 370, height: 370, borderRadius: '50%', background: 'var(--recap-tile)' }} />
      <div
        style={{
          position: 'absolute', top: 62, right: 28, width: 206, height: 206, borderRadius: '50%', background: 'var(--recap-gold)',
          color: 'var(--recap-bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <span style={{ fontSize: 17, fontWeight: 700 }}>{capitalize(model.weekday)}</span>
        <span style={{ fontSize: model.day.length > 2 ? 72 : 96, fontWeight: 900, lineHeight: 0.95, letterSpacing: '-.05em' }}>{model.day}</span>
        <span style={{ fontSize: 17, fontWeight: 700 }}>{model.month}</span>
      </div>
      <div style={{ position: 'absolute', left: 28, right: 28, bottom: 82, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--recap-gold)' }}>{model.eyebrow}</div>
          <div style={{ ...clamp(5), fontSize: titleSize(model.title, [54, 44, 36, 27]), fontWeight: 900, lineHeight: 1.12, letterSpacing: '-.025em', marginTop: 4 }}>
            {model.title}
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>{model.hours}</div>
          <div style={{ ...clamp(2), fontSize: 15, color: 'var(--recap-text2)', marginTop: 2 }}>{joined(model.place, model.coach)}</div>
        </div>
        <BookingLine model={model} muted="var(--recap-text3)" />
      </div>
      <Brand />
    </div>
  )
}

function Ribbon({ text, top, angle, dark }: { text: string; top: number; angle: number; dark: boolean }) {
  return (
    <div
      style={{
        position: 'absolute', left: -40, width: 440, top, height: 40, lineHeight: '40px', transform: `rotate(${angle}deg)`,
        background: dark ? 'var(--recap-bg)' : 'var(--invite-cream)', color: dark ? 'var(--recap-gold)' : 'var(--recap-bg)',
        fontSize: 17, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden',
      }}
    >
      {Array.from({ length: 8 }, () => text).join('   •   ')}
    </div>
  )
}

/** Affiche de salle : aplat vif, titre en capitales, rubans croisés. */
function PosterStory({ model, ref }: StoryProps) {
  const when = `${capitalize(model.weekday)} ${model.day} ${model.month}`
  return (
    <div ref={ref} className="rcp rcp-story" style={{ background: 'var(--recap-orange)', color: 'var(--recap-bg)' }} data-testid="invite-story">
      <div style={{ position: 'absolute', top: 66, left: 28, right: 28 }}>
        <div style={{ fontSize: 17, fontWeight: 800 }}>{model.eyebrow}</div>
        <div style={{ ...clamp(5), fontSize: titleSize(model.title, [62, 50, 36, 26]), fontWeight: 900, lineHeight: 1.08, letterSpacing: '-.035em', textTransform: 'uppercase', marginTop: 6 }}>
          {model.title}
        </div>
        {model.coach ? <div style={{ ...clamp(1), fontSize: 18, fontWeight: 700, marginTop: 6 }}>{model.coach}</div> : null}
      </div>
      <Ribbon text={when} top={304} angle={5} dark={false} />
      <Ribbon text={when} top={300} angle={-6} dark />
      <div style={{ position: 'absolute', left: 28, right: 28, bottom: 82, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div style={{ fontSize: 27, fontWeight: 900, letterSpacing: '-.02em', lineHeight: 1.15 }}>{model.hours}</div>
          {model.place ? <div style={{ ...clamp(1), fontSize: 17, fontWeight: 700 }}>{model.place}</div> : null}
        </div>
        <BookingLine model={model} muted="var(--recap-bg)" />
      </div>
      <Brand />
    </div>
  )
}

const TICKET_FIELD: CSSProperties = { fontSize: 13, color: 'var(--invite-ink2)' }

/** Billet d'entrée crème, avec sa souche à scanner. */
function TicketStory({ model, ref }: StoryProps) {
  const notch: CSSProperties = { position: 'absolute', bottom: 122, width: 28, height: 28, borderRadius: '50%', background: 'var(--invite-green)' }
  return (
    <div ref={ref} className="rcp rcp-story" style={{ background: 'var(--invite-green)' }} data-testid="invite-story">
      <div
        style={{
          position: 'absolute', top: 70, bottom: 72, left: 26, right: 26, borderRadius: 26, background: 'var(--invite-cream)',
          color: 'var(--recap-bg)', padding: '26px 24px 0', display: 'flex', flexDirection: 'column',
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--invite-green)' }}>{model.eyebrow}</div>
        <div style={{ ...clamp(5), fontSize: titleSize(model.title, [48, 38, 30, 24]), fontWeight: 900, lineHeight: 1.12, letterSpacing: '-.025em', marginTop: 4 }}>
          {model.title}
        </div>
        {model.coach ? <div style={{ ...clamp(1), fontSize: 16, marginTop: 4 }}>{model.coach}</div> : null}
        <div style={{ marginTop: 'auto', marginBottom: 158, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={TICKET_FIELD}>Date</div>
            <div style={{ fontSize: 21, fontWeight: 800 }}>{`${capitalize(model.weekday)} ${model.day} ${model.month}`}</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: model.place ? '1fr 1fr' : '1fr', gap: 14 }}>
            <div>
              <div style={TICKET_FIELD}>Heure</div>
              <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.2 }}>{model.hours}</div>
            </div>
            {model.place ? (
              <div style={{ minWidth: 0 }}>
                <div style={TICKET_FIELD}>Lieu</div>
                <div style={{ ...clamp(2), fontSize: 16, fontWeight: 800, lineHeight: 1.2 }}>{model.place}</div>
              </div>
            ) : null}
          </div>
        </div>
        <div style={{ position: 'absolute', left: 24, right: 24, bottom: 135, borderTop: '2px dashed var(--invite-line)' }} />
        <i style={{ ...notch, left: -14 }} />
        <i style={{ ...notch, right: -14 }} />
        <div style={{ position: 'absolute', left: 24, right: 24, bottom: 22 }}>
          <BookingLine model={model} muted="var(--invite-ink2)" />
        </div>
      </div>
      <Brand />
    </div>
  )
}

/** Photo plein cadre, assombrie vers le bas pour que le texte se lise sur n'importe quelle image. */
function PhotoStory({ model, photoUrl, ref }: StoryProps & { photoUrl: string | null }) {
  return (
    <div ref={ref} className="rcp rcp-story rcp-story-photo" data-testid="invite-story">
      {photoUrl ? <img className="rcp-photo" src={photoUrl} alt="" /> : null}
      <div style={{ position: 'absolute', inset: 0, background: 'var(--invite-scrim)' }} />
      <div
        style={{
          position: 'absolute', top: 66, left: 28, width: 92, borderRadius: 20, overflow: 'hidden', textAlign: 'center',
          background: 'var(--invite-cream)', color: 'var(--recap-bg)',
        }}
      >
        <div style={{ background: 'var(--recap-gold)', fontSize: 14, fontWeight: 800, padding: '5px 0' }}>{capitalize(model.weekday)}</div>
        <div style={{ fontSize: 44, fontWeight: 900, lineHeight: 1, paddingTop: 6 }}>{model.day}</div>
        <div style={{ fontSize: 14, fontWeight: 700, paddingBottom: 8 }}>{model.month}</div>
      </div>
      <div style={{ position: 'absolute', left: 28, right: 28, bottom: 82, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--recap-gold)' }}>{model.eyebrow}</div>
          <div style={{ ...clamp(5), fontSize: titleSize(model.title, [54, 44, 36, 27]), fontWeight: 900, lineHeight: 1.12, letterSpacing: '-.025em', marginTop: 4 }}>
            {model.title}
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>{model.hours}</div>
          <div style={{ ...clamp(2), fontSize: 15, marginTop: 2 }}>{joined(model.place, model.coach)}</div>
        </div>
        <BookingLine model={model} muted="var(--recap-text)" />
      </div>
      <Brand />
    </div>
  )
}

export function InviteStory({
  style,
  photoUrl,
  ...props
}: StoryProps & { style: InviteStyle; photoUrl: string | null }) {
  switch (style) {
    case 'nuit':
      return <NightStory {...props} />
    case 'affiche':
      return <PosterStory {...props} />
    case 'billet':
      return <TicketStory {...props} />
    case 'photo':
      return <PhotoStory {...props} photoUrl={photoUrl} />
  }
}
