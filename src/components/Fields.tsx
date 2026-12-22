import { useState } from 'react'

export function NumberField({ label, value, unit, onChange, min, max }: {
  label: string, value: number, unit?: string, onChange: (v: number) => void, min?: number, max?: number,
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && (draft === '' || !Number.isFinite(Number(draft)) ||
    Number(draft) < (min ?? -Infinity) || Number(draft) > (max ?? Infinity))
  return <label className="field">
    {label}
    <span className="input-suffix">
      <input type="number" step="any" value={draft ?? value} min={min} max={max} aria-invalid={invalid}
        onBlur={() => setDraft(null)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onChange={e => {
          const input = e.currentTarget
          setDraft(input.value)
          if (Number.isFinite(input.valueAsNumber)) onChange(input.valueAsNumber)
        }} />
      {unit && <span>{unit}</span>}
    </span>
  </label>
}
