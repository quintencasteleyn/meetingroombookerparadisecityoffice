// Turns Silae's absences (SalarieAbsences) into days off for the planner.
//
// One absence in Silae's answer:
//   { "dateDebutAbsence": "2026-10-08T00:00:00", "dateFinAbsence": "2026-10-23T00:00:00",
//     "codeAbsence": "…", "dureeEnJoursSiJourUnique": 0.5, "dureeEnHeuresSiJourUnique": 3.5,
//     "commentaire": "…", "absenceRectificative": false, … }
// The durations are only given for a single day: 0.5 day = half a day off.
// SalarieAbsencesV2 also says which half: "absencesDemiJournee" 1 = morning,
// 2 = afternoon (0 or missing: not said).
// Silae has no status field: the sync asks twice, once for the approved
// absences ("validées") and once for all of them, and what's only in the
// second answer is still waiting for approval.
// Absence codes differ from one payroll office to another, so which ones
// count as days off is a setting (sick leave must stay out of the planner).
// A negative duration takes the day back (a cancelled absence).

/** Up to this many hours on one day counts as half a day off (when Silae gives hours, not days). */
export const HALF_DAY_HOURS = 4.5

const DAY_MS = 86_400_000
const parisDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' })

/**
 * 'YYYY-MM-DD' of a Silae date. Dates without a time zone are taken as they
 * are; with one ("Z", "+01:00"), as the day in France.
 */
export function silaeDay(value) {
  const text = String(value ?? '').trim()
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const date = new Date(text)
    if (!Number.isNaN(date.getTime())) return parisDay.format(date)
  }
  return `${m[1]}-${m[2]}-${m[3]}`
}

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Monday to Friday. */
export function isWeekday(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return day !== 0 && day !== 6
}

/** Matricules can be zero-padded on one side ('00001' vs '1'). */
export function matriculeKey(value) {
  const s = String(value ?? '').trim()
  return /^\d+$/.test(s) ? String(Number(s)) : s.toLowerCase()
}

const codeOf = (absence) => String(absence?.codeAbsence ?? '').trim()

/** The same absence in both answers has the same dates, code and durations. */
function identity(absence) {
  return [
    silaeDay(absence?.dateDebutAbsence),
    silaeDay(absence?.dateFinAbsence) ?? '',
    codeOf(absence),
    absence?.dureeEnJoursSiJourUnique ?? '',
    absence?.dureeEnHeuresSiJourUnique ?? '',
  ].join('|')
}

/** How much of a single day the absence takes: 1 or 0.5, negative when it takes a day back. */
function partOfDay(absence) {
  const days = Number(absence?.dureeEnJoursSiJourUnique)
  if (Number.isFinite(days) && days !== 0) return Math.sign(days) * (Math.abs(days) < 1 ? 0.5 : 1)
  const hours = Number(absence?.dureeEnHeuresSiJourUnique)
  if (Number.isFinite(hours) && hours !== 0) return Math.sign(hours) * (Math.abs(hours) <= HALF_DAY_HOURS ? 0.5 : 1)
  return 1 // no duration given: the whole day
}

/** Weekdays an absence covers (a single day: 1 or 0.5, negative when it takes a day back). */
function weekdaysOf(absence) {
  const start = silaeDay(absence?.dateDebutAbsence)
  if (!start) return 0
  const end = silaeDay(absence?.dateFinAbsence) ?? start
  if (end < start) return 0
  if (start === end) return isWeekday(start) ? partOfDay(absence) : 0
  let n = 0
  for (let d = start; d <= end; d = addDays(d, 1)) if (isWeekday(d)) n++
  return n
}

/**
 * Per absence code: how many absences, how many weekdays, and how many
 * corrections (negative or "rectificative"). Enough to match the codes to
 * a payroll office's list of absences by type, without dates or names.
 */
export function codeStats(absences) {
  const stats = new Map()
  for (const a of absences) {
    if (!silaeDay(a?.dateDebutAbsence)) continue
    const code = codeOf(a)
    const s = stats.get(code) ?? { count: 0, days: 0, corrections: 0 }
    const days = weekdaysOf(a)
    s.count++
    s.days += days
    if (days < 0 || a?.absenceRectificative === true) s.corrections++
    stats.set(code, s)
  }
  return stats
}

/** "CP (39×, 120 days), MAL (2×, 5 days)". Codes and totals only, so it can be logged. */
export function codeStatsSummary(stats) {
  const days = (n) => `${Number.isInteger(n) ? n : n.toFixed(1)} ${Math.abs(n) === 1 ? 'day' : 'days'}`
  return (
    [...stats]
      .sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }))
      .map(([c, s]) => `${c || '(no code)'} (${s.count}×, ${days(s.days)}${s.corrections ? `; ${s.corrections} ${s.corrections === 1 ? 'correction' : 'corrections'}` : ''})`)
      .join(', ') || 'none'
  )
}

/** 'am' / 'pm' when Silae says which half of the day, else 'half'. */
function whichHalf(absence) {
  const v = Number(absence?.absencesDemiJournee)
  return v === 1 ? 'am' : v === 2 ? 'pm' : 'half'
}

/**
 * One employee's days off: [{ date, part: 'full' | 'am' | 'pm' | 'half', status: 'approved' | 'requested' }],
 * one per day (and per status). Weekends are left out.
 *
 *   approved   Silae's answer with FILTER.APPROVED
 *   all        Silae's answer with FILTER.ALL, or null to skip requests not approved yet
 *   include    absence codes that count as days off; an empty list counts none
 *   exclude    absence codes that never count
 *
 * Also returns how often each code occurred (to choose the codes) and how
 * many absences were left out because of their code.
 */
export function daysOff({ approved, all = null }, { include = [], exclude = [] } = {}) {
  if (!Array.isArray(approved) || (all !== null && !Array.isArray(all))) {
    throw new Error('Expected lists of absences from Silae.')
  }
  // Which absences are approved: every one in the "approved" answer; from the
  // "all" answer, the ones that aren't in the approved answer are requests.
  const approvedLeft = new Map()
  for (const a of approved) approvedLeft.set(identity(a), (approvedLeft.get(identity(a)) ?? 0) + 1)
  const items = approved.map((absence) => ({ absence, status: 'approved' }))
  for (const absence of all ?? []) {
    const key = identity(absence)
    const left = approvedLeft.get(key) ?? 0
    if (left > 0) approvedLeft.set(key, left - 1)
    else items.push({ absence, status: 'requested' })
  }

  const codes = new Map()
  const totals = new Map() // date|status → part of the day
  const halves = new Map() // date|status → which halves ('am', 'pm', 'half') were seen
  let skipped = 0
  for (const { absence, status } of items) {
    const start = silaeDay(absence?.dateDebutAbsence)
    if (!start) continue
    const end = silaeDay(absence?.dateFinAbsence) ?? start
    if (end < start) continue
    const code = codeOf(absence)
    codes.set(code, (codes.get(code) ?? 0) + 1)
    if (!include.includes(code) || exclude.includes(code)) {
      skipped++
      continue
    }
    const part = start === end ? partOfDay(absence) : 1
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (!isWeekday(d)) continue
      const key = `${d}|${status}`
      totals.set(key, (totals.get(key) ?? 0) + part)
      if (part === 0.5) halves.set(key, new Set([...(halves.get(key) ?? []), whichHalf(absence)]))
    }
  }

  const entries = []
  for (const [key, total] of totals) {
    if (total <= 0) continue // taken back, or nothing left
    const [date, status] = key.split('|')
    // A day that's approved in full needs no request on top.
    if (status === 'requested' && (totals.get(`${date}|approved`) ?? 0) >= 1) continue
    const seen = [...(halves.get(key) ?? [])]
    entries.push({ date, part: total >= 1 ? 'full' : seen.length === 1 ? seen[0] : 'half', status })
  }
  entries.sort((a, b) => a.date.localeCompare(b.date) || a.status.localeCompare(b.status))
  return { entries, codes, skipped }
}

/**
 * Joins single days into periods: Fri + Mon becomes Fri–Mon. Half days stay
 * single days. entries: [{ email, date, part, status }] → [{ email, start, end, part, status }].
 */
export function mergeDays(entries) {
  const groups = new Map()
  for (const e of entries) {
    const key = `${e.email}|${e.part}|${e.status}`
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const merged = []
  for (const group of groups.values()) {
    group.sort((a, b) => a.date.localeCompare(b.date))
    let current = null
    for (const e of group) {
      let touching = false
      if (current && e.part === 'full') {
        touching = true
        for (let d = addDays(current.end, 1); d < e.date; d = addDays(d, 1)) {
          if (isWeekday(d)) {
            touching = false
            break
          }
        }
      }
      if (touching) current.end = e.date
      else {
        current = { email: e.email, start: e.date, end: e.date, part: e.part, status: e.status }
        merged.push(current)
      }
    }
  }
  return merged.sort((a, b) => a.email.localeCompare(b.email) || a.start.localeCompare(b.start))
}

/** Rows for the absences table, inside [from, to]. */
export function toRows(periods, from, to) {
  const rows = periods
    .filter((p) => p.end >= from && p.start <= to)
    .map((p) => ({
      person_email: p.email,
      start_date: p.start,
      end_date: p.end,
      day_part: p.start === p.end ? p.part : 'full',
      status: p.status,
      source: 'silae',
      external_id: `${p.email}|${p.start}|${p.part}|${p.status}`,
    }))
  return [...new Map(rows.map((r) => [r.external_id, r])).values()]
}

/** "CP (12×), RTT (4×)": which absence codes Silae used. Codes aren't personal, so this can be logged. */
export function codeSummary(codes) {
  return (
    [...codes]
      .sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }))
      .map(([c, n]) => `${c || '(no code)'} (${n}×)`)
      .join(', ') || 'none'
  )
}
