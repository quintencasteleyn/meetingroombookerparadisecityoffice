import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile, WorkType } from '../lib/types'
import { applyTheme, cachedTheme, type ThemeSettings } from '../lib/theme'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** Shown on the login page, e.g. when an account got blocked. */
  notice: string | null
  setNotice: (notice: string | null) => void
  isAdmin: boolean
  /**
   * An admin can look at the app as a colleague of one of the groups sees it
   * (null = as themselves). While set, `profile` and `isAdmin` describe that
   * colleague, and days off added in the planner are only a practice: nothing
   * is saved. The database still treats the admin as themselves.
   */
  viewAs: WorkType | null
  setViewAs: (group: WorkType | null) => void
  /** True for admins, also while they view the app as someone else. */
  canViewAs: boolean
  refreshProfile: () => Promise<void>
  saveTheme: (theme: ThemeSettings) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [sessionLoaded, setSessionLoaded] = useState(false)
  // The user id whose profile has finished loading (null = signed out).
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined)
  const [notice, setNotice] = useState<string | null>(null)
  const [viewAs, setViewAsState] = useState<WorkType | null>(null)

  useEffect(() => {
    applyTheme(cachedTheme())
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessionLoaded(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setSessionLoaded(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null)
      setLoadedFor(null)
      return
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error) {
      console.error(error)
    }
    const loaded = (data as Profile | null) ?? null
    if (!error && (!loaded || loaded.blocked)) {
      setNotice(
        loaded?.blocked
          ? 'Your account has been blocked. Please contact the admin.'
          : 'Your account no longer exists. Please contact the admin.',
      )
      setProfile(null)
      await supabase.auth.signOut()
      setLoadedFor(null)
      return
    }
    setProfile(loaded)
    if (loaded) applyTheme(loaded.theme)
    setLoadedFor(userId)
  }, [userId])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  const saveTheme = useCallback(
    async (theme: ThemeSettings) => {
      if (!userId) return
      const { error } = await supabase.from('profiles').update({ theme }).eq('id', userId)
      if (error) throw error
      applyTheme(theme)
      setProfile((p) => (p ? { ...p, theme } : p))
    },
    [userId],
  )

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
    setViewAsState(null)
  }, [])

  const canViewAs = profile?.role === 'admin'
  const setViewAs = useCallback((group: WorkType | null) => setViewAsState(group), [])
  // What the rest of the app sees: the admin themselves, or a colleague of the chosen group.
  const shown = useMemo<Profile | null>(
    () => (profile && canViewAs && viewAs ? { ...profile, role: 'member', work_type: viewAs } : profile),
    [profile, canViewAs, viewAs],
  )

  const value = useMemo<AuthState>(
    () => ({
      session,
      profile: shown,
      loading: !sessionLoaded || (userId ?? null) !== loadedFor,
      notice,
      setNotice,
      isAdmin: shown?.role === 'admin',
      viewAs: canViewAs ? viewAs : null,
      setViewAs,
      canViewAs,
      refreshProfile: loadProfile,
      saveTheme,
      signOut,
    }),
    [session, shown, sessionLoaded, userId, loadedFor, notice, viewAs, setViewAs, canViewAs, loadProfile, saveTheme, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
