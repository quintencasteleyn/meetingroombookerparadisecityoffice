// Talks to the mySilae Paie REST API, as described in Silae's documentation
// (silae-api.document360.io: "Authentification", "SalarieAbsencesV2",
// "SalarieAbsences", "ListeSalaries"):
//
//   * OAuth2 client credentials: POST the API account's ClientID and
//     ClientSecret (form-encoded) to the token URL; the access token lasts
//     60 minutes. Silae allows at most 60 tokens a minute, so one per run.
//   * Every call is a POST with JSON to https://payroll-api.silae.fr/payroll/…
//     with three headers: "Authorization: Bearer <token>",
//     "Ocp-Apim-Subscription-Key" (the key of the API access configuration
//     RFN creates for us; it decides which payroll files we can read) and
//     "dossiers" (the payroll file number).
//   * We only read: /v1/InfosSalaries/ListeSalaries and
//     /v1/Absences/SalarieAbsencesV2 (like SalarieAbsences, and also says
//     whether a half day is the morning or the afternoon). If V2 isn't
//     available to our access, the first version is used.
//   * Each absence comes with its code (codeAbsence). What a code means is
//     set in Silae itself, per payroll office; the API has no list of them.
//   * Silae updates its platform every night between 01:00 and 05:00, so
//     don't call it then.

export const TOKEN_URL = 'https://payroll-api-auth.silae.fr/oauth2/v2.0/token'
export const API_URL = 'https://payroll-api.silae.fr/payroll'
export const SCOPE = 'https://silaecloudb2c.onmicrosoft.com/36658aca-9556-41b7-9e48-77e90b006f34/.default'

/** Which absences SalarieAbsences returns ("optionFiltrage"). */
export const FILTER = {
  /** Approved ("validées"), whether on a payslip already or not. */
  APPROVED: 0,
  /** Approved and not yet approved ("validées et non validées"), on a payslip or not. */
  ALL: 3,
}

const TIMEOUT_MS = 60_000
const RETRY_STATUSES = new Set([429, 502, 503, 504])
const GUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi

const HINTS = {
  invalid_client:
    'Silae does not accept the ClientID / ClientSecret. Check SILAE_CLIENT_ID and SILAE_CLIENT_SECRET; a ClientSecret expires after a year and can be regenerated in the Silae API portal.',
  invalid_grant:
    'Silae refused the login. The ClientSecret may have expired: generate a new one in the Silae API portal and update SILAE_CLIENT_SECRET.',
  invalidSubscriptionIdClientIdPair:
    "The subscription key doesn't belong to this API account, or its API access configuration isn't active. Check SILAE_SUBSCRIPTION_KEY, or ask RFN to activate the access configuration.",
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Silae's answer, as JSON when it is JSON. */
function parseBody(text) {
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return text
  }
}

/**
 * A short, safe description of an error answer: never the secrets, never
 * long identifiers (Silae puts the subscription id in some messages), at
 * most 300 characters. The repository is public and so are its logs.
 */
export function describeError(status, body, secrets = []) {
  let text
  if (body && typeof body === 'object') {
    const code = body.error ?? body.code ?? body.statusCode ?? body.title
    const message = body.error_description ?? body.message ?? body.detail ?? body.Message
    text = [code, message].filter((v) => v !== undefined && v !== null && v !== '').join(': ')
    if (!text) text = JSON.stringify(body)
  } else {
    text = String(body ?? '').replace(/<[^>]*>/g, ' ')
  }
  for (const secret of secrets) if (secret && secret.length >= 6) text = text.split(secret).join('…')
  text = text.replace(GUID, '…').replace(/\s+/g, ' ').trim()
  if (text.length > 300) text = `${text.slice(0, 300)}…`
  const code = body && typeof body === 'object' ? (body.error ?? body.code) : undefined
  const hint = HINTS[code] ?? (status === 401 ? 'Silae refused the token.' : status === 403 ? 'Silae refused access to this payroll file. Ask RFN to check the API access configuration (and its user\'s rights on the file).' : '')
  return `Silae answered ${status}${text ? `: ${text}` : ''}${hint ? ` ${hint}` : ''}`
}

/**
 * A Silae client. `fetch` can be replaced (tests); `apiUrl` / `tokenUrl`
 * can point at Silae's test environment.
 */
export function createClient({
  clientId,
  clientSecret,
  subscriptionKey,
  dossier,
  apiUrl = API_URL,
  tokenUrl = TOKEN_URL,
  scope = SCOPE,
  fetch: fetchImpl = globalThis.fetch,
  retryDelayMs = 5_000,
}) {
  for (const [name, value] of Object.entries({ clientId, clientSecret, subscriptionKey, dossier })) {
    if (!value) throw new Error(`Silae: ${name} is missing.`)
  }
  const secrets = [clientSecret, subscriptionKey]
  let token = null // { value, expiresAt }
  let useV2 = true

  async function request(url, init) {
    for (let attempt = 1; ; attempt++) {
      let response
      try {
        response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
      } catch (err) {
        const reason = err instanceof Error ? (err.cause?.code ?? err.message) : String(err)
        if (attempt < 2) {
          await sleep(retryDelayMs)
          continue
        }
        throw new Error(`Silae can't be reached (${new URL(url).host}): ${reason}`)
      }
      const body = parseBody(await response.text())
      if (response.ok) return body
      if (RETRY_STATUSES.has(response.status) && attempt < 3) {
        await sleep(retryDelayMs * attempt)
        continue
      }
      const error = new Error(describeError(response.status, body, secrets))
      error.status = response.status
      throw error
    }
  }

  async function accessToken() {
    if (token && token.expiresAt > Date.now() + 60_000) return token.value
    const form = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
      scope,
    })
    const body = await request(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form.toString(),
    })
    if (!body?.access_token) throw new Error('Silae logged us in but sent no access token.')
    const seconds = Number(body.expires_in) > 0 ? Number(body.expires_in) : 3600
    token = { value: body.access_token, expiresAt: Date.now() + seconds * 1000 }
    secrets.push(body.access_token)
    return token.value
  }

  async function post(path, payload) {
    const bearer = await accessToken()
    return request(`${apiUrl.replace(/\/+$/, '')}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Ocp-Apim-Subscription-Key': subscriptionKey,
        dossiers: dossier,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    })
  }

  return {
    accessToken,
    post,

    /** Employees active on `date` ('YYYY-MM-DD'): [{ matriculeSalarie, nomAffiche, mel, … }]. */
    async employees(date) {
      const body = await post('/v1/InfosSalaries/ListeSalaries', {
        listeSalariesOptions: { optionActifALaDate: `${date}T00:00:00` },
        numeroDossier: dossier,
      })
      const list = body?.listeSalariesInformations
      if (!Array.isArray(list)) throw new Error('Silae sent an employee list in an unexpected format.')
      return list
    },

    /**
     * One employee's absences in the payroll periods from `fromMonth` to
     * `toMonth` ('YYYY-MM'; Silae only looks at the month and the year).
     */
    async absences(matricule, fromMonth, toMonth, filter) {
      const payload = {
        requeteSalarieAbsences: {
          matriculeSalarie: matricule,
          periodeDebut: `${fromMonth}-01T00:00:00`,
          periodeFin: `${toMonth}-01T00:00:00`,
          optionFiltrage: filter,
        },
        numeroDossier: dossier,
      }
      let body
      if (useV2) {
        try {
          body = await post('/v1/Absences/SalarieAbsencesV2', payload)
        } catch (err) {
          if (err?.status !== 404) throw err
          useV2 = false // not offered to this access: the first version has the same data, without morning/afternoon
        }
      }
      if (!useV2) body = await post('/v1/Absences/SalarieAbsences', payload)
      if (body === null || body === '') return []
      const list = body?.salarieAbsences
      if (!Array.isArray(list)) throw new Error('Silae sent absences in an unexpected format.')
      return list
    },
  }
}
