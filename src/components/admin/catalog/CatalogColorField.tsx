import { Label } from '@/components/ui/label'
import { CATALOG_COLOR_PRESETS } from '@/lib/catalog/admin-catalog-taxonomy-form'

export function CatalogColorField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Couleur</legend>
      <div className="flex flex-wrap items-center gap-2">
        {CATALOG_COLOR_PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            aria-label={preset.label}
            aria-pressed={value.toLowerCase() === preset.value}
            onClick={() => onChange(preset.value)}
            className="size-8 rounded-full border-2 border-transparent aria-pressed:border-foreground"
            style={{ background: preset.value }}
          />
        ))}
        <Label className="flex items-center gap-2 text-xs text-muted-foreground">
          Autre
          <input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="size-8" />
        </Label>
      </div>
    </fieldset>
  )
}
