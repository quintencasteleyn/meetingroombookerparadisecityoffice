import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { Alert, Button, Field, inputClass } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { friendlyError, supabase } from '../lib/supabase'
import { DEFAULT_THEME, PRESETS, applyTheme, readableOn, resolveTheme, type ThemeSettings } from '../lib/theme'
import { useAdmins } from '../lib/holidays'
import { WORK_TYPE_LABEL } from '../components/WorkTypeChoice'
import {
  PLANNER_COLORS,
  applyPlannerColors,
  cachedPlannerColors,
  cleanColors,
  type PlannerColorKey,
  type PlannerColors,
} from '../lib/plannerColors'

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-semibold">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

export default function SettingsPage() {
  const { profile, isAdmin, saveTheme, refreshProfile } = useAuth()
  const toast = useToast()
  const saved = profile?.theme ?? DEFAULT_THEME
  const [theme, setTheme] = useState<ThemeSettings>(saved)
  const [savingTheme, setSavingTheme] = useState(false)
  const [name, setName] = useState(profile?.full_name ?? '')
  const [savingName, setSavingName] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pwError, setPwError] = useState<string | null>(null)
  const [savingPw, setSavingPw] = useState(false)

  const colors = resolveTheme(theme)
  const savedRef = useRef(saved)
  savedRef.current = saved

  // Leaving the page without saving drops the preview.
  useEffect(() => () => applyTheme(savedRef.current), [])
  const dirty = JSON.stringify(theme) !== JSON.stringify(saved)

  function preview(next: ThemeSettings) {
    setTheme(next)
    applyTheme(next)
  }

  async function storeTheme() {
    setSavingTheme(true)
    try {
      await saveTheme(theme)
      toast('Your colours are saved. Only you see them.')
    } catch (err) {
      toast(friendlyError(err), 'error')
    } finally {
      setSavingTheme(false)
    }
  }

  async function saveName(e: FormEvent) {
    e.preventDefault()
    if (!profile || !name.trim()) return
    setSavingName(true)
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', profile.id)
    setSavingName(false)
    if (error) return toast(friendlyError(error), 'error')
    await refreshProfile()
    toast('Your name is updated.')
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault()
    setPwError(null)
    if (password.length < 8) return setPwError('Your password needs at least 8 characters.')
    if (password !== confirm) return setPwError("The passwords don't match.")
    setSavingPw(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSavingPw(false)
    if (error) return setPwError(error.message)
    setPassword('')
    setConfirm('')
    toast('Your new password is saved.')
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card title="Colours" subtitle="Pick the look you like. This only changes the app for you, not for your colleagues.">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {PRESETS.map((p) => {
            const selected = theme.preset === p.id && !theme.background && !theme.primary
            return (
              <button
                key={p.id}
                onClick={() => preview({ preset: p.id })}
                className={`group relative overflow-hidden rounded-xl border text-left transition ${
                  selected ? 'border-primary ring-2 ring-primary/30' : 'border-line hover:border-primary/50'
                }`}
              >
                <div className="flex h-14 items-end gap-1.5 p-2.5" style={{ background: p.background }}>
                  <span className="h-5 w-10 rounded-md" style={{ background: p.primary }} />
                  <span className="h-3 w-6 rounded" style={{ background: p.primary, opacity: 0.35 }} />
                </div>
                <div className="flex items-center justify-between bg-surface px-2.5 py-1.5 text-[13px] font-medium">
                  {p.name}
                  {selected && <Check className="size-4 text-primary" />}
                </div>
              </button>
            )
          })}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <ColorField
            label="Background colour"
            value={colors.background}
            onChange={(background) => preview({ ...theme, background })}
          />
          <ColorField
            label="Button colour"
            value={colors.primary}
            onChange={(primary) => preview({ ...theme, primary })}
          />
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-xl border border-line p-3" style={{ background: colors.background }}>
          <span
            className="rounded-lg px-3 py-1.5 text-sm font-medium"
            style={{ background: colors.primary, color: readableOn(colors.primary) }}
          >
            Button preview
          </span>
          <span className="text-sm text-fg">This is how the app looks for you.</span>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={storeTheme} loading={savingTheme} disabled={!dirty}>
            Save colours
          </Button>
          {dirty && (
            <Button variant="ghost" onClick={() => preview(saved)}>
              Undo changes
            </Button>
          )}
          <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => preview(DEFAULT_THEME)} className="ml-auto">
            Standard colours
          </Button>
        </div>
      </Card>

      {isAdmin && <PlannerColorsCard />}

      <Card title="Profile" subtitle="Your name is shown to your colleagues.">
        <form onSubmit={saveName} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            {(id) => (
              <input id={id} className={inputClass} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
            )}
          </Field>
          <Field label="Email">
            {(id) => <input id={id} className={inputClass} value={profile?.email ?? ''} disabled />}
          </Field>
          <div>
            <Button type="submit" variant="primary" loading={savingName} disabled={!name.trim() || name.trim() === profile?.full_name}>
              Save name
            </Button>
          </div>
        </form>
      </Card>

      <WorkStatusCard />

      <Card title="Password">
        <form onSubmit={savePassword} className="grid gap-4 sm:grid-cols-2">
          <Field label="New password" hint="At least 8 characters.">
            {(id) => (
              <input
                id={id}
                type="password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            )}
          </Field>
          <Field label="Repeat new password">
            {(id) => (
              <input
                id={id}
                type="password"
                className={inputClass}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
              />
            )}
          </Field>
          {pwError && (
            <div className="sm:col-span-2">
              <Alert tone="error">{pwError}</Alert>
            </div>
          )}
          <div>
            <Button type="submit" variant="primary" loading={savingPw} disabled={!password}>
              Change password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

function WorkStatusCard() {
  const { profile } = useAuth()
  const admins = useAdmins()
  const status = profile?.work_type
  return (
    <Card title="Your group" subtitle="Decides where your days off in the holiday planner come from.">
      <p className="text-sm">
        You are registered as{' '}
        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-semibold text-primary">
          {status ? WORK_TYPE_LABEL[status] : 'not chosen yet'}
        </span>
      </p>
      <p className="mt-3 text-sm text-muted">
        {status === 'employee'
          ? 'Your days off come in automatically from Sodiwe.'
          : status
            ? 'You add your own days off in the holiday planner.'
            : ''}{' '}
        Is this wrong? Ask one of the admins to change it:{' '}
        {admins.map((a, i) => (
          <span key={a.email}>
            {i > 0 && ', '}
            <span className="select-all font-medium text-fg">{a.email}</span>
          </span>
        ))}
      </p>
    </Card>
  )
}

/** Admins only: the holiday planner's colours, the same for every colleague. */
function PlannerColorsCard() {
  const toast = useToast()
  const [saved, setSaved] = useState<PlannerColors | null>(null)
  const [colors, setColors] = useState<PlannerColors>({})
  const [missing, setMissing] = useState(false)
  const [saving, setSaving] = useState(false)
  const savedRef = useRef<PlannerColors>(cachedPlannerColors())

  useEffect(() => {
    supabase
      .from('app_settings')
      .select('planner_colors')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          setMissing(true)
          setSaved({})
          return
        }
        const loaded = cleanColors((data as { planner_colors?: unknown } | null)?.planner_colors)
        savedRef.current = loaded
        setSaved(loaded)
        setColors(loaded)
      })
    // Leaving the page without saving drops the preview.
    return () => applyPlannerColors(savedRef.current, false)
  }, [])

  function preview(next: PlannerColors) {
    setColors(next)
    applyPlannerColors(next, false)
  }

  function setColor(key: PlannerColorKey, value: string | null) {
    const next = { ...colors }
    if (value) next[key] = value
    else delete next[key]
    preview(next)
  }

  async function save() {
    setSaving(true)
    const { error } = await supabase.from('app_settings').update({ planner_colors: colors }).eq('id', true)
    setSaving(false)
    if (error) return toast(friendlyError(error), 'error')
    savedRef.current = colors
    setSaved(colors)
    applyPlannerColors(colors)
    toast('Planner colours saved. Every colleague sees them now.')
  }

  const dirty = saved !== null && JSON.stringify(colors) !== JSON.stringify(saved)
  const followTheme = !colors.employee

  return (
    <Card
      title="Holiday planner colours"
      subtitle="Admins only. These colours are the same for every colleague, and open pages change straight away when you save."
    >
      {missing ? (
        <Alert tone="warning">
          One database update first: run <span className="font-mono text-[13px]">20261221000100_planner_colours.sql</span> in
          Supabase.
        </Alert>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {PLANNER_COLORS.map(({ key, label, hint, standard }) => (
              <div key={key}>
                {key === 'employee' && followTheme ? (
                  <Field label={label} hint={hint}>
                    {() => (
                      <Button variant="secondary" onClick={() => setColor('employee', standard)}>
                        Pick one colour for everyone
                      </Button>
                    )}
                  </Field>
                ) : (
                  <ColorField label={label} value={colors[key] ?? standard} onChange={(v) => setColor(key, v)} />
                )}
                <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                  {key !== 'employee' && <span>{hint}</span>}
                  {key === 'employee' && !followTheme && (
                    <button type="button" className="font-medium text-primary hover:underline" onClick={() => setColor('employee', null)}>
                      Follow each colleague's own button colour
                    </button>
                  )}
                  {key !== 'employee' && colors[key] && (
                    <button type="button" className="font-medium text-primary hover:underline" onClick={() => setColor(key, null)}>
                      Standard colour
                    </button>
                  )}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-line p-3">
            <p className="mb-2 text-xs font-semibold text-muted">Preview</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-medium">
              <span className="chip chip-employee rounded px-1.5 py-0.5">Full-time</span>
              <span className="chip chip-employee chip-me rounded px-1.5 py-0.5">You, full-time</span>
              <span className="chip chip-freelancer rounded px-1.5 py-0.5">Freelancer</span>
              <span className="chip chip-freelancer chip-me rounded px-1.5 py-0.5">You, freelancer</span>
              <span className="chip chip-team rounded px-1.5 py-0.5">French/Austrian</span>
              <span className="chip chip-team chip-me rounded px-1.5 py-0.5">You, French/Austrian</span>
              <span className="chip chip-recurring rounded px-1.5 py-0.5">Recurring</span>
              <span className="chip chip-recurring chip-me rounded px-1.5 py-0.5">You, recurring</span>
              <span className="special-day special-text rounded px-1.5 py-0.5 font-semibold">Festival</span>
              <span className="holiday-day holiday-text rounded px-1.5 py-0.5 font-semibold">Christmas Day</span>
              <span className="busy-badge rounded px-1.5 py-0.5 text-[11px] font-bold">4 off</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="primary" onClick={save} loading={saving} disabled={!dirty}>
              Save for everyone
            </Button>
            {dirty && saved && (
              <Button variant="ghost" onClick={() => preview(saved)}>
                Undo changes
              </Button>
            )}
            <Button
              variant="ghost"
              icon={<RotateCcw className="size-4" />}
              onClick={() => preview({})}
              className="ml-auto"
              disabled={Object.keys(colors).length === 0}
            >
              Standard colours
            </Button>
          </div>
        </>
      )}
    </Card>
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <Field label={label}>
      {(id) => (
        <div className="flex items-center gap-2">
          <input
            id={id}
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-10 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1"
          />
          <input
            className={`${inputClass} font-mono uppercase`}
            value={text}
            maxLength={7}
            onChange={(e) => {
              setText(e.target.value)
              if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value.toLowerCase())
            }}
            onBlur={() => setText(value)}
            aria-label={`${label} (hex)`}
          />
        </div>
      )}
    </Field>
  )
}
