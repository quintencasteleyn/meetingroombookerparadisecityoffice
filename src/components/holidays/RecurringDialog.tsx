import { useState, type FormEvent } from 'react'
import { Pencil, Repeat, Trash2 } from 'lucide-react'
import { Alert, Button, Dialog, Field, inputClass } from '../ui'
import { useToast } from '../../context/ToastContext'
import { friendlyError, supabase } from '../../lib/supabase'
import { recurringLabel, type Person, type RecurringDayOff } from '../../lib/holidays'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

type Part = RecurringDayOff['day_part']
type Draft = Omit<RecurringDayOff, 'id'>

interface RecurringDialogProps {
  onClose: () => void
  /** After a change was saved, so the calendar reloads. */
  onChanged: () => void
  me: { email: string; full_name: string }
  /** Admins can set a recurring day off for anyone in the planner. */
  people: Person[] | null
  /** Everyone's recurring days off. */
  rules: RecurringDayOff[]
  /** The database update for recurring days off hasn't been run yet. */
  missing: boolean
  /**
   * Set while an admin views the app as a colleague: changes stay on the page
   * instead of going to the database.
   */
  practice?: {
    save: (rule: RecurringDayOff) => void
    remove: (id: string) => void
  }
}

const EMPTY = { weekday: 3, day_part: 'full' as Part, starts_on: '', ends_on: '' }

export default function RecurringDialog({ onClose, onChanged, me, people, rules, missing, practice }: RecurringDialogProps) {
  const toast = useToast()
  const [person, setPerson] = useState(me.email)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const theirs = rules.filter((r) => r.person_email === person).sort((a, b) => a.weekday - b.weekday)
  const forSomeoneElse = person !== me.email
  const name = people?.find((p) => p.email === person)?.full_name ?? person

  function startEditing(rule: RecurringDayOff) {
    setError(null)
    setEditingId(rule.id)
    setForm({
      weekday: rule.weekday,
      day_part: rule.day_part,
      starts_on: rule.starts_on ?? '',
      ends_on: rule.ends_on ?? '',
    })
  }

  function resetForm() {
    setEditingId(null)
    setForm(EMPTY)
    setError(null)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (form.starts_on && form.ends_on && form.ends_on < form.starts_on) {
      return setError('The last day is before the first day.')
    }
    const clash = theirs.find((r) => r.weekday === form.weekday && r.id !== editingId)
    if (clash) {
      return setError(
        `${forSomeoneElse ? `${name} is` : "You're"} already off every ${WEEKDAYS[form.weekday - 1]}. Change that one instead (the pencil).`,
      )
    }
    const row: Draft = {
      person_email: person,
      weekday: form.weekday,
      day_part: form.day_part,
      starts_on: form.starts_on || null,
      ends_on: form.ends_on || null,
    }

    if (practice) {
      practice.save({ id: editingId ?? `practice-${Math.random().toString(36).slice(2)}`, ...row })
      toast('Practice only: this recurring day off is not saved.')
      resetForm()
      return
    }

    setSaving(true)
    const { person_email, ...changes } = row
    const { error: err } = editingId
      ? await supabase.from('recurring_days_off').update(changes).eq('id', editingId)
      : await supabase.from('recurring_days_off').insert({ person_email, ...changes })
    setSaving(false)
    if (err) return setError(friendlyError(err))
    toast(editingId ? 'Your changes are saved.' : 'Recurring day off added. Your colleagues see it in the calendar.')
    resetForm()
    onChanged()
  }

  async function remove(rule: RecurringDayOff) {
    setError(null)
    if (practice) {
      practice.remove(rule.id)
      toast('Practice: removed. Nothing was saved.')
      if (editingId === rule.id) resetForm()
      return
    }
    const { error: err } = await supabase.from('recurring_days_off').delete().eq('id', rule.id)
    if (err) return setError(friendlyError(err))
    toast('Recurring day off removed.')
    if (editingId === rule.id) resetForm()
    onChanged()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Recurring day off"
      width="max-w-md"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Done
        </Button>
      }
    >
      {missing ? (
        <Alert tone="warning">
          One database update first: an admin runs{' '}
          <span className="font-mono text-[13px]">20261221000000_recurring_days_off.sql</span> in Supabase.
        </Alert>
      ) : (
        <form id="recurring-form" onSubmit={submit} className="space-y-4">
          {practice && (
            <Alert tone="warning">
              Practice: you're viewing the app as a colleague, so this stays on this page and is not saved.
            </Alert>
          )}
          <p className="text-sm text-muted">
            A day off that comes back every week, for example when {forSomeoneElse ? 'someone works' : 'you work'} 4
            days out of 5. Colleagues see it in the calendar, in grey as standard. Public holidays and planned days off take its
            place on those days.
          </p>

          {people && (
            <Field label="Who">
              {(id) => (
                <select
                  id={id}
                  className={inputClass}
                  value={person}
                  onChange={(e) => {
                    setPerson(e.target.value)
                    resetForm()
                  }}
                >
                  {!people.some((p) => p.email === me.email) && <option value={me.email}>{me.full_name} (you)</option>}
                  {people.map((p) => (
                    <option key={p.email} value={p.email}>
                      {p.full_name}
                      {p.email === me.email ? ' (you)' : ''}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}

          {theirs.length > 0 && (
            <ul className="space-y-2">
              {theirs.map((r) => (
                <li
                  key={r.id}
                  className={`chip chip-recurring flex items-center gap-2 rounded-lg py-1.5 pl-3 pr-1 text-[13px] ${
                    editingId === r.id ? 'ring-2 ring-primary/40' : ''
                  }`}
                >
                  <Repeat className="size-3.5 shrink-0" />
                  <span className="min-w-0 truncate font-semibold">{recurringLabel(r)}</span>
                  <span className="ml-auto flex shrink-0 gap-0.5">
                    <button
                      type="button"
                      onClick={() => startEditing(r)}
                      className="rounded-md p-1.5 hover:bg-surface-2 hover:text-fg"
                      aria-label={`Change ${recurringLabel(r, false)}`}
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(r)}
                      className="rounded-md p-1.5 hover:bg-red-500/10 hover:text-red-600"
                      aria-label={`Remove ${recurringLabel(r, false)}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-3 rounded-xl border border-line p-3">
            <p className="text-[13px] font-semibold">{editingId ? 'Change this recurring day off' : 'Add a recurring day off'}</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Every">
                {(id) => (
                  <select
                    id={id}
                    className={inputClass}
                    value={form.weekday}
                    onChange={(e) => setForm({ ...form, weekday: Number(e.target.value) })}
                  >
                    {WEEKDAYS.map((d, i) => (
                      <option key={d} value={i + 1}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Part of the day">
                {(id) => (
                  <select
                    id={id}
                    className={inputClass}
                    value={form.day_part}
                    onChange={(e) => setForm({ ...form, day_part: e.target.value as Part })}
                  >
                    <option value="full">The whole day</option>
                    <option value="am">Morning only</option>
                    <option value="pm">Afternoon only</option>
                  </select>
                )}
              </Field>
              <Field label="From (optional)">
                {(id) => (
                  <input
                    id={id}
                    type="date"
                    className={inputClass}
                    value={form.starts_on}
                    onChange={(e) => setForm({ ...form, starts_on: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Until (optional)">
                {(id) => (
                  <input
                    id={id}
                    type="date"
                    className={inputClass}
                    value={form.ends_on}
                    min={form.starts_on || undefined}
                    onChange={(e) => setForm({ ...form, ends_on: e.target.value })}
                  />
                )}
              </Field>
            </div>
            <p className="text-xs text-muted">Leave the dates empty for a day off that applies every week, with no start or end.</p>
            {error && <Alert tone="error">{error}</Alert>}
            <div className="flex justify-end gap-2">
              {editingId && (
                <Button variant="ghost" size="sm" type="button" onClick={resetForm}>
                  Cancel
                </Button>
              )}
              <Button variant="primary" size="sm" type="submit" loading={saving}>
                {editingId ? 'Save changes' : 'Add'}
              </Button>
            </div>
          </div>
        </form>
      )}
    </Dialog>
  )
}
