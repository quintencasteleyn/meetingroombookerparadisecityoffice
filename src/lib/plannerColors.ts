// The app's colours, the same for everyone: the background and buttons,
// and the holiday planner's colours. Admins choose them in Settings;
// they're stored in app_settings.planner_colors and applied as CSS
// variables (src/lib/theme.ts and the chip classes in src/index.css).
// Open pages pick up a change straight away.

import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { applyTheme, PRESETS, readableOn } from './theme'

export type PlannerColorKey = 'background' | 'primary' | 'employee' | 'freelancer' | 'team' | 'recurring' | 'special' | 'holiday' | 'busy'

/** Colour name → '#rrggbb'. A missing name uses the standard colour. */
export type PlannerColors = Partial<Record<PlannerColorKey, string>>

/** The app's background and button colour (the standard is the "Paradise blue" theme). */
export const APP_COLORS: { key: PlannerColorKey; label: string; standard: string }[] = [
  { key: 'background', label: 'Background colour', standard: PRESETS[0].background },
  { key: 'primary', label: 'Button colour', standard: PRESETS[0].primary },
]

export const PLANNER_COLORS: { key: PlannerColorKey; label: string; hint: string; standard: string }[] = [
  {
    key: 'employee',
    label: 'Full-time employees',
    hint: 'Standard: the same as the button colour.',
    standard: '#2563eb',
  },
  { key: 'freelancer', label: 'Freelancers and other', hint: 'Their days off in the calendar.', standard: '#0d9488' },
  { key: 'team', label: 'French and Austrian team', hint: 'Their days off in the calendar.', standard: '#7c3aed' },
  { key: 'recurring', label: 'Recurring days off', hint: 'E.g. every Wednesday, for 4 days out of 5.', standard: '#64748b' },
  { key: 'special', label: 'Special days', hint: 'Festivals, the ski trip…', standard: '#ea580c' },
  { key: 'holiday', label: 'Public holidays', hint: 'Christmas, Easter Monday…', standard: '#e11d48' },
  { key: 'busy', label: 'Busy days', hint: 'The "n off" count when a quarter of the team is off.', standard: '#d97706' },
]

const CACHE_KEY = 'pcr-planner-colors'
const HEX = /^#[0-9a-f]{6}$/i

/** Only known names with real colours. */
export function cleanColors(value: unknown): PlannerColors {
  const out: PlannerColors = {}
  if (!value || typeof value !== 'object') return out
  for (const { key } of [...APP_COLORS, ...PLANNER_COLORS]) {
    const v = (value as Record<string, unknown>)[key]
    if (typeof v === 'string' && HEX.test(v)) out[key] = v.toLowerCase()
  }
  return out
}

/** Sets the CSS variables; a colour that isn't set falls back to the standard in index.css. */
export function applyPlannerColors(colors: PlannerColors, remember = true): void {
  // Background and buttons (also remembered for the login page).
  applyTheme({ preset: PRESETS[0].id, background: colors.background, primary: colors.primary })
  const root = document.documentElement
  for (const { key } of PLANNER_COLORS) {
    const value = colors[key]
    if (value) {
      root.style.setProperty(`--c-${key}`, value)
      root.style.setProperty(`--c-${key}-fg`, readableOn(value))
    } else {
      root.style.removeProperty(`--c-${key}`)
      root.style.removeProperty(`--c-${key}-fg`)
    }
  }
  if (!remember) return
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(colors))
  } catch {
    // storage unavailable: the colours are just loaded again next time
  }
}

/** The colours last seen on this device, so the planner doesn't flash the standard ones. */
export function cachedPlannerColors(): PlannerColors {
  try {
    return cleanColors(JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}'))
  } catch {
    return {}
  }
}

/**
 * Loads the company's planner colours, applies them, and keeps them up to date
 * live (an admin saves → every open page changes). Used once, in the signed-in shell.
 */
export function usePlannerColorsSync() {
  const [colors, setColors] = useState<PlannerColors>(cachedPlannerColors)

  const reload = useCallback(async () => {
    const { data, error } = await supabase.from('app_settings').select('planner_colors').maybeSingle()
    // Before the database update the column doesn't exist: keep the standard colours.
    if (error) return
    const next = cleanColors((data as { planner_colors?: unknown } | null)?.planner_colors)
    setColors(next)
    applyPlannerColors(next)
  }, [])

  useEffect(() => {
    applyPlannerColors(cachedPlannerColors(), false)
    void reload()
    const channel = supabase
      .channel(`planner-colors-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_settings' }, (payload) => {
        const next = cleanColors((payload.new as { planner_colors?: unknown }).planner_colors)
        setColors(next)
        applyPlannerColors(next)
      })
      .subscribe()
    const onFocus = () => void reload()
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      void supabase.removeChannel(channel)
    }
  }, [reload])

  return { colors, reload }
}
