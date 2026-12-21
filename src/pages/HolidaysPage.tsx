import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Repeat } from 'lucide-react'
import { Button, Dialog } from '../components/ui'
import MonthGrid from '../components/holidays/MonthGrid'
import DayPanel, { absenceRange } from '../components/holidays/DayPanel'
import AbsenceDialog from '../components/holidays/AbsenceDialog'
import RecurringDialog from '../components/holidays/RecurringDialog'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLocalPreference } from '../lib/hooks'
import { friendlyError, supabase } from '../lib/supabase'
import { nowInBrussels } from '../lib/time'
import {
  ABSENCE_COLUMNS,
  addsOwnDaysOff,
  absencesByDay,
  addDays,
  isWorkingDay,
  mondayOf,
  recurringAbsences,
  specialDaysByDay,
  useAbsences,
  usePeople,
  useRecurringDaysOff,
  useSpecialDays,
  type Absence,
  type RecurringDayOff,
} from '../lib/holidays'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

type Filter = 'all' | 'employee' | 'freelancer' | 'france_austria'

/** Days off an admin adds while viewing the app as a colleague: kept in the page only, never saved. */
const PRACTICE = 'practice-'

function dayCount(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
}

/** The checks the database runs on days off, for practice days off that never reach it. */
function practiceProblem(row: Absence, others: Absence[], today: string): string | null {
  if (dayCount(row.start_date, row.end_date) > 366) return 'Add at most one year of days off in one go.'
  if (row.end_date < addDays(today, -366)) return "Days off more than a year ago can't be added."
  if (row.start_date > addDays(today, 731)) return 'Days off can be planned at most two years ahead.'
  const overlaps = others.some(
    (a) =>
      a.id !== row.id &&
      a.start_date <= row.end_date &&
      a.end_date >= row.start_date &&
      // A morning and an afternoon on the same day are fine together.
      !(a.day_part !== 'full' && row.day_part !== 'full' && a.day_part !== row.day_part),
  )
  return overlaps ? 'These dates overlap with days off that are already planned.' : null
}

/** 'YYYY-MM-01' shifted by n months. */
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 + n, 1))
  return date.toISOString().slice(0, 10)
}

function lastDayOf(month: string): string {
  return addDays(shiftMonth(month, 1), -1)
}

function monthTitle(first: string, last: string): string {
  const [y1, m1] = first.split('-').map(Number)
  const [y2, m2] = last.split('-').map(Number)
  if (first === last) return `${MONTHS[m1 - 1]} ${y1}`
  if (y1 === y2) return `${MONTHS[m1 - 1]} – ${MONTHS[m2 - 1]} ${y2}`
  return `${MONTHS[m1 - 1]} ${y1} – ${MONTHS[m2 - 1]} ${y2}`
}

export default function HolidaysPage() {
  const { profile, isAdmin, viewAs } = useAuth()
  const toast = useToast()
  const today = nowInBrussels().toISODate()!
  const thisMonth = `${today.slice(0, 8)}01`

  const [month, setMonth] = useState(thisMonth)
  const [countPref, setCountPref] = useLocalPreference<'1' | '2'>('pcr-holiday-months', '2')
  const [filter, setFilter] = useLocalPreference<Filter>('pcr-holiday-filter', 'all')
  const [selected, setSelected] = useState(today)
  const [editing, setEditing] = useState<Absence | 'new' | null>(null)
  // The day that was clicked to add days off (the "Add days off" button starts from the selected day).
  const [newFrom, setNewFrom] = useState<string | null>(null)
  const [sodiweHint, setSodiweHint] = useState(false)
  const [hideSodiweHint, setHideSodiweHint] = useLocalPreference<'0' | '1'>('pcr-hide-sodiwe-hint', '0')
  const [removing, setRemoving] = useState<Absence | null>(null)
  const [recurringOpen, setRecurringOpen] = useState(false)
  const [working, setWorking] = useState(false)

  const count = countPref === '1' ? 1 : 2
  const months = useMemo(() => Array.from({ length: count }, (_, i) => shiftMonth(month, i)), [month, count])
  const from = months[0]
  const to = lastDayOf(months[months.length - 1])
  // Also load the week around the selected day and today, for the side panel.
  const loadFrom = [from, mondayOf(today), mondayOf(selected)].sort()[0]
  const loadTo = [to, addDays(mondayOf(today), 6), selected].sort().reverse()[0]

  const { absences: stored, reload } = useAbsences(loadFrom, loadTo)
  const { people: everyone } = usePeople()
  const { specialDays } = useSpecialDays(loadFrom, loadTo)
  const { rules: storedRules, missing: recurringMissing, reload: reloadRecurring } = useRecurringDaysOff()
  const specialsByDay = useMemo(() => specialDaysByDay(specialDays, loadFrom, loadTo), [specialDays, loadFrom, loadTo])

  const me = profile?.email ?? ''
  // An admin viewing the app as a colleague shows up in that colleague's group. When that
  // group adds its own days off, the admin's real days off make way for practice ones.
  const practising = viewAs !== null && addsOwnDaysOff(viewAs)
  const [practice, setPractice] = useState<Absence[]>([])
  useEffect(() => setPractice([]), [viewAs])
  const people = useMemo(() => {
    if (!viewAs || !profile) return everyone
    const self = { email: me, full_name: profile.full_name, work_type: viewAs, has_account: true }
    return everyone.some((p) => p.email === me)
      ? everyone.map((p) => (p.email === me ? { ...p, work_type: viewAs } : p))
      : [...everyone, self]
  }, [everyone, viewAs, profile, me])
  const byEmail = useMemo(() => new Map(people.map((p) => [p.email, p])), [people])
  const absences = useMemo(
    () =>
      practising
        ? [
            ...stored.filter((a) => a.person_email !== me),
            ...practice.filter((a) => a.start_date <= loadTo && a.end_date >= loadFrom),
          ].sort((a, b) => a.start_date.localeCompare(b.start_date))
        : stored,
    [practising, stored, practice, me, loadFrom, loadTo],
  )
  // Recurring days off (e.g. every Wednesday): everyone can set their own, whatever their group.
  // While an admin views the app as a colleague, their own make way for practice ones.
  const [practiceRules, setPracticeRules] = useState<RecurringDayOff[]>([])
  useEffect(() => setPracticeRules([]), [viewAs])
  const rules = useMemo(
    () => (viewAs ? [...storedRules.filter((r) => r.person_email !== me), ...practiceRules] : storedRules),
    [viewAs, storedRules, practiceRules, me],
  )
  const myRecurring = useMemo(() => rules.filter((r) => r.person_email === me), [rules, me])
  const withRecurring = useMemo(
    () => [...absences, ...recurringAbsences(rules, loadFrom, loadTo, absences)],
    [absences, rules, loadFrom, loadTo],
  )
  const personOf = useCallback((email: string) => byEmail.get(email), [byEmail])
  // Days off are added by hand by everyone except full-time employees (whose days
  // off come from Sodiwe only): by themselves, or by an admin for them.
  const canAddOwn = addsOwnDaysOff(profile?.work_type)
  const selfReporters = useMemo(() => people.filter((p) => addsOwnDaysOff(p.work_type)), [people])
  const canAddForOthers = isAdmin && selfReporters.length > 0
  const canChange = useCallback(
    (a: Absence) =>
      (!practising || a.id.startsWith(PRACTICE)) &&
      a.source === 'manual' &&
      addsOwnDaysOff(byEmail.get(a.person_email)?.work_type) &&
      (isAdmin || (a.person_email === me && canAddOwn)),
    [practising, isAdmin, me, canAddOwn, byEmail],
  )

  const visible = useMemo(
    () =>
      withRecurring.filter((a) => {
        if (filter === 'all') return true
        const type = byEmail.get(a.person_email)?.work_type ?? (a.source === 'sodeco' ? 'employee' : null)
        return type === filter
      }),
    [withRecurring, filter, byEmail],
  )
  const byDay = useMemo(() => absencesByDay(visible, loadFrom, loadTo), [visible, loadFrom, loadTo])

  // A day counts as busy when a quarter of the team is off (at least 3 people).
  const busyFrom = Math.max(3, Math.ceil(people.length / 4))

  const week = useMemo(() => {
    const monday = mondayOf(today)
    const totals = new Map<string, number>()
    for (let i = 0; i < 5; i++) {
      for (const a of byDay.get(addDays(monday, i)) ?? []) {
        totals.set(a.person_email, (totals.get(a.person_email) ?? 0) + (a.day_part === 'full' ? 1 : 0.5))
      }
    }
    return [...totals]
      .map(([email, days]) => ({ email, days }))
      .sort((a, b) => (byEmail.get(a.email)?.full_name ?? a.email).localeCompare(byEmail.get(b.email)?.full_name ?? b.email))
  }, [byDay, today, byEmail])

  const [myStored, setMine] = useState<Absence[]>([])
  const loadMine = useCallback(async () => {
    if (!me) return
    const { data } = await supabase
      .from('absences')
      .select(ABSENCE_COLUMNS)
      .eq('person_email', me)
      .gte('end_date', today)
      .order('start_date')
      .limit(20)
    setMine((data as Absence[]) ?? [])
  }, [me, today])
  useEffect(() => {
    void loadMine()
  }, [loadMine, stored]) // refresh together with the calendar
  const mine = useMemo(
    () =>
      practising
        ? practice
            .filter((a) => a.end_date >= today)
            .sort((a, b) => a.start_date.localeCompare(b.start_date))
            .slice(0, 20)
        : myStored,
    [practising, practice, today, myStored],
  )

  const savePractice = useCallback(
    (row: Absence) => {
      const problem = practiceProblem(row, practice, today)
      if (problem) return problem
      setPractice((list) => [...list.filter((a) => a.id !== row.id), row])
      return null
    },
    [practice, today],
  )

  const dayList = byDay.get(selected) ?? []
  const isEmployee = profile?.work_type === 'employee'
  const myNote = isEmployee ? 'Your days off come from Sodiwe. To change them, change them in Sodiwe.' : null

  // Clicking a day shows who is off. From today on, it also starts adding days off on that day
  // (or changes yours, if you're already off), and reminds full-time employees to use Sodiwe.
  const pickDay = useCallback(
    (day: string) => {
      setSelected(day)
      if (day < today || !isWorkingDay(day)) return
      if (canAddOwn) {
        const mineThatDay = absences.find(
          (a) => a.person_email === me && a.start_date <= day && a.end_date >= day && canChange(a),
        )
        setNewFrom(day)
        setEditing(mineThatDay ?? 'new')
      } else if (isEmployee && hideSodiweHint !== '1') {
        setSodiweHint(true)
      }
    },
    [today, canAddOwn, absences, me, canChange, isEmployee, hideSodiweHint],
  )

  async function remove() {
    if (!removing) return
    if (removing.id.startsWith(PRACTICE)) {
      setPractice((list) => list.filter((a) => a.id !== removing.id))
      toast('Practice days off removed. Nothing was saved.')
      setRemoving(null)
      return
    }
    setWorking(true)
    const { error } = await supabase.from('absences').delete().eq('id', removing.id)
    setWorking(false)
    if (error) return toast(friendlyError(error), 'error')
    toast('Days off removed.')
    setRemoving(null)
    void reload()
  }

  function goTo(day: string) {
    setSelected(day)
    const first = `${day.slice(0, 8)}01`
    if (!months.includes(first)) setMonth(first)
  }

  return (
    <div className="mx-auto flex max-w-[1760px] flex-col gap-4 px-3 py-5 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <div className="mr-auto min-w-0 basis-full sm:basis-auto">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{monthTitle(months[0], months[months.length - 1])}</h1>
          <p className="text-sm text-muted">Who is off, by name, every day</p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            onClick={() => {
              setMonth(thisMonth)
              setSelected(today)
            }}
          >
            Today
          </Button>
          <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Months shown">
          {(['1', '2'] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={countPref === n}
              onClick={() => setCountPref(n)}
              className={`rounded-md px-2.5 py-1 text-[13px] font-medium ${
                countPref === n ? 'bg-primary text-on-primary shadow-sm' : 'text-muted hover:text-fg'
              }`}
            >
              {n === '1' ? '1 month' : '2 months'}
            </button>
          ))}
        </div>
        <select
          aria-label="Show"
          className="h-8 rounded-lg border border-line bg-surface px-2 text-[13px]"
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
        >
          <option value="all">Everyone</option>
          <option value="employee">Full-time only</option>
          <option value="freelancer">Freelancers and other</option>
          <option value="france_austria">French and Austrian team</option>
        </select>
        {isEmployee && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
            <RefreshCw className="size-3.5" /> Your days off come from Sodiwe
          </span>
        )}
        {profile && (
          <Button size="sm" icon={<Repeat className="size-4" />} onClick={() => setRecurringOpen(true)}>
            Recurring day off
          </Button>
        )}
        {(canAddOwn || canAddForOthers) && (
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="size-4" />}
            onClick={() => {
              setNewFrom(null)
              setEditing('new')
            }}
          >
            {canAddOwn ? 'Add days off' : 'Add days off for a colleague'}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="chip chip-employee rounded px-1.5 py-px font-medium">Full-time</span> from Sodiwe
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="chip chip-freelancer rounded px-1.5 py-px font-medium">Freelancer or other</span> added in the app
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="chip chip-team rounded px-1.5 py-px font-medium">French/Austrian team</span> added in the app
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="chip chip-employee chip-me rounded px-1.5 py-px font-medium">You</span> solid = your days
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="chip chip-recurring rounded px-1.5 py-px font-medium">Grey</span> recurring day off, every week
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-rose-500/60 bg-rose-500/10" /> public holiday
        </span>
        {specialDays.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="special-day size-3 rounded-sm border border-orange-500/60" /> special day
          </span>
        )}
      </div>

      {/* The day panel sits beside the calendar on wide screens, and below it otherwise, so the months get the room. */}
      <div className="grid items-start gap-4 min-[1440px]:grid-cols-[minmax(0,1fr)_320px]">
        <div className={`grid items-start gap-4 ${count === 2 ? 'md:grid-cols-2' : ''}`}>
          {months.map((m) => (
            <MonthGrid
              key={m}
              month={m}
              byDay={byDay}
              specialsByDay={specialsByDay}
              personOf={personOf}
              me={me}
              today={today}
              selected={selected}
              busyFrom={busyFrom}
              onSelect={pickDay}
            />
          ))}
        </div>
        <DayPanel
          day={selected}
          today={today}
          list={[...dayList].sort((a, b) => (a.person_email === me ? -1 : b.person_email === me ? 1 : 0))}
          specials={specialsByDay.get(selected) ?? []}
          week={week}
          mine={mine}
          myNote={myNote}
          myRecurring={myRecurring}
          onEditRecurring={profile ? () => setRecurringOpen(true) : undefined}
          personOf={personOf}
          me={me}
          canChange={canChange}
          onEdit={(a) => setEditing(a)}
          onRemove={(a) => setRemoving(a)}
        />
      </div>

      {editing && profile && (
        <AbsenceDialog
          onClose={() => setEditing(null)}
          onSaved={(row) => {
            setEditing(null)
            goTo(row.start_date)
            void reload()
          }}
          existing={editing === 'new' ? null : editing}
          defaultDate={newFrom ?? (selected >= today ? selected : today)}
          me={{ email: profile.email, full_name: profile.full_name }}
          people={isAdmin ? selfReporters : null}
          onPractice={practising ? savePractice : undefined}
        />
      )}

      {recurringOpen && profile && (
        <RecurringDialog
          onClose={() => setRecurringOpen(false)}
          onChanged={() => void reloadRecurring()}
          me={{ email: profile.email, full_name: profile.full_name }}
          people={isAdmin ? people : null}
          rules={rules}
          missing={recurringMissing}
          practice={
            viewAs
              ? {
                  save: (rule) => setPracticeRules((list) => [...list.filter((r) => r.id !== rule.id), rule]),
                  remove: (id) => setPracticeRules((list) => list.filter((r) => r.id !== id)),
                }
              : undefined
          }
        />
      )}

      {sodiweHint && (
        <Dialog
          open
          onClose={() => setSodiweHint(false)}
          title="Request your holiday in Sodiwe"
          width="max-w-md"
          footer={
            <Button variant="primary" onClick={() => setSodiweHint(false)}>
              OK
            </Button>
          }
        >
          <p className="text-sm">
            As a full-time employee, your days off come from Sodiwe. Request your holiday there, as usual. Once it's
            approved, it shows up here by itself: the planner copies from Sodiwe every day at 11:00.
          </p>
          {canAddForOthers && (
            <p className="mt-3 text-sm text-muted">
              To add days off for a freelancer or the French and Austrian team, use “Add days off for a colleague”.
            </p>
          )}
          <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={hideSodiweHint === '1'}
              onChange={(e) => setHideSodiweHint(e.target.checked ? '1' : '0')}
              className="accent-[var(--primary)]"
            />
            Don't show this again
          </label>
        </Dialog>
      )}

      {removing && (
        <Dialog
          open
          onClose={() => setRemoving(null)}
          title="Remove these days off?"
          footer={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                Keep them
              </Button>
              <Button variant="danger" loading={working} onClick={remove}>
                Remove
              </Button>
            </>
          }
        >
          <p className="text-sm">
            {byEmail.get(removing.person_email)?.full_name ?? removing.person_email}:{' '}
            <span className="font-semibold">{absenceRange(removing)}</span>. Colleagues will no longer see these days.
          </p>
        </Dialog>
      )}
    </div>
  )
}
