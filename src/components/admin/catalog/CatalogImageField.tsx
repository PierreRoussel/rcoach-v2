import { ImagePlus, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { CatalogCover } from '@/components/catalog/CatalogCover'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { uploadCatalogMedia, type CatalogMediaKind } from '@/lib/catalog/catalog-media'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Champ image du catalogue : aperçu au bon ratio (avec dégradé de repli), envoi, retrait. */
export function CatalogImageField({
  label,
  hint,
  kind,
  fileId,
  color,
  onChange,
}: {
  label: string
  hint: string
  kind: CatalogMediaKind
  fileId: string | null
  color: string | null | undefined
  onChange: (fileId: string | null) => void
}) {
  const { nhost } = useAuth()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setUploading(true)
    try {
      onChange(await uploadCatalogMedia(nhost, file, kind))
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Envoi impossible.')
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>{label}</Label>
      <CatalogCover
        fileId={fileId}
        color={color}
        width={800}
        className={`rounded-xl ${kind === 'banner' ? 'aspect-[21/9]' : 'aspect-video'}`}
      >
        {!fileId ? (
          <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-white/90">
            Dégradé par défaut
          </span>
        ) : null}
      </CatalogCover>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
          <ImagePlus className="size-4" />
          {uploading ? 'Envoi…' : fileId ? 'Remplacer l’image' : 'Choisir une image'}
        </Button>
        {fileId ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            <Trash2 className="size-4" />
            Retirer
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
