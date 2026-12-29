// Copies the French team's days off from Silae (RFN's payroll software)
// into the holiday planner. Runs every morning in GitHub Actions
// ("Sync Silae absences (France)").
//
//   node --experimental-strip-types scripts/silae-sync.mjs
//       sync
//   … scripts/silae-sync.mjs --test       only test the connection to Silae (needs no Supabase)
//   … scripts/silae-sync.mjs --dry-run    show what would change, write nothing
//
// For everyone on the employee list with a Silae number, it asks Silae for
// their absences (approved, and not yet approved), keeps the absence codes
// that count as days off, and stores whole periods. Weekends are left out.
//
// The repository is public, so its GitHub logs are too: this script only ever
// prints counts and absence codes, never names, email addresses, Silae
// numbers or dates. The details go to Admin → Holidays → Silae connection.
//
// Silae's terms don't allow connecting AI tools to its API: this script
// is plain code that only runs in GitHub Actions.
//
// Settings (GitHub → Settings → Secrets and variables → Actions):
//   SUPABASE_URL               variable: the Supabase Project URL
//   SUPABASE_SERVICE_ROLE_KEY  secret: Supabase "service_role" / secret key
//   SILAE_CLIENT_ID            secret: the API account's ClientID (Silae API portal)
//   SILAE_CLIENT_SECRET        secret: the API account's ClientSecret (expires after a year)
//   SILAE_SUBSCRIPTION_KEY     secret: the key of the API access configuration RFN made for us
//   SILAE_DOSSIER              variable (optional): the payroll file number; defaults to DEFAULT_DOSSIER
//   SILAE_ABSENCE_CODES        variable (optional): only these absence codes count (comma-separated);
//                              when empty, HOLIDAY_CODES below
//   SILAE_EXCLUDE_CODES        variable (optional): these absence codes never count
//   SILAE_REQUESTS             variable (optional): "off" leaves out absences that aren't approved yet
//   SILAE_API_URL, SILAE_TOKEN_URL  variables (optional): Silae's test environment instead of the real one

import { createClient as createSupabase } from '@supabase/supabase-js'
import { FILTER, createClient } from './silae/client.mjs'
import { addDays, codeStats, codeStatsSummary, codeSummary, daysOff, matriculeKey, mergeDays, toRows } from './silae/absences.mjs'

const DAYS_BACK = 31
const DAYS_AHEAD = 400
// Silae files absences under payroll periods (months), and an absence can be
// put on a payslip a few months after it happened.
const MONTHS_BACK = 3
const MONTHS_AHEAD = 12
// The test also reads the history since RFN took over the payroll (December
// 2024), to match Silae's absence codes with RFN's lists of absences by type.
const HISTORY_FROM = '2024-12'
// The payroll file ("dossier") RFN gave us on 29 December 2026.
const DEFAULT_DOSSIER = 'PARADISECI'
// Only the absence codes listed here are copied into the planner. Codes
// differ from one payroll office to another; the test lists the ones Silae
// uses. Sick leave must never be on this list. An empty list copies nothing.
const HOLIDAY_CODES = []

const args = process.argv.slice(2)
const testOnly = args.includes('--test')
const dryRun = args.includes('--dry-run')
const env = process.env
const list = (value) => (value ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const monthOf = (iso) => iso.slice(0, 7)
/** Supabase's errors are plain objects, not Error instances. */
const messageOf = (err) => (err && typeof err === 'object' && 'message' in err ? String(err.message) : String(err))

function todayInBrussels() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date())
}

function silaeClient() {
  const missing = ['SILAE_CLIENT_ID', 'SILAE_CLIENT_SECRET', 'SILAE_SUBSCRIPTION_KEY'].filter((name) => !env[name])
  if (missing.length) throw new Error(`${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not set yet. See README → "Connect Silae".`)
  return createClient({
    clientId: env.SILAE_CLIENT_ID,
    clientSecret: env.SILAE_CLIENT_SECRET,
    subscriptionKey: env.SILAE_SUBSCRIPTION_KEY,
    dossier: env.SILAE_DOSSIER || DEFAULT_DOSSIER,
    ...(env.SILAE_API_URL ? { apiUrl: env.SILAE_API_URL } : {}),
    ...(env.SILAE_TOKEN_URL ? { tokenUrl: env.SILAE_TOKEN_URL } : {}),
    ...(env.SILAE_RETRY_DELAY_MS ? { retryDelayMs: Number(env.SILAE_RETRY_DELAY_MS) } : {}),
  })
}

function settings() {
  const include = list(env.SILAE_ABSENCE_CODES).length ? list(env.SILAE_ABSENCE_CODES) : HOLIDAY_CODES
  return { include, exclude: list(env.SILAE_EXCLUDE_CODES), requests: env.SILAE_REQUESTS?.trim().toLowerCase() !== 'off' }
}

/**
 * Asks Silae for one employee's absences: approved ones and, unless switched
 * off, all of them (to find the requests). If Silae refuses payroll periods
 * in the future, asks again up to this month and remembers that.
 */
function makeFetcher(client, today, { requests }, fromMonth = monthOf(addDays(today, -MONTHS_BACK * 31))) {
  let toMonth = monthOf(addDays(today, MONTHS_AHEAD * 31))
  let notes = []
  return {
    notes,
    async fetch(matricule) {
      const ask = (filter) => client.absences(matricule, fromMonth, toMonth, filter)
      let approved
      try {
        approved = await ask(FILTER.APPROVED)
      } catch (err) {
        if (err?.status !== 400 || toMonth === monthOf(today)) throw err
        toMonth = monthOf(today)
        notes.push(`Silae refused payroll periods in the future, so only absences up to ${toMonth} are read.`)
        approved = await ask(FILTER.APPROVED)
      }
      const all = requests ? await ask(FILTER.ALL) : null
      return { approved, all }
    },
  }
}

/** --test: can we log in, read the employee list and everyone's absences? Writes nothing. */
async function testConnection() {
  const client = silaeClient()
  const today = todayInBrussels()
  const options = settings()

  await client.accessToken()
  console.log('OK: Silae accepted the ClientID and ClientSecret.')

  const employees = await client.employees(today)
  console.log(`OK: Silae's employee list for the payroll file has ${plural(employees.length, 'active employee', 'active employees')}.`)
  const withEmail = employees.filter((e) => e?.mel).length
  console.log(`    ${withEmail} of ${employees.length} have a work email address in Silae.`)

  const fetcher = makeFetcher(client, today, options, HISTORY_FROM)
  const approved = []
  const waiting = []
  for (const [i, employee] of employees.entries()) {
    const answer = await fetcher.fetch(employee.matriculeSalarie)
    approved.push(...answer.approved)
    // What's only in the "all" answer is not approved yet.
    const requestedOnly = answer.all ? daysOff(answer, { include: [...codeStats(answer.all).keys()] }).entries.filter((e) => e.status === 'requested') : []
    waiting.push(...requestedOnly)
    console.log(`OK: employee ${i + 1}: ${plural(answer.approved.length, 'approved absence', 'approved absences')}${answer.all ? `, ${answer.all.length} in total` : ''}.`)
  }
  for (const note of fetcher.notes) console.log(`Note: ${note}`)
  // Totals per code since RFN took over, to match with RFN's lists of absences by type
  // (congés payés, RTT, congé sans solde, maladie…). No names or dates.
  console.log(`Absence codes since ${HISTORY_FROM}, approved: ${codeStatsSummary(codeStats(approved))}`)
  console.log(`Days not approved yet (all codes): ${waiting.length}.`)
  console.log(
    options.include.length
      ? `Copied into the planner: only ${options.include.join(', ')}.`
      : 'Copied into the planner: nothing yet. Choose which absence codes are holidays (see README → "Connect Silae").',
  )
}

async function main() {
  if (testOnly) {
    try {
      await testConnection()
    } catch (err) {
      console.log(`FAILED: ${messageOf(err)}`)
      process.exitCode = 1
    }
    return
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.')
  }
  const db = createSupabase(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const today = todayInBrussels()
  const from = addDays(today, -DAYS_BACK)
  const to = addDays(today, DAYS_AHEAD)
  const options = settings()

  // `log` goes to the public GitHub log (counts only); `details` to Admin → Holidays.
  const report = async (ok, log, details = log) => {
    console.log(`${ok ? 'OK' : 'FAILED'}: ${log}`)
    if (dryRun) return
    const { error } = await db
      .from('app_settings')
      .update({ silae_last_sync_at: new Date().toISOString(), silae_last_sync_ok: ok, silae_last_sync_message: details })
      .eq('id', true)
    if (error) console.log(`Could not save the sync status in the planner: ${error.message}`)
  }

  try {
    // 1. Who is who: Silae number → email, from the employee list.
    const { data: staff, error: staffError } = await db
      .from('staff')
      .select('email, silae_matricule')
      .eq('active', true)
      .not('silae_matricule', 'is', null)
    if (staffError) {
      if (staffError.code === '42703') {
        throw new Error('The planner has no Silae numbers yet: run the database update 20261229000000_silae_france.sql (docs/FINISH-SETUP.md).')
      }
      throw staffError
    }
    if (!staff.length) throw new Error('Nobody on the employee list has a Silae number yet (Admin → Holidays).')

    const client = silaeClient()
    const fetcher = makeFetcher(client, today, options)

    // 2. Silae's employee list, to point out who's missing from ours (an extra: the sync works without it).
    const onOurList = new Set(staff.map((s) => matriculeKey(s.silae_matricule)))
    let notOnList = []
    try {
      const employees = await client.employees(today)
      notOnList = employees.map((e) => String(e?.matriculeSalarie ?? '').trim()).filter((m) => m && !onOurList.has(matriculeKey(m)))
    } catch (err) {
      console.log(`Note: Silae's employee list could not be read (${messageOf(err)}).`)
    }

    // 3. Everyone's absences. One failure doesn't stop the others, but their days off stay as they were.
    const entries = []
    const codes = new Map()
    const done = new Set() // emails read without errors
    const failed = []
    let skippedCodes = 0
    for (const s of staff) {
      try {
        const answer = await fetcher.fetch(s.silae_matricule)
        const parsed = daysOff(answer, options)
        skippedCodes += parsed.skipped
        for (const [code, n] of parsed.codes) codes.set(code, (codes.get(code) ?? 0) + n)
        for (const e of parsed.entries) entries.push({ email: s.email, ...e })
        done.add(s.email)
      } catch (err) {
        failed.push({ number: s.silae_matricule, message: messageOf(err) })
      }
    }
    for (const note of fetcher.notes) console.log(`Note: ${note}`)
    if (!done.size) throw new Error(`Silae refused every request. ${failed[0].message.split(failed[0].number).join('…')}`)
    console.log(`Absence codes found: ${codeSummary(codes)}`)

    if (!options.include.length) {
      const waiting =
        `Nothing is copied yet: which of Silae's absence codes are holidays isn't set, and sick leave must stay out of the planner. ` +
        `Codes found: ${codeSummary(codes)}. Tell Claude which ones are holidays, or set the variable SILAE_ABSENCE_CODES.`
      console.log(`::warning::${waiting}`)
      await report(false, waiting)
      return
    }
    console.log(`Only these absence codes are copied: ${options.include.join(', ')}.`)

    // 4. Planner rows (whole periods, inside the sync window).
    const rows = toRows(mergeDays(entries), from, to)

    // 5. Silae's rows from today's window that Silae no longer has are removed
    //    (only for the people whose absences were read).
    const { data: existing, error: existingError } = await db
      .from('absences')
      .select('id, person_email, external_id')
      .eq('source', 'silae')
      .gte('start_date', from)
    if (existingError) throw existingError
    const keep = new Set(rows.map((r) => r.external_id))
    const stale = existing.filter((r) => done.has(r.person_email) && !keep.has(r.external_id))

    const people = new Set(rows.map((r) => r.person_email)).size
    const requested = rows.filter((r) => r.status === 'requested').length
    let summary = `${plural(rows.length, 'period', 'periods')} of days off for ${plural(people, 'employee', 'employees')}`
    if (requested) summary += ` (${requested} not approved yet)`
    if (stale.length) summary += `, ${stale.length} removed`
    if (skippedCodes) summary += `, ${skippedCodes} ${skippedCodes === 1 ? 'absence' : 'absences'} skipped because of their code`
    summary += '.'
    let log = summary
    let details = summary
    if (notOnList.length) {
      log += ` ${plural(notOnList.length, 'Silae employee is', 'Silae employees are')} not on the employee list (see Admin → Holidays).`
      details += ` Silae numbers not on the employee list: ${notOnList.slice(0, 10).join(', ')}${notOnList.length > 10 ? '…' : ''}.`
    }
    if (failed.length) {
      // Silae's message may name the employee's number: not in the public log.
      const publicMessage = failed[0].message.split(failed[0].number).join('…')
      log += ` ${plural(failed.length, 'employee', 'employees')} could not be read: ${publicMessage}`
      details += ` Could not read Silae numbers ${failed.map((f) => f.number).join(', ')}: ${failed[0].message}`
    }

    if (dryRun) {
      console.log(`Dry run, nothing written. Would add or update ${rows.length} and remove ${stale.length}.`)
      await report(!failed.length, log, details)
      if (failed.length) process.exitCode = 1
      return
    }

    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from('absences').upsert(rows.slice(i, i + 500), { onConflict: 'source,external_id' })
      if (error) throw error
    }
    for (let i = 0; i < stale.length; i += 200) {
      const { error } = await db.from('absences').delete().in('id', stale.slice(i, i + 200).map((r) => r.id))
      if (error) throw error
    }
    await report(!failed.length, log, details)
    if (failed.length) process.exitCode = 1
  } catch (err) {
    const message = messageOf(err)
    await report(false, message).catch(() => {})
    process.exitCode = 1
  }
}

await main()
