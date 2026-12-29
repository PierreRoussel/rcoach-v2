import { Camera, Check, Link2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { SwitchRow } from '@/components/group-class/class-ui'
import { InviteStory } from '@/components/group-class/invite/InviteStory'
import { StoryShareDrawer } from '@/components/workout/recap/StoryShareDrawer'
import { Button } from '@/components/ui/button'
import { getCatalogCategoryPhoto } from '@/lib/catalog/category-photos'
import {
  buildInvite,
  canHidePlace,
  inviteText,
  suggestInvitePhoto,
  type ClassInvite,
  type InvitePhoto,
  type InviteStyle,
} from '@/lib/group-class/invite'
import { cn } from '@/lib/utils'
import { readFileAsDataUrl } from '@/lib/workout/share-image'

const STYLES: ReadonlyArray<{ value: InviteStyle; label: string }> = [
  { value: 'nuit', label: 'Nuit' },
  { value: 'affiche', label: 'Affiche' },
  { value: 'billet', label: 'Billet' },
  { value: 'photo', label: 'Photo' },
]

const PHOTOS: ReadonlyArray<{ value: InvitePhoto; label: string }> = [
  { value: 'cardio', label: 'Cardio' },
  { value: 'hiit', label: 'HIIT' },
  { value: 'musculation', label: 'Musculation' },
  { value: 'mobilite', label: 'Mobilité' },
  { value: 'poids-du-corps', label: 'Poids du corps' },
]

export function InviteDrawer({
  invite,
  open,
  onOpenChange,
}: {
  invite: ClassInvite
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [style, setStyle] = useState<InviteStyle>('nuit')
  // Un participant ne dit pas où il sera sans l'avoir choisi.
  const [showPlace, setShowPlace] = useState(invite.from === 'coach')
  const [photo, setPhoto] = useState<InvitePhoto>(() => suggestInvitePhoto(invite.title))
  const [ownPhoto, setOwnPhoto] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const text = inviteText(invite)
  // Clé stable : la page relit ses données régulièrement, l'image ne doit pas se refaire pour autant.
  const contentKey = JSON.stringify(buildInvite(invite, { showPlace }))
  const model = useMemo(
    () => ({
      style,
      invite: JSON.parse(contentKey) as ReturnType<typeof buildInvite>,
      photoUrl: style === 'photo' ? (ownPhoto ?? getCatalogCategoryPhoto(photo)) : null,
    }),
    [contentKey, ownPhoto, photo, style],
  )

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(model.invite.url)
      setCopied(true)
    } catch {
      toast.error('Le lien n’a pas pu être copié.')
    }
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return
    try {
      setOwnPhoto(await readFileAsDataUrl(file))
    } catch {
      toast.error('Impossible de charger la photo.')
    }
  }

  return (
    <StoryShareDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={invite.from === 'coach' ? 'Créer une invitation' : 'Inviter des amis'}
      description="Une image pour une story ou un message. Ni le prix ni les inscrits n’y figurent."
      shareOptions={{ title: invite.title, filename: 'rcoach-invitation.png', text }}
      tabsLabel="Style de l’invitation"
      mode={style}
      onModeChange={setStyle}
      modes={STYLES}
      model={model}
      renderStory={(ref) => (
        <InviteStory ref={ref} style={style} model={model.invite} photoUrl={model.photoUrl} />
      )}
    >
      <div className="flex w-full max-w-sm flex-col gap-3">
        {style === 'photo' ? (
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Photo de fond">
            {PHOTOS.map(({ value, label }) => {
              const selected = ownPhoto === null && photo === value
              return (
                <button
                  key={value}
                  type="button"
                  aria-label={label}
                  aria-pressed={selected}
                  onClick={() => {
                    setOwnPhoto(null)
                    setPhoto(value)
                  }}
                  className={cn(
                    'size-12 overflow-hidden rounded-xl outline-2 outline-offset-2 focus-visible:outline-focus',
                    selected ? 'outline-accent-ui' : 'outline-transparent',
                  )}
                >
                  <img src={getCatalogCategoryPhoto(value) ?? ''} alt="" className="size-full object-cover" />
                </button>
              )
            })}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              data-testid="invite-photo-input"
              onChange={(event) => {
                void pickPhoto(event.target.files?.[0])
                // Permet de choisir deux fois de suite le même fichier.
                event.target.value = ''
              }}
            />
            <Button variant="soft" className="h-12" onClick={() => fileInput.current?.click()}>
              <Camera className="size-4" aria-hidden />
              {ownPhoto ? 'Changer la photo' : 'Ma photo'}
            </Button>
          </div>
        ) : null}
        {canHidePlace(invite) ? (
          <SwitchRow
            id="invite-place"
            label="Afficher le lieu"
            hint="Il reste visible sur la page du cours."
            checked={showPlace}
            onChange={setShowPlace}
          />
        ) : null}
        <Button variant="soft" onClick={() => void copyLink()}>
          {copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
          {copied ? 'Lien copié' : 'Copier le lien'}
        </Button>
        <p className="text-center text-xs text-text2">
          Dans une story Instagram, colle ce lien avec le sticker « Lien » pour qu’on puisse réserver d’un appui.
        </p>
      </div>
    </StoryShareDrawer>
  )
}
