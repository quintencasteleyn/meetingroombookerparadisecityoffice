import { memo, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  addDays,
  partLabel,
  publicHolidayName,
  rangeLabel,
  weekdayOf,
  type Absence,
  type Person,
  type SpecialDay,
} from '../../lib/holidays'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const MAX_CHIPS = 4

interface MonthGridProps {
  /** First day of the month, 'YYYY-MM-01'. */
  month: string
  byDay: Map<string, Absence[]>
  /** Special days (festival, ski trip…) per day, weekends included. */
  specialsByDay: Map<string, SpecialDay[]>
  personOf: (email: string) => Person | undefined
  me: string
  today: string
  selected: string
  /** Every day with someone off shows "n off"; from this many people, in amber. */
  busyFrom: number
  onSelect: (day: string) => void
}

export function chipClass(absence: Absence, person: Person | undefined, me: string): string {
  if (absence.source === 'recurring') return ['chip chip-recurring', absence.person_email === me ? 'chip-me' : ''].join(' ')
  const type = person?.work_type ?? (absence.source === 'sodeco' ? 'employee' : null)
  return [
    'chip',
    type === 'employee'
      ? 'chip-employee'
      : type === 'freelancer'
        ? 'chip-freelancer'
        : type === 'france_austria'
          ? 'chip-team'
          : 'chip-unknown',
    absence.person_email === me ? 'chip-me' : '',
    absence.status === 'requested' ? 'chip-requested' : '',
  ].join(' ')
}

export function nameOf(email: string, person: Person | undefined): string {
  return person?.full_name ?? email.split('@')[0]
}

/** Special days and everyone off on a day, shown while the mouse is over it (only on screens with a mouse). */
function DayCard({
  day,
  anchor,
  list,
  specials,
  personOf,
  me,
}: {
  day: string
  anchor: DOMRect
  list: Absence[]
  specials: SpecialDay[]
  personOf: (email: string) => Person | undefined
  me: string
}) {
  const [, m, d] = day.split('-').map(Number)
  const people = new Set(list.map((a) => a.person_email)).size
  const width = 256
  const left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - width / 2), window.innerWidth - width - 8)
  const fitsBelow = anchor.bottom + 52 + list.length * 28 + specials.length * 48 < window.innerHeight
  const style = fitsBelow
    ? { left, width, top: anchor.bottom + 6 }
    : { left, width, top: anchor.top - 6, transform: 'translateY(-100%)' }
  return createPortal(
    <div
      role="tooltip"
      style={style}
      className="fade-in pointer-events-none fixed z-50 rounded-xl border border-line bg-surface p-3 text-sm text-fg shadow-xl"
    >
      <p className="mb-2 text-xs font-semibold text-muted">
        {WEEKDAYS[weekdayOf(day) - 1]} {d} {MONTHS[m - 1]}
        {people > 0 && ` · ${people} off`}
      </p>
      {specials.map((s) => (
        <div key={s.id} className="special-day mb-2 rounded-lg px-2.5 py-1.5">
          <p className="special-text font-semibold">{s.name}</p>
          {(s.start_date !== s.end_date || s.note) && (
            <p className="text-xs text-muted">
              {s.start_date !== s.end_date && rangeLabel(s.start_date, s.end_date)}
              {s.start_date !== s.end_date && s.note && ' · '}
              {s.note}
            </p>
          )}
        </div>
      ))}
      <ul className="space-y-1.5">
        {list.map((a) => {
          const person = personOf(a.person_email)
          return (
            <li key={a.id} className="flex items-center gap-2">
              <span className={`${chipClass(a, person, me)} size-2.5 shrink-0 rounded-full`} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium">
                {nameOf(a.person_email, person)}
                {a.person_email === me && <span className="font-normal text-muted"> (you)</span>}
              </span>
              {(a.source === 'recurring' || a.day_part !== 'full') && (
                <span className="shrink-0 text-xs text-muted">
                  {a.source === 'recurring' ? 'every week' : ''}
                  {a.source === 'recurring' && a.day_part !== 'full' ? ', ' : ''}
                  {a.day_part !== 'full' ? partLabel(a.day_part) : ''}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>,
    document.body,
  )
}

/** Only real mice hover: on a touch screen a tap would leave the card stuck. */
const canHover = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches

function MonthGrid({ month, byDay, specialsByDay, personOf, me, today, selected, busyFrom, onSelect }: MonthGridProps) {
  const [hover, setHover] = useState<{ day: string; anchor: DOMRect } | null>(null)
  useEffect(() => {
    if (!hover) return
    const hide = () => setHover(null)
    window.addEventListener('scroll', hide, true)
    return () => window.removeEventListener('scroll', hide, true)
  }, [hover])

  const [year, monthNumber] = month.split('-').map(Number)
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const lead = weekdayOf(month) - 1
  const trail = (7 - ((lead + daysInMonth) % 7)) % 7

  let workingDays = 0
  let daysOff = 0
  const sorted = new Map<string, Absence[]>()
  const cells = Array.from({ length: daysInMonth }, (_, i) => {
    const day = addDays(month, i)
    const weekend = weekdayOf(day) > 5
    const holiday = publicHolidayName(day)
    // Mine first, then by name.
    const list = [...(byDay.get(day) ?? [])].sort((a, b) =>
      a.person_email === me
        ? -1
        : b.person_email === me
          ? 1
          : nameOf(a.person_email, personOf(a.person_email)).localeCompare(nameOf(b.person_email, personOf(b.person_email))),
    )
    sorted.set(day, list)
    const specials = specialsByDay.get(day) ?? []
    if (!weekend && !holiday) {
      workingDays++
      // Planned days off only: recurring days off (grey) would fill this up every month.
      daysOff += list.reduce((sum, a) => sum + (a.source === 'recurring' ? 0 : a.day_part === 'full' ? 1 : 0.5), 0)
    }
    const people = new Set(list.map((a) => a.person_email)).size
    const label = [
      ...specials.map((s) => s.name),
      holiday ?? (people ? `${people} off` : weekend ? 'weekend' : 'everyone in'),
    ].join(', ')

    return (
      <button
        key={day}
        type="button"
        onClick={() => {
          setHover(null)
          onSelect(day)
        }}
        onMouseEnter={(e) => {
          if ((list.length || specials.length) && canHover()) setHover({ day, anchor: e.currentTarget.getBoundingClientRect() })
        }}
        onMouseLeave={() => setHover(null)}
        aria-label={`${day}: ${label}`}
        aria-pressed={day === selected}
        className={`relative flex min-h-[100px] min-w-0 flex-col items-stretch gap-[3px] border-b border-r border-line-soft px-[3px] py-1 text-left transition hover:bg-surface-2 @lg:min-h-[132px] @lg:p-1.5 ${
          holiday ? 'bg-rose-500/8' : specials.length ? 'special-day' : weekend ? 'bg-surface-2/70' : 'bg-surface'
        } ${day === selected ? 'z-[1] shadow-[inset_0_0_0_2px_var(--primary)]' : ''} [&:nth-child(7n)]:border-r-0`}
      >
        <span
          className={`mb-0.5 inline-grid h-[22px] min-w-[22px] place-items-center self-start rounded-full px-1 text-[12.5px] tabular-nums @lg:h-6 @lg:min-w-6 @lg:text-[13.5px] ${
            day === today ? 'bg-primary font-semibold text-on-primary' : weekend ? 'text-muted' : 'font-semibold'
          }`}
        >
          {i + 1}
        </span>
        {people > 0 && (
          <span
            className={`absolute right-1 top-1.5 rounded px-1 text-[10px] font-bold @lg:right-1.5 @lg:text-[11px] ${
              people >= busyFrom ? 'bg-amber-500/15 text-amber-600' : 'bg-surface-2 text-muted'
            }`}
          >
            {people} off
          </span>
        )}
        {holiday && <span className="text-[10px] font-semibold leading-tight text-rose-600 @lg:text-[11px]">{holiday}</span>}
        {specials.map((s) => (
          <span key={s.id} className="special-text line-clamp-2 break-words text-[10px] font-semibold leading-tight @lg:text-[11px]">
            {s.name}
          </span>
        ))}
        {list.slice(0, MAX_CHIPS).map((a) => {
          const person = personOf(a.person_email)
          const [first, ...rest] = nameOf(a.person_email, person).split(' ')
          return (
            <span
              key={a.id}
              className={`${chipClass(a, person, me)} block truncate rounded-[4px] px-1 py-px text-[11px] font-medium leading-tight @lg:rounded-[5px] @lg:px-1.5 @lg:py-0.5 @lg:text-[12.5px]`}
            >
              {first}
              {rest.length > 0 && <span className="hidden @lg:inline"> {rest[rest.length - 1][0]}.</span>}
              {a.day_part !== 'full' && (
                <span className="ml-0.5 hidden text-[10px] font-semibold opacity-80 @lg:inline">
                  {a.day_part === 'am' ? 'AM' : a.day_part === 'pm' ? 'PM' : '½'}
                </span>
              )}
            </span>
          )
        })}
        {list.length > MAX_CHIPS && (
          <span className="pl-1 text-[11px] font-semibold text-muted @lg:text-[12px]">+{list.length - MAX_CHIPS} more</span>
        )}
      </button>
    )
  })

  return (
    <section className="@container min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
      <header className="flex items-baseline justify-between gap-2 border-b border-line px-3.5 py-3">
        <h2 className="text-[15px] font-semibold">
          {MONTHS[monthNumber - 1]} {year}
        </h2>
        <span className="text-xs text-muted tabular-nums">
          {daysOff} {daysOff === 1 ? 'day' : 'days'} off · {workingDays} working days
        </span>
      </header>
      <div className="grid grid-cols-[repeat(5,minmax(0,1fr))_repeat(2,minmax(0,0.6fr))]">
        {WEEKDAYS.map((d) => (
          <div
            key={d}
            className="border-b border-line px-1 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted @lg:px-2 @lg:text-[11px]"
          >
            {d}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`lead-${i}`} aria-hidden="true" className="border-b border-r border-line-soft bg-surface-2/50" />
        ))}
        {cells}
        {hover && (
          <DayCard
            day={hover.day}
            anchor={hover.anchor}
            list={sorted.get(hover.day) ?? []}
            specials={specialsByDay.get(hover.day) ?? []}
            personOf={personOf}
            me={me}
          />
        )}
        {Array.from({ length: trail }, (_, i) => (
          <div key={`trail-${i}`} aria-hidden="true" className="border-b border-r border-line-soft bg-surface-2/50 [&:nth-child(7n)]:border-r-0" />
        ))}
      </div>
    </section>
  )
}

export default memo(MonthGrid)
