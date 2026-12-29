// Holiday planner data: who is off when, everyone in the planner, the
// app settings and the admins. The day counting itself is shared with
// the weekly email (supabase/functions/_shared/holidays.ts).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import type { Absence, Payroll, Person, SpecialDay, WorkType } from '../../supabase/functions/_shared/holidays'

export * from '../../supabase/functions/_shared/holidays'

export interface AppSettings {
  digest_enabled: boolean
  digest_recipients: string[]
  digest_last_week: string | null
  digest_last_sent_at: string | null
  digest_last_sent_count: number | null
  sodeco_last_sync_at: string | null
  sodeco_last_sync_ok: boolean | null
  sodeco_last_sync_message: string | null
  /** Missing until the Silae database update (20261229000000_silae_france.sql) has run. */
  silae_last_sync_at?: string | null
  silae_last_sync_ok?: boolean | null
  silae_last_sync_message?: string | null
}

export const ABSENCE_COLUMNS = 'id, person_email, start_date, end_date, day_part, status, source'

/** Everyone except full-time employees adds their own days off. */
export function addsOwnDaysOff(type: string | null | undefined): boolean {
  return type === 'freelancer' || type === 'france_austria'
}

/** Where someone's days off come from: Sodiwe (Belgian full-time), Silae (French team on the employee list), or null: they add their own. */
export function payrollOf(person: { work_type: WorkType | null; from_payroll?: Payroll | null } | null | undefined): Payroll | null {
  if (!person) return null
  return person.from_payroll ?? (person.work_type === 'employee' ? 'sodiwe' : null)
}

/** Does this person add their own days off? Not when they come from Sodiwe or Silae. */
export function personAddsOwn(person: { work_type: WorkType | null; from_payroll?: Payroll | null } | null | undefined): boolean {
  return !!person && addsOwnDaysOff(person.work_type) && !person.from_payroll
}

export const PAYROLL_NAME: Record<Payroll, string> = { sodiwe: 'Sodiwe', silae: 'Silae' }

/** The group of someone not in the planner's list, guessed from where their days off come from. */
export function typeFromSource(source: Absence['source']): WorkType | null {
  return source === 'sodeco' ? 'employee' : source === 'silae' ? 'france_austria' : null
}

/** Days off overlapping [from, to] (ISO dates), refreshed live when anyone changes them. */
export function useAbsences(from: string, to: string) {
  const [absences, setAbsences] = useState<Absence[]>([])
  const [loading, setLoading] = useState(true)
  const request = useRef(0)

  const reload = useCallback(async () => {
    const id = ++request.current
    const { data, error } = await supabase
      .from('absences')
      .select(ABSENCE_COLUMNS)
      .lte('start_date', to)
      .gte('end_date', from)
      .order('start_date')
    if (id !== request.current) return // a newer range was requested meanwhile
    if (error) console.error(error)
    setAbsences((data as Absence[]) ?? [])
    setLoading(false)
  }, [from, to])

  useEffect(() => {
    setLoading(true)
    void reload()
  }, [reload])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const channel = supabase
      .channel(`absences-${from}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absences' }, () => {
        clearTimeout(timer)
        timer = setTimeout(() => void reload(), 300)
      })
      .subscribe()
    const onFocus = () => void reload()
    window.addEventListener('focus', onFocus)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
      void supabase.removeChannel(channel)
    }
  }, [from, reload])

  return { absences, loading, reload }
}

export const SPECIAL_DAY_COLUMNS = 'id, name, start_date, end_date, note'

/** The special days' table isn't there yet: its database update hasn't been run. */
export function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01'
}

/** Special days overlapping [from, to] (festival, ski trip…). Empty until their database update has run. */
export function useSpecialDays(from: string, to: string) {
  const [specialDays, setSpecialDays] = useState<SpecialDay[]>([])
  const request = useRef(0)

  const reload = useCallback(async () => {
    const id = ++request.current
    const { data, error } = await supabase
      .from('special_days')
      .select(SPECIAL_DAY_COLUMNS)
      .lte('start_date', to)
      .gte('end_date', from)
      .order('start_date')
    if (id !== request.current) return
    if (error && !isMissingTable(error)) console.error(error)
    setSpecialDays((data as SpecialDay[]) ?? [])
  }, [from, to])

  useEffect(() => {
    void reload()
    const onFocus = () => void reload()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [reload])

  return { specialDays, reload }
}

/** Everyone in the planner: accounts and the employee list together. */
export function usePeople() {
  const [people, setPeople] = useState<Person[]>([])
  const reload = useCallback(async () => {
    const { data, error } = await supabase.rpc('holiday_people')
    if (error) console.error(error)
    setPeople((data as Person[]) ?? [])
  }, [])
  useEffect(() => {
    void reload()
  }, [reload])
  const byEmail = useMemo(() => new Map(people.map((p) => [p.email, p])), [people])
  return { people, byEmail, reload }
}

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const reload = useCallback(async () => {
    const { data, error } = await supabase.from('app_settings').select('*').maybeSingle()
    if (error) console.error(error)
    setSettings((data as AppSettings | null) ?? null)
  }, [])
  useEffect(() => {
    void reload()
  }, [reload])
  return { settings, reload }
}

export function useAdmins() {
  const [admins, setAdmins] = useState<{ full_name: string; email: string }[]>([])
  useEffect(() => {
    supabase
      .from('profiles')
      .select('full_name, email')
      .eq('role', 'admin')
      .eq('blocked', false)
      .order('full_name')
      .then(({ data }) => setAdmins(data ?? []))
  }, [])
  return admins
}
