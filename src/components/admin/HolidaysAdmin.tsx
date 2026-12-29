import { useCallback, useEffect, useMemo, useState } from 'react'
import { DateTime } from 'luxon'
import {
  CheckCircle2,
  Eye,
  Mail,
  PartyPopper,
  Pencil,
  PlugZap,
  Plus,
  Search,
  Send,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import { Alert, Button, Dialog, Field, Spinner, inputClass } from '../ui'
import { useToast } from '../../context/ToastContext'
import { callFunction, friendlyError, supabase } from '../../lib/supabase'
import {
  SPECIAL_DAY_COLUMNS,
  isMissingTable,
  rangeLabel,
  useAppSettings,
  usePeople,
  type AppSettings,
  type SpecialDay,
} from '../../lib/holidays'
import { nowInBrussels } from '../../lib/time'

interface StaffRow {
  email: string
  full_name: string
  sodeco_worker_id: string | null
  sodeco_employer: string | null
  /** French employees: their number in Silae. Missing until the Silae database update has run. */
  silae_matricule?: string | null
  active: boolean
}

/** Has the Silae database update (20261229000000_silae_france.sql) run? Its settings columns are there. */
function silaeReady(settings: AppSettings): boolean {
  return 'silae_last_sync_at' in settings
}

function Card({
  title,
  subtitle,
  icon,
  actions,
  children,
}: {
  title: string
  subtitle?: React.ReactNode
  icon: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  hint?: string
  disabled?: boolean
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
          checked ? 'bg-primary' : 'bg-line'
        }`}
      >
        <span
          className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`}
        />
      </span>
      <span className="text-sm">
        <span className="font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  )
}

function when(iso: string | null): string {
  if (!iso) return 'never'
  const dt = DateTime.fromISO(iso)
  return `${dt.toFormat('ccc d LLL, HH:mm')} (${dt.toRelative()})`
}

export default function HolidaysAdmin() {
  const { settings, reload } = useAppSettings()
  if (!settings) return <Spinner label="Loading settings…" />
  return (
    <div className="space-y-5">
      <WeeklyEmailCard settings={settings} reload={reload} />
      <SpecialDaysCard />
      <EmployeeListCard settings={settings} />
      <SodiweCard settings={settings} />
      <SilaeCard settings={settings} />
    </div>
  )
}

// ---------------------------------------------------------------------
// Special days (festival, ski trip…)
// ---------------------------------------------------------------------

function SpecialDaysCard() {
  const toast = useToast()
  const today = nowInBrussels().toISODate()!
  const [list, setList] = useState<SpecialDay[] | null>(null)
  const [missing, setMissing] = useState(false)
  const [editing, setEditing] = useState<SpecialDay | 'new' | null>(null)
  const [removing, setRemoving] = useState<SpecialDay | null>(null)
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('special_days')
      .select(SPECIAL_DAY_COLUMNS)
      .gte('end_date', today)
      .order('start_date')
    setMissing(isMissingTable(error))
    if (error && !isMissingTable(error)) toast(friendlyError(error), 'error')
    setList((data as SpecialDay[]) ?? [])
  }, [toast, today])

  useEffect(() => {
    void load()
  }, [load])

  async function remove() {
    if (!removing) return
    setWorking(true)
    const { error } = await supabase.from('special_days').delete().eq('id', removing.id)
    setWorking(false)
    if (error) return toast(friendlyError(error), 'error')
    toast(`${removing.name} is removed.`)
    setRemoving(null)
    await load()
  }

  return (
    <Card
      title="Special days"
      icon={<PartyPopper className="size-4" />}
      subtitle="Days everyone should know about, like the festival or the group ski trip. Everyone sees them in orange in the calendar, and in the weekly email. They don't change anyone's days off."
      actions={
        !missing && (
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Add a special day
          </Button>
        )
      }
    >
      {!list ? (
        <Spinner label="Loading special days…" />
      ) : missing ? (
        <Alert tone="warning">
          One database update first: run <span className="font-mono text-[13px]">20261204000000_special_days.sql</span>{' '}
          (in <span className="font-mono text-[13px]">supabase/migrations</span>) in Supabase → SQL Editor → New query →
          Run. Then reload this page.
        </Alert>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">
          No special days coming up. Click <span className="font-medium">Add a special day</span> to add one.
        </p>
      ) : (
        <ul className="divide-y divide-line-soft rounded-xl border border-line">
          {list.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="special-day grid size-8 shrink-0 place-items-center rounded-lg">
                <PartyPopper className="special-text size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{s.name}</p>
                <p className="truncate text-xs text-muted">
                  {rangeLabel(s.start_date, s.end_date)}
                  {s.note && ` · ${s.note}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(s)}
                className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
                aria-label={`Change ${s.name}`}
              >
                <Pencil className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setRemoving(s)}
                className="rounded-md p-1.5 text-muted hover:bg-red-500/10 hover:text-red-600"
                aria-label={`Remove ${s.name}`}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <SpecialDayDialog
          existing={editing === 'new' ? null : editing}
          defaultDate={today}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void load()
          }}
        />
      )}

      {removing && (
        <Dialog
          open
          onClose={() => setRemoving(null)}
          title="Remove this special day?"
          footer={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                Keep it
              </Button>
              <Button variant="danger" loading={working} onClick={remove}>
                Remove
              </Button>
            </>
          }
        >
          <p className="text-sm">
            <span className="font-semibold">{removing.name}</span> ({rangeLabel(removing.start_date, removing.end_date)})
            disappears from the calendar and the weekly email.
          </p>
        </Dialog>
      )}
    </Card>
  )
}

function SpecialDayDialog({
  existing,
  defaultDate,
  onClose,
  onSaved,
}: {
  existing: SpecialDay | null
  defaultDate: string
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState(existing?.name ?? '')
  const [from, setFrom] = useState(existing?.start_date ?? defaultDate)
  const [to, setTo] = useState(existing?.end_date ?? defaultDate)
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const row = { name: name.trim(), start_date: from, end_date: to, note: note.trim() || null }
    if (!row.name) return setError('Give the special day a name.')
    if (!from || !to) return setError('Pick a first and a last day.')
    if (to < from) return setError('The last day is before the first day.')
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 92) return setError('A special day lasts at most 3 months.')
    setSaving(true)
    const { error: err } = existing
      ? await supabase.from('special_days').update(row).eq('id', existing.id)
      : await supabase.from('special_days').insert(row)
    setSaving(false)
    if (err) return setError(friendlyError(err))
    toast(existing ? 'Your changes are saved.' : `${row.name} is added. Everyone sees it in the calendar now.`)
    onSaved()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={existing ? 'Change the special day' : 'Add a special day'}
      width="max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="special-day-form" loading={saving}>
            {existing ? 'Save changes' : 'Add'}
          </Button>
        </>
      }
    >
      <form id="special-day-form" onSubmit={submit} className="space-y-4">
        <Field label="Name" hint="Shown on every day of it, so keep it short. An emoji works too.">
          {(id) => (
            <input
              id={id}
              className={inputClass}
              value={name}
              maxLength={60}
              placeholder="e.g. 🎪 Festival or ⛷️ Group ski trip"
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First day">
            {(id) => (
              <input
                id={id}
                type="date"
                className={inputClass}
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value)
                  if (!to || to < e.target.value) setTo(e.target.value)
                }}
                required
              />
            )}
          </Field>
          <Field label="Last day">
            {(id) => (
              <input
                id={id}
                type="date"
                className={inputClass}
                value={to}
                min={from}
                onChange={(e) => setTo(e.target.value)}
                required
              />
            )}
          </Field>
        </div>
        <Field label="Note (optional)" hint="One line everyone sees with it.">
          {(id) => (
            <input
              id={id}
              className={inputClass}
              value={note}
              maxLength={200}
              placeholder="e.g. Everyone works on site"
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Dialog>
  )
}

// ---------------------------------------------------------------------
// Weekly email
// ---------------------------------------------------------------------

function WeeklyEmailCard({ settings, reload }: { settings: AppSettings; reload: () => Promise<void> }) {
  const toast = useToast()
  const { people } = usePeople()
  const custom = settings.digest_recipients.length > 0
  const [mode, setMode] = useState<'everyone' | 'custom'>(custom ? 'custom' : 'everyone')
  const [addresses, setAddresses] = useState(settings.digest_recipients.join('\n'))
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<'preview' | 'test' | 'send' | null>(null)
  const [preview, setPreview] = useState<{ subject: string; html: string; recipients: number } | null>(null)
  const [confirmSend, setConfirmSend] = useState(false)

  const parsed = addresses
    .split(/[\s,;]+/)
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
  const dirty =
    (mode === 'everyone' && custom) ||
    (mode === 'custom' && parsed.join(',') !== settings.digest_recipients.join(','))

  async function update(values: Partial<AppSettings>, message: string) {
    setSaving(true)
    const { error } = await supabase.from('app_settings').update(values).eq('id', true)
    setSaving(false)
    if (error) return toast(friendlyError(error), 'error')
    toast(message)
    await reload()
  }

  async function run(action: 'preview' | 'test' | 'send') {
    setBusy(action)
    try {
      if (action === 'preview') {
        setPreview(await callFunction('holiday-digest', { action }))
      } else if (action === 'test') {
        const result = await callFunction<{ to: string }>('holiday-digest', { action })
        toast(`Test email sent to ${result.to}.`)
      } else {
        const result = await callFunction<{ sent?: number; skipped?: string }>('holiday-digest', { action })
        toast(result.skipped ?? `Sent to ${result.sent} people.`)
        setConfirmSend(false)
        await reload()
      }
    } catch (err) {
      toast(`${friendlyError(err)} Is the holiday-digest function deployed? (see README)`, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card
      title="Weekly email"
      icon={<Mail className="size-4" />}
      subtitle="Every Friday afternoon: who is off next week (“Full week” or the exact days), plus the 4 weeks after."
      actions={
        <>
          <Button size="sm" icon={<Eye className="size-4" />} loading={busy === 'preview'} onClick={() => run('preview')}>
            Preview
          </Button>
          <Button size="sm" icon={<Send className="size-4" />} loading={busy === 'test'} onClick={() => run('test')}>
            Send me a test
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Toggle
          checked={settings.digest_enabled}
          disabled={saving}
          onChange={(value) =>
            update({ digest_enabled: value }, value ? 'The weekly email is on.' : 'The weekly email is off.')
          }
          label="Send the weekly email automatically"
          hint={`Last sent: ${when(settings.digest_last_sent_at)}${
            settings.digest_last_sent_count ? ` to ${settings.digest_last_sent_count} people` : ''
          }.`}
        />

        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-[13px] font-medium">Who gets it</legend>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" name="digest-mode" checked={mode === 'everyone'} onChange={() => setMode('everyone')} className="mt-1 accent-[var(--primary)]" />
            <span>
              Everyone: all accounts and everyone on the employee list ({people.length} people). They are in BCC, so
              nobody can reply to all.
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" name="digest-mode" checked={mode === 'custom'} onChange={() => setMode('custom')} className="mt-1 accent-[var(--primary)]" />
            <span>Only these addresses, e.g. a distribution list like iedereen@paradisecity.be</span>
          </label>
          {mode === 'custom' && (
            <textarea
              className={`${inputClass} h-24 py-2`}
              value={addresses}
              onChange={(e) => setAddresses(e.target.value)}
              placeholder={'iedereen@paradisecity.be\nteam@touquetmusicbeach.com'}
              aria-label="Email addresses, one per line"
            />
          )}
          {dirty && (
            <Button
              size="sm"
              variant="primary"
              loading={saving}
              disabled={mode === 'custom' && parsed.length === 0}
              onClick={() =>
                update({ digest_recipients: mode === 'everyone' ? [] : parsed }, 'Recipients of the weekly email are saved.')
              }
            >
              Save recipients
            </Button>
          )}
        </fieldset>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button size="sm" variant="ghost" icon={<Send className="size-4" />} onClick={() => setConfirmSend(true)}>
            Send to everyone now
          </Button>
          <p className="text-xs text-muted">
            The email is about next week. The automatic Friday email starts once its schedule is switched on (see
            README: “The weekly holiday email”).
          </p>
        </div>
      </div>

      {preview && (
        <Dialog open onClose={() => setPreview(null)} title={preview.subject} width="max-w-2xl">
          <p className="mb-3 text-sm text-muted">This is what {preview.recipients} people would receive right now.</p>
          <iframe
            title="Preview of the weekly email"
            srcDoc={preview.html}
            sandbox=""
            className="h-[60vh] w-full rounded-lg border border-line bg-white"
          />
        </Dialog>
      )}

      {confirmSend && (
        <Dialog
          open
          onClose={() => setConfirmSend(false)}
          title="Send the weekly email now?"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmSend(false)}>
                Cancel
              </Button>
              <Button variant="primary" loading={busy === 'send'} onClick={() => run('send')}>
                Send now
              </Button>
            </>
          }
        >
          <p className="text-sm">
            Everyone on the list gets the email about next week right away. The automatic email on Friday is then
            skipped for that week, so nobody gets it twice.
          </p>
        </Dialog>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------------
// Employee list
// ---------------------------------------------------------------------

interface ParsedLine {
  email: string
  full_name: string
  /** The Sodiwe number (Belgium) or the Silae number (France), depending on the chosen payroll. */
  number: string | null
}

type Payroll = 'sodiwe' | 'silae'

/** One employee per line: email, name, payroll number (comma, semicolon or tab; pasted from Excel works). */
function parseEmployees(text: string): { rows: ParsedLine[]; errors: string[] } {
  const rows: ParsedLine[] = []
  const errors: string[] = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const cells = line.split(/\t|;|,/).map((c) => c.trim())
    const emailIndex = cells.findIndex((c) => c.includes('@'))
    if (emailIndex === -1) {
      if (i === 0) return // a header row
      errors.push(`Line ${i + 1}: no email address`)
      return
    }
    const email = cells[emailIndex].toLowerCase()
    const others = cells.filter((_, j) => j !== emailIndex)
    const number = others.find((c) => /^[0-9A-Za-z-]{1,40}$/.test(c) && /\d/.test(c)) ?? null
    const name = others.filter((c) => c && c !== number).join(' ').replace(/\s+/g, ' ').trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push(`Line ${i + 1}: “${email}” is not a valid email address`)
    else rows.push({ email, full_name: name || email.split('@')[0], number })
  })
  return { rows, errors }
}

function EmployeeListCard({ settings }: { settings: AppSettings }) {
  const toast = useToast()
  const withSilae = silaeReady(settings)
  const [staff, setStaff] = useState<StaffRow[] | null>(null)
  const [accounts, setAccounts] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [payroll, setPayroll] = useState<Payroll>('sodiwe')
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState<StaffRow | null>(null)

  const load = useCallback(async () => {
    const [{ data, error }, { data: profiles }] = await Promise.all([
      // '*': the Silae number is only there once its database update has run.
      supabase.from('staff').select('*').order('full_name'),
      supabase.from('profiles').select('email'),
    ])
    if (error) toast(friendlyError(error), 'error')
    setStaff((data as StaffRow[]) ?? [])
    setAccounts(new Set((profiles ?? []).map((p) => p.email)))
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const parsed = useMemo(() => parseEmployees(text), [text])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (staff ?? []).filter(
      (s) =>
        !q ||
        s.full_name.toLowerCase().includes(q) ||
        s.email.includes(q) ||
        s.sodeco_worker_id?.includes(q) ||
        s.silae_matricule?.toLowerCase().includes(q),
    )
  }, [staff, query])

  async function save() {
    if (parsed.rows.length === 0) return
    setSaving(true)
    // Someone has one payroll: a Silae number replaces a Sodiwe number and the other way round.
    const rows = parsed.rows.map((r) =>
      payroll === 'silae'
        ? { email: r.email, full_name: r.full_name, silae_matricule: r.number, sodeco_worker_id: null, active: true }
        : {
            email: r.email,
            full_name: r.full_name,
            sodeco_worker_id: r.number,
            ...(withSilae ? { silae_matricule: null } : {}),
            active: true,
          },
    )
    const { error } = await supabase.from('staff').upsert(rows, { onConflict: 'email' })
    setSaving(false)
    if (error) return toast(friendlyError(error), 'error')
    toast(`${parsed.rows.length} ${parsed.rows.length === 1 ? 'employee' : 'employees'} saved.`)
    setAdding(false)
    setText('')
    await load()
  }

  async function remove() {
    if (!removing) return
    const { error } = await supabase.from('staff').delete().eq('email', removing.email)
    if (error) return toast(friendlyError(error), 'error')
    toast(`${removing.full_name} is removed from the employee list.`)
    setRemoving(null)
    await load()
  }

  const missingNumbers = (staff ?? []).filter((s) => !s.sodeco_worker_id && !s.silae_matricule).length

  return (
    <Card
      title={`Employee list${staff ? ` (${staff.length})` : ''}`}
      icon={<Upload className="size-4" />}
      subtitle={
        withSilae
          ? 'Everyone on this list shows up in the planner, also without an account, and their days off come from payroll: full-time employees of Paradise City from Sodiwe, French employees (with a Silae number) from Silae. They don\'t add days off by hand.'
          : 'Everyone on this list is a full-time employee: they show up in the planner, also without an account, and their days off come from Sodiwe.'
      }
      actions={
        <Button size="sm" variant="primary" icon={<Upload className="size-4" />} onClick={() => setAdding(true)}>
          Add or update employees
        </Button>
      }
    >
      {!staff ? (
        <Spinner label="Loading employees…" />
      ) : staff.length === 0 ? (
        <Alert tone="info">
          The list is empty. Click <span className="font-medium">Add or update employees</span> and paste the email list
          (with names and Sodiwe numbers).
        </Alert>
      ) : (
        <>
          {missingNumbers > 0 && (
            <div className="mb-3">
              <Alert tone="warning">
                {missingNumbers} {missingNumbers === 1 ? 'employee has' : 'employees have'} no{' '}
                {withSilae ? 'Sodiwe or Silae' : 'Sodiwe'} number yet. Their days off can't be matched until you add it.
              </Alert>
            </div>
          )}
          <div className="relative mb-3 w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              className={`${inputClass} pl-9`}
              placeholder="Search by name, email or number"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Email</th>
                  <th className="px-3 py-2 font-semibold">{withSilae ? 'Payroll no.' : 'Sodiwe no.'}</th>
                  <th className="px-3 py-2 font-semibold">Account</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.email} className="border-t border-line-soft">
                    <td className="px-3 py-2 font-medium">{s.full_name}</td>
                    <td className="px-3 py-2 text-muted">{s.email}</td>
                    <td className="px-3 py-2 tabular-nums">
                      {s.silae_matricule ? (
                        <>
                          <span className="text-muted">Silae</span> {s.silae_matricule}
                        </>
                      ) : s.sodeco_worker_id ? (
                        <>
                          {withSilae && <span className="text-muted">Sodiwe</span>} {s.sodeco_worker_id}
                        </>
                      ) : (
                        <span className="text-amber-600">missing</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-muted">{accounts.has(s.email) ? 'Yes' : 'Not yet'}</td>
                    <td className="px-3 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => setRemoving(s)}
                        className="rounded-md p-1.5 text-muted hover:bg-red-500/10 hover:text-red-600"
                        aria-label={`Remove ${s.full_name} from the list`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {adding && (
        <Dialog
          open
          onClose={() => setAdding(false)}
          title="Add or update employees"
          width="max-w-2xl"
          footer={
            <>
              <Button variant="ghost" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button variant="primary" loading={saving} disabled={parsed.rows.length === 0} onClick={save}>
                Save {parsed.rows.length || ''} {parsed.rows.length === 1 ? 'employee' : 'employees'}
              </Button>
            </>
          }
        >
          {withSilae && (
            <fieldset className="mb-3">
              <legend className="mb-1.5 text-sm font-medium">Whose numbers are these?</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {(
                  [
                    ['sodiwe', 'Full-time employees in Belgium (Sodiwe numbers)'],
                    ['silae', 'French employees (Silae numbers, e.g. 00001)'],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="payroll"
                      value={value}
                      checked={payroll === value}
                      onChange={() => setPayroll(value)}
                      className="accent-[var(--primary)]"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <p className="mb-3 text-sm text-muted">
            One employee per line:{' '}
            <span className="font-medium text-fg">
              email, full name, {payroll === 'silae' ? 'Silae number (matricule)' : 'Sodiwe worker number'}
            </span>
            . Copying the three columns from Excel works too. Someone who is already on the list is updated. The days
            off they added by hand are removed: from now on they come from {payroll === 'silae' ? 'Silae' : 'Sodiwe'}.
          </p>
          <textarea
            className={`${inputClass} h-48 py-2 font-mono text-[13px]`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              payroll === 'silae'
                ? 'camille@touquetmusicbeach.com, Camille Martin, 00001\nhugo@touquetmusicbeach.com, Hugo Bernard, 00002'
                : 'sofie@paradisecity.be, Sofie Vermeulen, 1001\njan@paradisecity.be, Jan Peeters, 1002'
            }
            aria-label="Employees, one per line"
            data-autofocus
          />
          {parsed.rows.length > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-emerald-600">
              <CheckCircle2 className="size-4" /> {parsed.rows.length} ready to save
              {parsed.rows.some((r) => !r.number) &&
                ` (${parsed.rows.filter((r) => !r.number).length} without a ${payroll === 'silae' ? 'Silae' : 'Sodiwe'} number)`}
            </p>
          )}
          {parsed.errors.length > 0 && (
            <div className="mt-2">
              <Alert tone="warning">
                <ul className="list-disc pl-4">
                  {parsed.errors.slice(0, 8).map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </Alert>
            </div>
          )}
        </Dialog>
      )}

      {removing && (
        <Dialog
          open
          onClose={() => setRemoving(null)}
          title={`Remove ${removing.full_name} from the employee list?`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={remove}>
                Remove
              </Button>
            </>
          }
        >
          <p className="text-sm">
            Their days off are no longer synced from {removing.silae_matricule ? 'Silae' : 'Sodiwe'}. If they have an
            account, it stays; you can change their status in Admin → Users.
          </p>
        </Dialog>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------------
// Sodiwe connection
// ---------------------------------------------------------------------

/** The daily task runs at 11:00 (Brussels time) on the computer that has Sodiwe access. */
function nextSodiweRun(): string {
  const now = nowInBrussels()
  return now < now.set({ hour: 11, minute: 0, second: 0, millisecond: 0 }) ? 'today at 11:00' : 'tomorrow at 11:00'
}

/** More than a day without any run: the computer was probably off, or the task is gone. */
function sodiweStale(settings: AppSettings): boolean {
  const last = settings.sodeco_last_sync_at
  return !!last && DateTime.now().diff(DateTime.fromISO(last), 'hours').hours > 26
}

const STALE_HINT =
  "Is the computer that runs it on, and is the task still in Task Scheduler? It catches up as soon as it's back."

/** One line at the top of Admin: when Sodiwe last synced, whether it worked, and the next run. */
export function SodiweStatusLine({ onDetails }: { onDetails?: () => void }) {
  const { settings } = useAppSettings()
  if (!settings) return null
  const last = settings.sodeco_last_sync_at
  const stale = sodiweStale(settings)
  const [dot, text] = !last
    ? ['bg-slate-400', 'Not set up yet.']
    : stale
      ? ['bg-amber-500', `No sync since ${when(last)}. ${STALE_HINT}`]
      : settings.sodeco_last_sync_ok
        ? ['bg-emerald-500', `Last synced ${when(last)}. Next run ${nextSodiweRun()}.`]
        : ['bg-red-500', `The last sync failed, ${when(last)}. Next run ${nextSodiweRun()}.`]
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
      <span className={`size-2.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      <span className="font-medium">Sodiwe sync</span>
      <span className="min-w-0 flex-1 basis-64 text-muted">{text}</span>
      {onDetails && (
        <button type="button" onClick={onDetails} className="text-sm font-medium text-primary hover:underline">
          Details
        </button>
      )}
    </div>
  )
}

function SodiweCard({ settings }: { settings: AppSettings }) {
  const synced = settings.sodeco_last_sync_at

  return (
    <Card
      title="Sodiwe connection"
      icon={<PlugZap className="size-4" />}
      subtitle="Every day at 11:00, a Windows computer with Sodiwe access copies the days off of everyone on the employee list from Sodiwe into the planner."
    >
      <div className="space-y-4">
        {!synced ? (
          <Alert tone="info">
            Not connected yet. Follow “Connect Sodiwe” in the README to set up the daily sync on a Windows computer.
          </Alert>
        ) : settings.sodeco_last_sync_ok ? (
          <Alert tone="success" icon={<CheckCircle2 className="size-4 text-emerald-500" />}>
            Last sync: {when(synced)}. {settings.sodeco_last_sync_message}
          </Alert>
        ) : (
          <Alert tone="error" icon={<TriangleAlert className="size-4 text-red-500" />}>
            The last sync failed ({when(synced)}): {settings.sodeco_last_sync_message}
          </Alert>
        )}
        {sodiweStale(settings) && (
          <Alert tone="warning">
            No sync for more than a day. {STALE_HINT}
          </Alert>
        )}
        <p className="text-xs text-muted">
          {synced && <>Next run: {nextSodiweRun()}. </>}
          To sync right away: on that computer, open Task Scheduler and run{' '}
          <span className="font-medium">Paradise City Office - Sodiwe sync</span>. Full-time employees' days off only come
          from Sodiwe; nobody adds them by hand.
        </p>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------
// Silae connection (France)
// ---------------------------------------------------------------------

/** GitHub runs the Silae sync every day at 05:17 UTC (.github/workflows/silae-sync.yml), often a few minutes late. */
function nextSilaeRun(): string {
  const now = DateTime.utc()
  let run = now.set({ hour: 5, minute: 17, second: 0, millisecond: 0 })
  if (run <= now) run = run.plus({ days: 1 })
  const local = run.setZone('Europe/Brussels')
  const day = local.hasSame(nowInBrussels(), 'day') ? 'today' : 'tomorrow'
  return `${day} around ${local.toFormat('HH:mm')}`
}

/** Connected, but nothing is copied until it's decided which absence codes are holidays (sick leave stays out). */
function silaeWaitingForCodes(settings: AppSettings): boolean {
  return !settings.silae_last_sync_ok && !!settings.silae_last_sync_message?.startsWith('Nothing is copied yet')
}

function silaeStale(settings: AppSettings): boolean {
  const last = settings.silae_last_sync_at
  return !!last && DateTime.now().diff(DateTime.fromISO(last), 'hours').hours > 26
}

const SILAE_STALE_HINT =
  'Check “Sync Silae absences (France)” under Actions on GitHub: GitHub pauses scheduled runs after 60 days without changes to the repository.'

/** One line at the top of Admin, once Silae is connected: when it last synced and whether it worked. */
export function SilaeStatusLine({ onDetails }: { onDetails?: () => void }) {
  const { settings } = useAppSettings()
  const last = settings?.silae_last_sync_at
  if (!settings || !last) return null
  const [dot, text] = silaeStale(settings)
    ? ['bg-amber-500', `No sync since ${when(last)}. ${SILAE_STALE_HINT}`]
    : silaeWaitingForCodes(settings)
      ? ['bg-amber-500', `Connected, ${when(last)}. Nothing is copied until the absence codes are chosen (see Details).`]
      : settings.silae_last_sync_ok
      ? ['bg-emerald-500', `Last synced ${when(last)}. Next run ${nextSilaeRun()}.`]
      : ['bg-red-500', `The last sync didn't work, ${when(last)}. Next run ${nextSilaeRun()}.`]
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
      <span className={`size-2.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      <span className="font-medium">Silae sync (France)</span>
      <span className="min-w-0 flex-1 basis-64 text-muted">{text}</span>
      {onDetails && (
        <button type="button" onClick={onDetails} className="text-sm font-medium text-primary hover:underline">
          Details
        </button>
      )}
    </div>
  )
}

function SilaeCard({ settings }: { settings: AppSettings }) {
  const ready = silaeReady(settings)
  const synced = settings.silae_last_sync_at ?? null

  return (
    <Card
      title="Silae connection (France)"
      icon={<PlugZap className="size-4" />}
      subtitle="Every morning, GitHub copies the days off of everyone on the employee list with a Silae number from Silae (the French payroll, at RFN) into the planner. Requests that aren't approved yet show as requested."
    >
      <div className="space-y-4">
        {!ready ? (
          <Alert tone="info">
            Not set up yet. First run the database update <span className="font-medium">20261229000000_silae_france.sql</span>{' '}
            (docs/FINISH-SETUP.md), then follow “Connect Silae” in the README.
          </Alert>
        ) : !synced ? (
          <Alert tone="info">
            Not connected yet. Follow “Connect Silae” in the README: it needs the API keys from RFN and the Silae numbers on
            the employee list.
          </Alert>
        ) : silaeWaitingForCodes(settings) ? (
          <Alert tone="warning">
            Connected ({when(synced)}), waiting for one choice. {settings.silae_last_sync_message}
          </Alert>
        ) : settings.silae_last_sync_ok ? (
          <Alert tone="success" icon={<CheckCircle2 className="size-4 text-emerald-500" />}>
            Last sync: {when(synced)}. {settings.silae_last_sync_message}
          </Alert>
        ) : (
          <Alert tone="error" icon={<TriangleAlert className="size-4 text-red-500" />}>
            The last sync didn't work ({when(synced)}): {settings.silae_last_sync_message}
          </Alert>
        )}
        {silaeStale(settings) && <Alert tone="warning">No sync for more than a day. {SILAE_STALE_HINT}</Alert>}
        {ready && (
          <p className="text-xs text-muted">
            {synced && <>Next run: {nextSilaeRun()}. </>}
            To sync right away: on GitHub, open Actions → <span className="font-medium">Sync Silae absences (France)</span>{' '}
            → Run workflow. The French employees on the list don't add days off by hand; the Austrian team and other
            French colleagues still do.
          </p>
        )}
      </div>
    </Card>
  )
}
