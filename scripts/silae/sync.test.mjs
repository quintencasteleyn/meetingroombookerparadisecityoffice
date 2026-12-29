// node --test scripts/silae/
// Runs scripts/silae-sync.mjs for real against a fake Silae and a fake
// Supabase on this computer, and checks what it sends, what it writes and
// what it prints (the GitHub log is public: no names, emails, numbers or dates).
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import http from 'node:http'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../silae-sync.mjs', import.meta.url))
const SECRET = 'secret-value-123456'
const KEY = 'subscription-key-abcdef'
const TOKEN = 'token-xyz-987654'

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date())
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay()
const nextMonday = (() => {
  let d = addDays(today, 14)
  while (weekday(d) !== 1) d = addDays(d, 1)
  return d
})()
const iso = (d) => `${d}T00:00:00`
const absence = (start, end, code, days = 0) => ({
  dateDebutAbsence: iso(start),
  dateFinAbsence: iso(end),
  codeAbsence: code,
  dureeEnJoursSiJourUnique: days,
  dureeEnHeuresSiJourUnique: 0,
})

// The fake people (never real ones).
const STAFF = [
  { email: 'alice@example.fr', silae_matricule: '00001' },
  { email: 'bruno@example.fr', silae_matricule: '00002' },
  { email: 'carla@example.fr', silae_matricule: '00003' }, // Silae refuses this one
]
const SILAE_EMPLOYEES = [
  { matriculeSalarie: '00001', nomAffiche: 'ALICE Test', mel: 'alice@example.fr', numeroSecuriteSociale: '1999999999999' },
  { matriculeSalarie: '00002', nomAffiche: 'BRUNO Test', mel: '', numeroSecuriteSociale: '2999999999999' },
  { matriculeSalarie: '00009', nomAffiche: 'NEW Person', mel: '', numeroSecuriteSociale: '1888888888888' },
]
const APPROVED = {
  1: [absence(nextMonday, addDays(nextMonday, 4), 'CP'), absence(addDays(nextMonday, 7), addDays(nextMonday, 7), 'RTT', 0.5)],
  2: [absence(addDays(nextMonday, 1), addDays(nextMonday, 1), 'MAL')],
}
const ALL = {
  1: [...APPROVED[1], absence(addDays(nextMonday, 21), addDays(nextMonday, 22), 'CP')],
  2: [...APPROVED[2]],
}

let server
let base
let state

function reset({ refuseFuture = false, badSecret = false, noV2 = false } = {}) {
  state = {
    refuseFuture,
    badSecret,
    noV2,
    tokenRequests: [],
    silaeRequests: [],
    upserts: [],
    deletes: [],
    settings: [],
    existing: [
      // Still in Silae: kept (same id as what the sync makes).
      { id: 'keep-1', person_email: 'alice@example.fr', external_id: `alice@example.fr|${nextMonday}|full|approved` },
      // No longer in Silae: removed.
      { id: 'gone-1', person_email: 'bruno@example.fr', external_id: `bruno@example.fr|${addDays(nextMonday, 2)}|full|approved` },
      // Silae refused this employee today: left alone.
      { id: 'safe-1', person_email: 'carla@example.fr', external_id: `carla@example.fr|${nextMonday}|full|approved` },
    ],
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (c) => (data += c))
    req.on('end', () => resolve(data))
  })
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(body === undefined ? '' : JSON.stringify(body))
}

before(async () => {
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const body = await readBody(req)

    // ---- Silae
    if (url.pathname === '/token') {
      const form = Object.fromEntries(new URLSearchParams(body))
      state.tokenRequests.push({ contentType: req.headers['content-type'], form })
      if (state.badSecret) return send(res, 401, { error: 'invalid_client', error_description: `The specified client_secret ${form.client_secret} does not match.` })
      return send(res, 200, { token_type: 'Bearer', access_token: TOKEN, expires_in: 3600 })
    }
    if (url.pathname.startsWith('/payroll/')) {
      const json = JSON.parse(body)
      state.silaeRequests.push({ path: url.pathname, headers: req.headers, json })
      if (req.headers.authorization !== `Bearer ${TOKEN}` || req.headers['ocp-apim-subscription-key'] !== KEY || req.headers.dossiers !== 'TESTDOSSIER') {
        return send(res, 401, { statusCode: 401, message: 'bad headers' })
      }
      if (url.pathname === '/payroll/v1/InfosSalaries/ListeSalaries') return send(res, 200, { listeSalariesInformations: SILAE_EMPLOYEES })
      if (url.pathname === '/payroll/v1/Absences/SalarieAbsencesV2' && state.noV2) return send(res, 404, { statusCode: 404, message: 'Resource not found' })
      if (url.pathname === '/payroll/v1/Absences/SalarieAbsences' || url.pathname === '/payroll/v1/Absences/SalarieAbsencesV2') {
        const q = json.requeteSalarieAbsences
        if (state.refuseFuture && q.periodeFin.slice(0, 7) > today.slice(0, 7)) return send(res, 400, { message: 'Période invalide' })
        const n = Number(q.matriculeSalarie)
        if (n === 3) return send(res, 404, { message: `Salarié ${q.matriculeSalarie} introuvable` })
        const answer = q.optionFiltrage === 0 ? APPROVED[n] : ALL[n]
        return send(res, 200, { salarieAbsences: answer ?? [] })
      }
      return send(res, 404, { message: 'unknown' })
    }

    // ---- Supabase (PostgREST)
    if (url.pathname === '/rest/v1/staff' && req.method === 'GET') return send(res, 200, STAFF)
    if (url.pathname === '/rest/v1/absences' && req.method === 'GET') return send(res, 200, state.existing)
    if (url.pathname === '/rest/v1/absences' && req.method === 'POST') {
      state.upserts.push(...JSON.parse(body))
      return send(res, 201)
    }
    if (url.pathname === '/rest/v1/absences' && req.method === 'DELETE') {
      state.deletes.push(url.searchParams.get('id'))
      return send(res, 204)
    }
    if (url.pathname === '/rest/v1/app_settings' && req.method === 'PATCH') {
      state.settings.push(JSON.parse(body))
      return send(res, 204)
    }
    send(res, 404, { message: `no fake for ${req.method} ${url.pathname}` })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})

after(() => server.close())

function run(args, extraEnv = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', SCRIPT, ...args], {
      env: {
        PATH: process.env.PATH,
        NO_PROXY: '127.0.0.1',
        SUPABASE_URL: base,
        SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
        SILAE_CLIENT_ID: 'client-id',
        SILAE_CLIENT_SECRET: SECRET,
        SILAE_SUBSCRIPTION_KEY: KEY,
        SILAE_DOSSIER: 'TESTDOSSIER',
        SILAE_API_URL: `${base}/payroll`,
        SILAE_TOKEN_URL: `${base}/token`,
        SILAE_RETRY_DELAY_MS: '1',
        ...extraEnv,
      },
    })
    let out = ''
    child.stdout.on('data', (c) => (out += c))
    child.stderr.on('data', (c) => (out += c))
    child.on('close', (code) => resolve({ code, out }))
  })
}

/** The public log never shows people, their numbers, dates or the secrets. */
function assertPublicLogIsClean(out) {
  for (const word of ['alice', 'bruno', 'carla', 'ALICE', 'NEW Person', '00001', '00002', '00003', '00009', '1999999999999', SECRET, KEY, TOKEN, nextMonday]) {
    assert.ok(!out.includes(word), `the log shows "${word}":\n${out}`)
  }
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(out), `the log shows a date:\n${out}`)
}

test('--test logs in, reads the employees and their absences, and prints only counts and codes', async () => {
  reset()
  const { code, out } = await run(['--test'])
  assert.equal(code, 0, out)
  assert.match(out, /OK: Silae accepted the ClientID and ClientSecret/)
  assert.match(out, /3 active employees/)
  assert.match(out, /Absence codes since 2024-12, approved: CP \(1×, 5 days\), MAL \(1×, 1 day\), RTT \(1×, 0\.5 days\)/)
  assert.match(out, /Days not approved yet \(all codes\): 2\./)
  assert.match(out, /Copied into the planner: nothing yet/)
  assertPublicLogIsClean(out)

  // What Silae received: a form-encoded token request with the right scope, then JSON with the three headers.
  assert.equal(state.tokenRequests.length, 1)
  assert.equal(state.tokenRequests[0].contentType, 'application/x-www-form-urlencoded')
  assert.deepEqual(state.tokenRequests[0].form, {
    grant_type: 'client_credentials',
    client_id: 'client-id',
    client_secret: SECRET,
    scope: 'https://silaecloudb2c.onmicrosoft.com/36658aca-9556-41b7-9e48-77e90b006f34/.default',
  })
  const absences = state.silaeRequests.filter((r) => /\/SalarieAbsences(V2)?$/.test(r.path))
  assert.equal(absences.length, 6) // 3 employees × (approved + all)
  assert.ok(absences.every((r) => r.path.endsWith('/SalarieAbsencesV2')))
  const first = absences[0].json
  assert.equal(first.numeroDossier, 'TESTDOSSIER')
  assert.equal(first.requeteSalarieAbsences.matriculeSalarie, '00001')
  // The test reads the history since RFN took over, to match the codes with RFN's lists.
  assert.equal(first.requeteSalarieAbsences.periodeDebut, '2024-12-01T00:00:00')
  assert.deepEqual(absences.map((r) => r.json.requeteSalarieAbsences.optionFiltrage).slice(0, 2), [0, 3])
})

test('sync copies the chosen codes, removes what Silae no longer has, and leaves refused employees alone', async () => {
  reset()
  const { code, out } = await run([], { SILAE_ABSENCE_CODES: 'CP,RTT' })
  assert.equal(code, 1, out) // one employee could not be read
  assertPublicLogIsClean(out)
  assert.match(out, /1 Silae employee is not on the employee list/)
  assert.match(out, /1 employee could not be read/)

  const rows = state.upserts.map((r) => `${r.person_email} ${r.start_date}..${r.end_date} ${r.day_part} ${r.status} ${r.source}`).sort()
  assert.deepEqual(
    rows,
    [
      `alice@example.fr ${nextMonday}..${addDays(nextMonday, 4)} full approved silae`,
      `alice@example.fr ${addDays(nextMonday, 21)}..${addDays(nextMonday, 22)} full requested silae`,
      `alice@example.fr ${addDays(nextMonday, 7)}..${addDays(nextMonday, 7)} half approved silae`,
    ].sort(),
  )
  // Bruno's only absence is sick leave: not copied, and his old row is removed. Carla's stays.
  assert.deepEqual(state.deletes, ['in.(gone-1)'])
  const status = state.settings.at(-1)
  assert.equal(status.silae_last_sync_ok, false)
  assert.match(status.silae_last_sync_message, /3 periods of days off for 1 employee \(1 not approved yet\), 1 removed, 1 absence skipped because of their code\./)
  assert.match(status.silae_last_sync_message, /Silae numbers not on the employee list: 00009\./)
  assert.match(status.silae_last_sync_message, /Could not read Silae numbers 00003/)
})

test('without chosen codes, nothing is written and the planner says why (not a failure)', async () => {
  reset()
  const { code, out } = await run([])
  assert.equal(code, 0, out)
  assert.match(out, /::warning::Nothing is copied yet/)
  assert.equal(state.upserts.length, 0)
  assert.equal(state.deletes.length, 0)
  assert.equal(state.settings.at(-1).silae_last_sync_ok, false)
  assert.match(state.settings.at(-1).silae_last_sync_message, /Codes found: CP \(2×\), MAL \(1×\), RTT \(1×\)/)
  assertPublicLogIsClean(out)
})

test('--dry-run writes nothing', async () => {
  reset()
  const { out } = await run(['--dry-run'], { SILAE_ABSENCE_CODES: 'CP,RTT' })
  assert.match(out, /Dry run, nothing written. Would add or update 3 and remove 1\./)
  assert.equal(state.upserts.length + state.deletes.length + state.settings.length, 0)
  assertPublicLogIsClean(out)
})

test('requests can be switched off', async () => {
  reset()
  await run([], { SILAE_ABSENCE_CODES: 'CP,RTT', SILAE_REQUESTS: 'off' })
  assert.ok(state.upserts.every((r) => r.status === 'approved'))
  assert.ok(state.silaeRequests.filter((r) => /\/SalarieAbsences(V2)?$/.test(r.path)).every((r) => r.json.requeteSalarieAbsences.optionFiltrage === 0))
})

test('if Silae refuses future payroll periods, it asks again up to this month', async () => {
  reset({ refuseFuture: true })
  const { out } = await run(['--dry-run'], { SILAE_ABSENCE_CODES: 'CP,RTT' })
  assert.match(out, /Silae refused payroll periods in the future/)
  const last = state.silaeRequests.filter((r) => /\/SalarieAbsences(V2)?$/.test(r.path)).at(-1)
  assert.equal(last.json.requeteSalarieAbsences.periodeFin.slice(0, 7), today.slice(0, 7))
})

test('without access to SalarieAbsencesV2, the first version is used', async () => {
  reset({ noV2: true })
  const { out } = await run(['--dry-run'], { SILAE_ABSENCE_CODES: 'CP,RTT' })
  assert.match(out, /Would add or update 3 and remove 1\./)
  const paths = state.silaeRequests.map((r) => r.path).filter((p) => p.includes('/Absences/'))
  assert.equal(paths.filter((p) => p.endsWith('V2')).length, 1) // tried once, then remembered
  assert.ok(paths.slice(1).every((p) => p.endsWith('/SalarieAbsences')))
})

test('a wrong secret fails clearly, without showing the secret', async () => {
  reset({ badSecret: true })
  const { code, out } = await run(['--test'])
  assert.equal(code, 1)
  assert.match(out, /FAILED: Silae answered 401: invalid_client/)
  assert.match(out, /Check SILAE_CLIENT_ID and SILAE_CLIENT_SECRET/)
  assertPublicLogIsClean(out)
})

test('missing settings are named', async () => {
  reset()
  const { code, out } = await run(['--test'], { SILAE_CLIENT_SECRET: '', SILAE_SUBSCRIPTION_KEY: '' })
  assert.equal(code, 1)
  assert.match(out, /SILAE_CLIENT_SECRET, SILAE_SUBSCRIPTION_KEY are not set yet/)
})
