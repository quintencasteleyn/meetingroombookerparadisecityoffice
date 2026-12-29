// node --test scripts/silae/
// Made-up absences in Silae's format (no real people).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeStats, codeStatsSummary, codeSummary, daysOff, matriculeKey, mergeDays, silaeDay, toRows } from './absences.mjs'

const absence = (start, end, code, extra = {}) => ({
  dateDebutAbsence: `${start}T00:00:00`,
  dateFinAbsence: `${end}T00:00:00`,
  codeAbsence: code,
  dureeEnHeuresSiJourUnique: 0,
  dureeEnJoursSiJourUnique: 0,
  commentaire: '',
  absenceRectificative: false,
  ...extra,
})
const holidays = { include: ['CP', 'RTT', 'CSS'] }

test('silaeDay reads plain dates as they are and zoned ones in French time', () => {
  assert.equal(silaeDay('2026-10-08T00:00:00'), '2026-10-08')
  assert.equal(silaeDay('2026-10-08'), '2026-10-08')
  assert.equal(silaeDay('2026-10-07T22:00:00Z'), '2026-10-08') // midnight in Paris (summer time)
  assert.equal(silaeDay('2026-12-31T23:30:00Z'), '2027-01-01')
  assert.equal(silaeDay('2026-10-08T00:00:00+02:00'), '2026-10-08')
  assert.equal(silaeDay(''), null)
  assert.equal(silaeDay(null), null)
})

test('V2 says which half: morning and afternoon are kept, a morning plus an afternoon is a full day', () => {
  const { entries } = daysOff(
    {
      approved: [
        absence('2026-03-02', '2026-03-02', 'CP', { dureeEnJoursSiJourUnique: 0.5, absencesDemiJournee: 1 }),
        absence('2026-03-03', '2026-03-03', 'RTT', { dureeEnJoursSiJourUnique: 0.5, absencesDemiJournee: 2 }),
        absence('2026-03-04', '2026-03-04', 'CP', { dureeEnJoursSiJourUnique: 0.5, absencesDemiJournee: 0 }),
        absence('2026-03-05', '2026-03-05', 'CP', { dureeEnJoursSiJourUnique: 0.5, absencesDemiJournee: 1 }),
        absence('2026-03-05', '2026-03-05', 'RTT', { dureeEnJoursSiJourUnique: 0.5, absencesDemiJournee: 2 }),
      ],
      all: null,
    },
    holidays,
  )
  assert.deepEqual(entries.map((e) => `${e.date} ${e.part}`), ['2026-03-02 am', '2026-03-03 pm', '2026-03-04 half', '2026-03-05 full'])
  const rows = toRows(mergeDays(entries.map((e) => ({ email: 'a@x.fr', ...e }))), '2026-01-01', '2026-12-31')
  assert.deepEqual(rows.map((r) => `${r.start_date} ${r.day_part}`), ['2026-03-02 am', '2026-03-03 pm', '2026-03-04 half', '2026-03-05 full'])
})

test('a period of holiday becomes its weekdays, and joins back into one period', () => {
  // Thu 8 – Sun 25 Oct 2026, like "Congés payés pris 081026-251026"
  const { entries } = daysOff({ approved: [absence('2026-10-08', '2026-10-25', 'CP')], all: null }, holidays)
  assert.equal(entries.length, 12) // 12 weekdays
  assert.ok(entries.every((e) => e.part === 'full' && e.status === 'approved'))
  assert.ok(!entries.some((e) => ['2026-10-10', '2026-10-11', '2026-10-24', '2026-10-25'].includes(e.date)))
  const periods = mergeDays(entries.map((e) => ({ email: 'a@x.fr', ...e })))
  assert.deepEqual(periods, [{ email: 'a@x.fr', start: '2026-10-08', end: '2026-10-23', part: 'full', status: 'approved' }])
})

test('half days: 0.5 day is half, two halves on the same day make a full day', () => {
  const { entries } = daysOff(
    {
      approved: [
        absence('2026-02-27', '2026-02-27', 'CP', { dureeEnJoursSiJourUnique: 0.5 }),
        // "RTT pris 071026 (0,5 jour)" and "Congés payés pris 071026 (0,5 jour)"
        absence('2026-10-07', '2026-10-07', 'RTT', { dureeEnJoursSiJourUnique: 0.5 }),
        absence('2026-10-07', '2026-10-07', 'CP', { dureeEnJoursSiJourUnique: 0.5 }),
        absence('2026-03-02', '2026-03-02', 'CP', { dureeEnHeuresSiJourUnique: 3.5 }), // hours only
        absence('2026-03-03', '2026-03-03', 'CP', { dureeEnHeuresSiJourUnique: 7 }),
      ],
      all: null,
    },
    holidays,
  )
  const byDate = Object.fromEntries(entries.map((e) => [e.date, e.part]))
  assert.deepEqual(byDate, { '2026-02-27': 'half', '2026-03-02': 'half', '2026-03-03': 'full', '2026-10-07': 'full' })
})

test('what is only in the "all" answer is a request; approved ones are not doubled', () => {
  const approved = [absence('2026-06-05', '2026-06-08', 'RTT')]
  const all = [absence('2026-06-05', '2026-06-08', 'RTT'), absence('2026-07-13', '2026-07-14', 'CP')]
  const { entries } = daysOff({ approved, all }, holidays)
  assert.deepEqual(
    entries.map((e) => `${e.date} ${e.status}`),
    ['2026-06-05 approved', '2026-06-08 approved', '2026-07-13 requested', '2026-07-14 requested'],
  )
})

test('a day approved in full needs no request on top; a half request next to a half approval stays', () => {
  const approved = [absence('2026-06-05', '2026-06-05', 'CP'), absence('2026-06-08', '2026-06-08', 'CP', { dureeEnJoursSiJourUnique: 0.5 })]
  const all = [
    ...approved,
    absence('2026-06-05', '2026-06-05', 'RTT', { dureeEnJoursSiJourUnique: 0.5 }),
    absence('2026-06-08', '2026-06-08', 'RTT', { dureeEnJoursSiJourUnique: 0.5 }),
  ]
  const { entries } = daysOff({ approved, all }, holidays)
  assert.deepEqual(
    entries.map((e) => `${e.date} ${e.part} ${e.status}`),
    ['2026-06-05 full approved', '2026-06-08 half approved', '2026-06-08 half requested'],
  )
})

test('only the chosen codes count; sick leave and unknown codes stay out, and are counted', () => {
  const { entries, codes, skipped } = daysOff(
    {
      approved: [absence('2026-01-05', '2026-01-09', 'MAL'), absence('2026-01-12', '2026-01-12', 'CP'), absence('2026-01-13', '2026-01-13', 'NEW')],
      all: null,
    },
    holidays,
  )
  assert.deepEqual(entries.map((e) => e.date), ['2026-01-12'])
  assert.equal(skipped, 2)
  assert.equal(codeSummary(codes), 'CP (1×), MAL (1×), NEW (1×)')
})

test('no codes chosen: nothing counts', () => {
  const { entries, skipped } = daysOff({ approved: [absence('2026-01-12', '2026-01-12', 'CP')], all: null })
  assert.equal(entries.length, 0)
  assert.equal(skipped, 1)
})

test('exclude wins over include; bad dates are ignored', () => {
  const { entries, skipped } = daysOff(
    {
      approved: [
        absence('2026-01-13', '2026-01-13', 'RTT'),
        { codeAbsence: 'CP', dateDebutAbsence: 'not a date' },
        absence('2026-01-20', '2026-01-19', 'CP'),
      ],
      all: null,
    },
    { include: ['CP', 'RTT'], exclude: ['RTT'] },
  )
  assert.equal(entries.length, 0)
  assert.equal(skipped, 1)
})

test('a negative duration takes the day back (a cancelled absence), also when it comes first', () => {
  const { entries } = daysOff(
    {
      approved: [
        absence('2026-05-29', '2026-05-29', 'CP', { dureeEnJoursSiJourUnique: -1, absenceRectificative: true }),
        absence('2026-05-27', '2026-05-29', 'CP'),
        absence('2026-06-01', '2026-06-01', 'CP'),
        absence('2026-06-01', '2026-06-01', 'CP', { dureeEnJoursSiJourUnique: -0.5 }),
      ],
      all: null,
    },
    holidays,
  )
  assert.deepEqual(entries.map((e) => `${e.date} ${e.part}`), ['2026-05-27 full', '2026-05-28 full', '2026-06-01 half'])
})

test('codeStats counts absences, weekdays and corrections per code, to match codes with a list by type', () => {
  const stats = codeStats([
    absence('2026-10-08', '2026-10-25', 'CP'), // 12 weekdays
    absence('2026-10-07', '2026-10-07', 'CP', { dureeEnJoursSiJourUnique: 0.5 }),
    absence('2026-10-07', '2026-10-07', 'RTT', { dureeEnJoursSiJourUnique: 0.5 }),
    absence('2025-05-29', '2025-05-29', 'CP', { dureeEnJoursSiJourUnique: -1 }),
    absence('2025-12-08', '2025-12-09', 'MAL'),
    { codeAbsence: 'X', dateDebutAbsence: 'no date' },
  ])
  assert.equal(codeStatsSummary(stats), 'CP (3×, 11.5 days; 1 correction), MAL (1×, 2 days), RTT (1×, 0.5 days)')
})

test('weekend-only absences give no days; Friday + Monday join over the weekend', () => {
  const { entries } = daysOff(
    {
      approved: [absence('2026-12-26', '2026-12-27', 'CP'), absence('2026-12-18', '2026-12-18', 'CP'), absence('2026-12-21', '2026-12-22', 'CP')],
      all: null,
    },
    holidays,
  )
  const periods = mergeDays(entries.map((e) => ({ email: 'a@x.fr', ...e })))
  assert.deepEqual(periods.map((p) => `${p.start}..${p.end}`), ['2026-12-18..2026-12-22'])
})

test('a gap of a weekday keeps two periods; half days stay single days', () => {
  const entries = [
    { email: 'a@x.fr', date: '2026-05-11', part: 'full', status: 'approved' },
    { email: 'a@x.fr', date: '2026-05-13', part: 'full', status: 'approved' },
    { email: 'a@x.fr', date: '2026-05-14', part: 'half', status: 'approved' },
    { email: 'a@x.fr', date: '2026-05-15', part: 'half', status: 'approved' },
    { email: 'b@x.fr', date: '2026-05-12', part: 'full', status: 'requested' },
  ]
  assert.deepEqual(
    mergeDays(entries).map((p) => `${p.email} ${p.start}..${p.end} ${p.part}`),
    ['a@x.fr 2026-05-11..2026-05-11 full', 'a@x.fr 2026-05-13..2026-05-13 full', 'a@x.fr 2026-05-14..2026-05-14 half', 'a@x.fr 2026-05-15..2026-05-15 half', 'b@x.fr 2026-05-12..2026-05-12 full'],
  )
})

test('toRows keeps the sync window and gives every period a stable id', () => {
  const periods = [
    { email: 'a@x.fr', start: '2026-01-05', end: '2026-01-09', part: 'full', status: 'approved' },
    { email: 'a@x.fr', start: '2026-03-02', end: '2026-03-02', part: 'half', status: 'requested' },
    { email: 'a@x.fr', start: '2027-06-01', end: '2027-06-02', part: 'full', status: 'approved' },
  ]
  const rows = toRows(periods, '2026-01-07', '2027-01-31')
  assert.deepEqual(rows, [
    { person_email: 'a@x.fr', start_date: '2026-01-05', end_date: '2026-01-09', day_part: 'full', status: 'approved', source: 'silae', external_id: 'a@x.fr|2026-01-05|full|approved' },
    { person_email: 'a@x.fr', start_date: '2026-03-02', end_date: '2026-03-02', day_part: 'half', status: 'requested', source: 'silae', external_id: 'a@x.fr|2026-03-02|half|requested' },
  ])
})

test('matriculeKey ignores leading zeros and spaces', () => {
  assert.equal(matriculeKey(' 00001 '), matriculeKey('1'))
  assert.notEqual(matriculeKey('00001'), matriculeKey('00002'))
  assert.equal(matriculeKey('AB12'), 'ab12')
})

test('daysOff refuses answers that are not lists', () => {
  assert.throws(() => daysOff({ approved: null, all: null }, holidays))
  assert.throws(() => daysOff({ approved: [], all: {} }, holidays))
})
