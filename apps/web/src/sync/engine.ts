import { logEvent } from '../devtools/log'
import { refreshChannels, registerChannel, reportSync } from '../offline/channels'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { noteConflictCopy, SeenVersions, syncOnce, type Note, type RemoteStore } from '@nexus/core'
import type { NotesStore } from '../state/notesStore'

export type SyncStatus =
  | 'unconfigured' // no Supabase project connected: local-only
  | 'signed-out'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error'

export interface SyncState {
  status: SyncStatus
  email: string | null
  lastSyncedAt: number | null
  pending: number
  error: string | null
}

const CHANGE_DEBOUNCE_MS = 1500
const POLL_MS = 60_000

/**
 * Runs sync rounds whenever something could have changed: local edits, coming back online,
 * the tab becoming visible, a realtime ping from the server, or a periodic poll.
 */
export class SyncEngine {
  private state: SyncState
  private listeners = new Set<() => void>()
  private session: Session | null = null
  private running: Promise<void> | null = null
  /** Versions this device already pushed or pulled: coming back in the re-read margin is no conflict. */
  private readonly seen = new SeenVersions()
  private again = false
  private debounce: ReturnType<typeof setTimeout> | undefined
  private cleanups: Array<() => void> = []
  private signOutHooks: Array<() => Promise<void>> = []

  private client: SupabaseClient | null
  private remote: RemoteStore<Note> | null
  private readonly loadClient: (() => Promise<SupabaseClient | null>) | null
  private readonly makeRemote: (client: SupabaseClient) => RemoteStore<Note> | null

  /**
   * `client` may be a loader: the Supabase library then only loads when [start] runs, after the
   * first screen. `remote` may likewise be built from the client once it is there.
   */
  constructor(
    client: SupabaseClient | null | (() => Promise<SupabaseClient | null>),
    private store: NotesStore,
    remote: RemoteStore<Note> | null | ((client: SupabaseClient) => RemoteStore<Note>),
  ) {
    this.client = typeof client === 'function' ? null : client
    this.loadClient = typeof client === 'function' ? client : client ? () => Promise.resolve(client) : null
    this.remote = typeof remote === 'function' ? null : remote
    this.makeRemote = typeof remote === 'function' ? remote : () => remote
    this.state = {
      status: this.loadClient ? 'signed-out' : 'unconfigured',
      email: null,
      lastSyncedAt: null,
      pending: store.dirtyIds().length,
      error: null,
    }
  }

  start(): () => void {
    const { client } = this
    this.cleanups.push(registerChannel({ id: 'notes', label: 'Notities', pending: () => (this.session ? this.store.dirtyIds().length : 0), syncNow: () => this.syncNow() }))
    // Track how many local changes still wait for upload, also when sync is off.
    this.cleanups.push(
      this.store.subscribe(() => {
        const pending = this.store.dirtyIds().length
        this.set({ pending })
        refreshChannels()
        if (pending > 0) this.schedule()
      }),
    )
    if (client) this.listen(client)
    else if (this.loadClient) {
      let stopped = false
      this.cleanups.push(() => (stopped = true))
      void this.loadClient().then((loaded) => {
        if (stopped || !loaded) return
        this.client = loaded
        this.remote ??= this.makeRemote(loaded)
        this.listen(loaded)
      })
    }
    return () => this.stop()
  }

  private listen(client: SupabaseClient): void {
    void client.auth.getSession().then(({ data }) => this.setSession(data.session))
    const { data } = client.auth.onAuthStateChange((_event, session) => this.setSession(session))
    this.cleanups.push(() => data.subscription.unsubscribe())

    const onOnline = () => void this.syncNow()
    const onOffline = () => this.session && this.set({ status: 'offline' })
    const onVisible = () => document.visibilityState === 'visible' && void this.syncNow()
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    const poll = setInterval(() => void this.syncNow(), POLL_MS)
    this.cleanups.push(() => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(poll)
    })

    const channel = client
      .channel('notes-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, () => void this.syncNow())
      .subscribe()
    this.cleanups.push(() => void client.removeChannel(channel))
  }

  private stop(): void {
    clearTimeout(this.debounce)
    for (const c of this.cleanups.splice(0)) c()
  }

  private setSession(session: Session | null): void {
    const wasSignedIn = this.session !== null
    this.session = session
    if (!session) {
      this.set({ status: 'signed-out', email: null })
      return
    }
    this.set({ email: session.user.email ?? null })
    if (!wasSignedIn) void this.syncNow()
  }

  private schedule(): void {
    if (!this.session) return
    clearTimeout(this.debounce)
    this.debounce = setTimeout(() => void this.syncNow(), CHANGE_DEBOUNCE_MS)
  }

  /** Runs a sync round; if one is already running, another follows right after it. */
  syncNow(): Promise<void> {
    if (!this.session || !this.remote) return Promise.resolve()
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = this.run().finally(() => {
      this.running = null
      if (this.again) {
        this.again = false
        void this.syncNow()
      }
    })
    return this.running
  }

  private async run(): Promise<void> {
    if (!navigator.onLine) {
      this.set({ status: 'offline' })
      return
    }
    this.set({ status: 'syncing', error: null })
    try {
      await this.store.ready
      const report = await syncOnce(this.store, this.remote!, { conflictCopy: (loser, winner) => noteConflictCopy(loser, winner), seen: this.seen })
      this.set({ status: 'synced', lastSyncedAt: Date.now(), pending: this.store.dirtyIds().length })
      if (report.copies > 0) {
        const n = report.copies
        reportSync('notes', 'Notities', 'merged', `${n === 1 ? 'Een notitie was' : `${n} notities waren`} op twee apparaten tegelijk bewerkt. De nieuwste versie blijft staan; de andere vind je als "(conflictkopie)" in Notities.`)
        logEvent('sync', `${n} conflictkopie${n === 1 ? '' : 'ën'} van notities bewaard`)
      } else reportSync('notes', 'Notities', 'ok', `${report.pushed} verstuurd, ${report.applied} binnengehaald`, Date.now(), !report.pushed && !report.applied)
    } catch (err) {
      const offline = !navigator.onLine
      this.set({
        status: offline ? 'offline' : 'error',
        error: offline ? null : errorText(err),
      })
      reportSync('notes', 'Notities', 'failed', offline ? 'Geen internet; de wijzigingen wachten.' : errorText(err))
    }
  }

  private async requireClient(): Promise<SupabaseClient> {
    const client = this.client ?? (await this.loadClient?.())
    if (!client) throw new Error('Synchronisatie is niet ingesteld.')
    return client
  }

  private async auth(): Promise<SupabaseClient['auth']> {
    return (await this.requireClient()).auth
  }

  /** Emails a one-time login link. */
  async signIn(email: string): Promise<void> {
    const { error } = await (await this.auth()).signInWithOtp({
      email,
      // A trailing slash is needed to match redirect patterns like https://*.vercel.app/**.
      options: { emailRedirectTo: `${window.location.origin}/` },
    })
    if (error) throw new Error(authErrorText(error.message))
  }

  async signInWithPassword(email: string, password: string): Promise<void> {
    const { error } = await (await this.auth()).signInWithPassword({ email, password })
    if (error) throw new Error(authErrorText(error.message))
  }

  /** Creates an account; resolves to true when the project still wants the email confirmed first. */
  async signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }> {
    const { data, error } = await (await this.auth()).signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/` },
    })
    if (error) throw new Error(authErrorText(error.message))
    // Supabase hides whether an address exists: a known address comes back without identities.
    if (data.user && data.user.identities?.length === 0) {
      throw new Error('Er bestaat al een account met dit e-mailadres. Meld je aan, of stel een wachtwoord in na inloggen.')
    }
    return { needsConfirmation: !data.session }
  }

  /** Sets or changes the password of the signed-in account, e.g. one created via a login link. */
  async setPassword(password: string): Promise<void> {
    const { error } = await (await this.auth()).updateUser({ password })
    if (error) throw new Error(authErrorText(error.message))
  }

  /** This device's session, without its tokens: when you last signed in and when it refreshes. */
  sessionInfo(): { signedInAt: number | null; expiresAt: number | null; provider: string | null } | null {
    const s = this.session
    if (!s) return null
    return {
      signedInAt: s.user.last_sign_in_at ? Date.parse(s.user.last_sign_in_at) : null,
      expiresAt: s.expires_at ? s.expires_at * 1000 : null,
      provider: typeof s.user.app_metadata?.provider === 'string' ? s.user.app_metadata.provider : null,
    }
  }

  /** Ends the sessions on every other device; this one stays signed in. */
  async signOutOthers(): Promise<void> {
    const { error } = await (await this.auth()).signOut({ scope: 'others' })
    if (error) throw new Error(authErrorText(error.message))
  }

  /** Runs `hook` during sign-out, while the session is still valid. */
  beforeSignOut(hook: () => Promise<void>): void {
    this.signOutHooks.push(hook)
  }

  /**
   * Signs out and removes this device's copy; the data stays safe in the account. 'global' also
   * ends the sessions on every other device (Sentinel › Sessies).
   */
  async signOut(scope: 'local' | 'global' = 'local'): Promise<void> {
    if (!this.loadClient) return
    const client = await this.requireClient()
    await this.syncNow()
    for (const hook of this.signOutHooks) await hook()
    if (scope === 'global') {
      const { error } = await client.auth.signOut({ scope: 'global' })
      if (error) throw new Error(authErrorText(error.message))
    } else await client.auth.signOut()
    await this.store.reset()
    this.set({ lastSyncedAt: null })
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): SyncState => this.state

  private set(patch: Partial<SyncState>): void {
    if (patch.status && patch.status !== this.state.status) {
      logEvent('sync', `Status: ${patch.status}${patch.error ? ` (${patch.error})` : ''}`, patch.status === 'error')
    }
    this.state = { ...this.state, ...patch }
    for (const l of this.listeners) l()
  }
}

const AUTH_ERRORS: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'E-mailadres of wachtwoord klopt niet.'],
  [/email not confirmed/i, 'Bevestig eerst je e-mailadres via de mail die je kreeg.'],
  [/rate limit/i, 'Er zijn te veel mails verstuurd. Wacht even of log in met je wachtwoord.'],
  [/password should be at least (\d+)/i, 'Je wachtwoord moet minstens $1 tekens lang zijn.'],
  [/already registered/i, 'Er bestaat al een account met dit e-mailadres.'],
  [/same.*password|different from the old/i, 'Kies een ander wachtwoord dan je huidige.'],
  [/failed to fetch|network/i, 'Geen verbinding met de server. Controleer je internet.'],
]

/** Turns Supabase's English auth errors into Dutch messages for the UI. */
export function authErrorText(message: string): string {
  for (const [pattern, text] of AUTH_ERRORS) {
    const match = message.match(pattern)
    if (match) return text.replace('$1', match[1] ?? '')
  }
  return message
}

const SERVER_ERRORS: Array<[RegExp, string]> = [
  [/42P01|PGRST205|could not find the table|does not exist/i, 'De tabel voor notities ontbreekt. Voer de migratie 20261019000000_notes.sql uit in Supabase.'],
  [/42501|row-level security/i, 'De server weigert een notitie: ze hoort bij een ander account.'],
  [/23503|foreign key/i, 'Dit account bestaat niet meer op de server. Meld je af en opnieuw aan.'],
  [/JWT|PGRST30/i, 'Je sessie is verlopen. Meld je af en opnieuw aan.'],
  [/failed to fetch|network/i, 'Geen verbinding met de server. Controleer je internet.'],
]

/**
 * A readable message for any error, also for Supabase's plain error objects
 * ({ message, code, details }) that are not Error instances.
 */
export function errorText(err: unknown): string {
  const e = (typeof err === 'object' && err !== null ? err : { message: String(err) }) as {
    message?: unknown
    code?: unknown
    details?: unknown
  }
  const message = typeof e.message === 'string' && e.message ? e.message : 'Onbekende fout'
  const code = typeof e.code === 'string' ? e.code : ''
  const probe = `${code} ${message}`
  for (const [pattern, text] of SERVER_ERRORS) if (pattern.test(probe)) return `${text} (${code || message})`
  return code ? `${message} (${code})` : message
}
