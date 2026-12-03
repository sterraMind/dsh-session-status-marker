/** @module Session-status settings page (`settings.section`).
 *
 * One settings section with two tabs:
 *  - **Status overview** — every marked session grouped by status with a count
 *    per group, plus the sessions that carry no mark yet. Read-only.
 *  - **Plugin configuration** — the effective configuration the Browser half
 *    can see, keyed by the literal `cordis.patch.yml` names so a value can be
 *    looked up (and changed) in the profile without translating anything.
 *
 * Only the first tab fetches. It reads `MARKER_OVERVIEW_ROUTE` on mount and
 * polls on the Host-configured cadence; the read pauses while the document is
 * hidden and refreshes immediately when the page becomes visible again (same
 * pattern as `marks.ts`). Both panels stay mounted and are toggled with the
 * `hidden` attribute, so switching tabs neither restarts the poll loop nor
 * drops the `revision` the conditional refresh depends on. The `close` prop is
 * the shell's only affordance for a section; v1.1 does not act on it (no
 * jump-to-session yet) but keeps it in the props so the outlet contract stays
 * satisfied.
 *
 * Resource guards on the polling loop (each targets a different failure mode):
 *  - Full Jitter backoff: while the Host is slow or down, every consecutive
 *    failure widens the retry window (`base * 2 ** failures`, capped at 60 s)
 *    and the next attempt is scheduled at a random point inside it (AWS
 *    Builders Library pattern). The board then probes a sick Host about once
 *    a minute instead of adding its own load to the overload, and the counter
 *    resets on any success (an `unchanged` answer counts as one).
 *  - Random initial offset + per-tick jitter: fixed-interval pollers start in
 *    phase and pile into one request wall; the offset before the first tick
 *    spreads clients that start together, and the ±25% jitter on every other
 *    tick lets loops that did align drift apart again.
 *  - `unchanged` short-circuit: when the Host answers `unchanged: true` for a
 *    `?since=<revision>` poll, the payload equals what is already on screen,
 *    so every setState is skipped and React re-renders only when something
 *    actually changed.
 */

import { useEffect, useId, useState } from 'react'
import type { SyntheticEvent } from 'react'
import css from './overview.module.css'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { SegmentedTabs, type SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { Button, Input, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  CONFIG_FIELD_KEYS,
  DEFAULT_AUTO_EXPIRE_MS,
  DEFAULT_MENU_ITEM_ORDER,
  DEFAULT_OBSERVATION_TTL_MS,
  DEFAULT_ROW_ACTION_ORDER,
  DEFAULT_REFRESH_INTERVAL_MS,
  MARKER_CONFIG_PATH,
  STATUS_META,
} from '../contracts.js'
import type {
  ConfigErrorResponse,
  ConfigFieldDescriptor,
  ConfigFieldKey,
  ConfigSnapshotResponse,
  ConfigWriteBody,
  OverviewResponse,
  StatusGroup,
  UnmarkedSessions,
} from '../contracts.js'

/**
 * `settings.section` is owned by the (not-installed-here) settings shell
 * package. Merge its SlotMap entry locally so `PropsRuntime<'settings.section'>`
 * resolves and the register site in index.ts sees a valid slot key. The owner
 * share is the shell's only section affordance: `close`.
 */
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'settings.section': {
      kind: 'list';
      scope: 'root';
      owner: { readonly close: () => void };
    }
  }
}

/** Narrow document view; the Host build has no DOM lib. */
interface OverviewDocument {
  readonly hidden: boolean
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

function currentDocument(): OverviewDocument | undefined {
  return (globalThis as { document?: OverviewDocument }).document
}

/**
 * Configuration the Browser half resolves once at apply time.
 *
 * The Host injects these as a page global (`webserver/index-inject`), so the
 * configuration tab shows the values this client actually runs with instead of
 * defaults copied into the UI.
 */
export interface StatusOverviewConfig {
  /** Slot order of the row-action status button. */
  readonly rowActionOrder: number
  /** Slot order of the row-menu status item. */
  readonly menuItemOrder: number
  /**
   * Whether event-driven inference writes automatic marks. `null` when the
   * injected page global predates this field — the Host schema has no default
   * for it, so the page shows an em dash rather than inventing a value.
   */
  readonly autoInfer: boolean | null
  /** Whether the fallback net marks otherwise-blank sessions. */
  readonly autoFallback: boolean
  /** Whether a normally completed turn falls back to `awaiting-answer`. */
  readonly turnEndAwaitingAnswer: boolean
  /** Maximum note length the Host accepts, in characters. */
  readonly maxNoteLength: number
  /**
   * Age at which an automatic mark is discarded, in ms; `0` disables expiry.
   * `null` when the injected page global predates this field.
   */
  readonly autoExpireMs: number | null
  /** Browser re-read cadence for the mark list, in ms. */
  readonly refreshIntervalMs: number
  /** Age at which a system observation renders as outdated, in ms; `0` never. */
  readonly observationTtlMs: number
}

export type StatusOverviewInjected = {
  /** Section copy, bound to the active locale by the shell. */
  readonly t: (key: string, params?: Record<string, string>) => string
  /**
   * Fetch the Host overview route. `since` carries the last `revision` the
   * Host returned; when the board payload has not changed since then the Host
   * answers `unchanged: true` with a small payload, so steady-state polls cost
   * few bytes and no re-render. `undefined` (the first poll) requests a full
   * payload.
   */
  readonly fetchOverview: (since?: string) => Promise<OverviewResponse>
  /** Effective configuration, read from the Host-injected page global. */
  readonly config: StatusOverviewConfig
}

export type StatusOverviewProps = StatusOverviewInjected & PropsRuntime<'settings.section'>

/**
 * Full Jitter backoff delay (AWS Builders Library timeout/retry/backoff
 * pattern).
 *
 * The retry window grows exponentially with the consecutive-failure count —
 * `baseMs * 2 ** consecutiveFailures` — and is capped at `60_000` ms, so a
 * sick Host is probed at most about once per minute in steady state (the cap
 * alone is already circuit-breaker behaviour). The uniform draw anywhere in
 * the window (full jitter, as opposed to window plus a small offset) keeps
 * clients that fail in lock-step from all retrying in the same second.
 *
 * Pure and exported so the formula can be exercised directly from the test
 * suite without compiled `lib/` artifacts.
 */
export function overviewBackoffDelay(consecutiveFailures: number, baseMs: number): number {
  return Math.random() * Math.min(60_000, baseMs * 2 ** consecutiveFailures)
}

/** Format an epoch-ms timestamp for the row's "updated" line. */
function formatTime(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} `
    + `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function GroupBlock({ group, t }: { group: StatusGroup; t: StatusOverviewInjected['t'] }) {
  const meta = STATUS_META[group.status]
  return (
    <div className={css.group}>
      <div className={css.groupHead}>
        <span className={css.groupTitle} style={{ color: meta.tone }}>{t(meta.labelKey)}</span>
        <span className={css.count}>{t('overview.count', { count: String(group.count) })}</span>
      </div>
      <ul className={css.list}>
        {group.entries.map((entry) => (
          <li key={entry.sessionId} className={css.row}>
            {/* The right column always carries the update time, so a reader
              * can scan one column for "when". The note is a second line under
              * the title instead of sharing that column. */}
            <div className={css.rowMain}>
              <Tooltip label={entry.title ?? entry.sessionId} side="bottom" portal delayMs={400} onlyWhenClipped>
                <span className={css.rowTitle}>
                  {entry.title ?? t('overview.noTitle')}
                </span>
              </Tooltip>
              {entry.note ? <span className={css.rowNote}>{entry.note}</span> : null}
            </div>
            <span className={css.rowMeta}>
              {t('overview.updatedAt', { time: formatTime(entry.updatedAtMs) })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function UnmarkedBlock({ unmarked, t }: { unmarked: UnmarkedSessions; t: StatusOverviewInjected['t'] }) {
  if (unmarked.count === 0) return null
  return (
    <div className={css.group}>
      <div className={css.groupHead}>
        <span className={css.groupTitle}>{t('overview.unmarked', { count: String(unmarked.count) })}</span>
      </div>
      <ul className={css.list}>
        {unmarked.entries.map((entry) => (
          <li key={entry.sessionId} className={css.row}>
            <div className={css.rowMain}>
              <Tooltip label={entry.title ?? entry.sessionId} side="bottom" portal delayMs={400} onlyWhenClipped>
                <span className={css.rowTitle}>
                  {entry.title ?? t('overview.noTitle')}
                </span>
              </Tooltip>
            </div>
            <span className={css.rowMeta}>
              {t('overview.updatedAt', { time: formatTime(entry.updatedAtMs) })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type StatusBoardProps = {
  readonly t: StatusOverviewInjected['t']
  readonly fetchOverview: StatusOverviewInjected['fetchOverview']
}

/** Last successful board payload, kept across mounts of the section. */
interface BoardSnapshot {
  readonly groups: readonly StatusGroup[]
  readonly unmarked: UnmarkedSessions
  readonly totalMarked: number
  /** Revision of that payload, so the next mount can poll conditionally. */
  readonly revision: string | undefined
}

/**
 * Board payload of the last successful load.
 *
 * The settings shell renders only the active section
 * (`ui-settings-general` `SettingsRoot`: `renderSlot('settings.section', …,
 * { only: active })`), so navigating away and back unmounts this component and
 * a fresh instance starts with empty state. Before this cache existed every
 * remount showed "loading" until its own first response arrived; on a store
 * with hundreds of sessions that window is long enough to read as a board that
 * never loads. Keeping the last payload module-scoped lets a remount paint the
 * previous board immediately and refresh in the background, and lets the
 * `?since=` revision survive the remount.
 *
 * Deliberately not persisted (no localStorage): it is a paint cache for one
 * page session, and a stale board from a previous app run would be worse than
 * a short spinner.
 */
let cachedBoard: BoardSnapshot | undefined

/** Tab one: the read-only status board and its polling loop. */
function StatusBoard({ t, fetchOverview }: StatusBoardProps) {
  const [groups, setGroups] = useState<readonly StatusGroup[]>(() => cachedBoard?.groups ?? [])
  const [unmarked, setUnmarked] = useState<UnmarkedSessions>(() => cachedBoard?.unmarked ?? { count: 0, entries: [] })
  const [totalMarked, setTotalMarked] = useState(() => cachedBoard?.totalMarked ?? 0)
  // A remount that already has a payload paints it instead of a spinner: the
  // board only blocks on the first load of the whole page session.
  const [loading, setLoading] = useState(() => cachedBoard === undefined)
  const [error, setError] = useState(false)

  // One mount: fetch immediately, then poll; pause while hidden, refresh on visible.
  useEffect(() => {
    let disposed = false
    let timer: ReturnType<typeof setTimeout> | null = null
    // The Host-configured cadence is unknown until the first response; start
    // from the safe default and follow `refreshIntervalMs` once any response
    // (full or unchanged) carries it.
    let intervalMs = 2000
    // True once the first response set the cadence; until then the first tick
    // waits a random offset (see nextDelay) so boards that mount together do
    // not poll in phase.
    let settled = false
    // Consecutive failed loads: drives the Full Jitter backoff window and is
    // reset to zero by any success (an `unchanged` answer counts as one).
    let consecutiveFailures = 0
    // `revision` from the last full response, sent back as `?since=` so the
    // Host can answer `unchanged` when the board did not change. Stays
    // `undefined` (and is never sent) when the Host omits the field.
    let lastRevision: string | undefined = cachedBoard?.revision
    let inFlight = false

    /**
     * Delay until the next tick. While failures accumulate, the Full Jitter
     * backoff window (capped at 60 s) dominates so a sick Host gets quieter
     * and quieter probes; after any success the loop returns to the normal
     * cadence with ±25% jitter per tick, which prevents the loops of several
     * boards from re-aligning into a request wall. Before the first tick an
     * extra offset of up to one interval staggers boards that opened together.
     */
    function nextDelay(): number {
      if (consecutiveFailures > 0) return overviewBackoffDelay(consecutiveFailures, intervalMs)
      if (!settled) return intervalMs + intervalMs * Math.random()
      return intervalMs * (1 + (Math.random() - 0.5) * 0.5)
    }

    async function load(): Promise<void> {
      // Never stack a second request over an unfinished one. A hung Host used
      // to accumulate a fetch every 2 s while the first never settled; the
      // deadline in fetchOverview fails that request, then the next tick retries.
      if (inFlight) return
      inFlight = true
      try {
        const data = await fetchOverview(lastRevision)
        if (disposed) return
        // Any successful response means the Host is reachable again: collapse
        // the retry window back to the normal cadence.
        consecutiveFailures = 0
        // The Host's cadence can differ from the default when a profile
        // overrides `refreshIntervalMs`; follow it from the first response on.
        if (typeof data.refreshIntervalMs === 'number' && data.refreshIntervalMs >= 250) {
          intervalMs = data.refreshIntervalMs
        }
        settled = true
        // `unchanged`: the Host says the board payload is identical to what is
        // already rendered, so touching any state would only re-render React
        // and allocate a fresh object graph every tick for zero visual change.
        if (data.unchanged === true) return
        // Remember the revision for the next `?since=` poll; `undefined` (Host
        // older than the conditional-refresh contract) is tolerated and simply
        // never sent.
        lastRevision = data.revision
        const nextUnmarked = data.unmarked ?? { count: 0, entries: [] }
        // The paint cache follows every payload that is actually rendered, so a
        // remount shows exactly the board the user last saw.
        cachedBoard = { groups: data.groups, unmarked: nextUnmarked, totalMarked: data.totalMarked, revision: data.revision }
        setGroups(data.groups)
        setTotalMarked(data.totalMarked)
        setUnmarked(nextUnmarked)
        setError(false)
      } catch {
        // A failed load widens the next tick's retry window (Full Jitter, see
        // overviewBackoffDelay): the longer the Host stays sick, the quieter
        // this board gets, buying the Host a recovery window instead of being
        // probed every 2 s. The error state keeps showing meanwhile.
        consecutiveFailures += 1
        if (!disposed) setError(true)
      } finally {
        inFlight = false
        if (!disposed) setLoading(false)
      }
    }

    function tick(): void {
      timer = null
      const doc = currentDocument()
      if (doc === undefined || !doc.hidden) void load()
      timer = setTimeout(tick, nextDelay())
    }

    function onVisible(): void {
      const doc = currentDocument()
      if (doc !== undefined && !doc.hidden) void load()
    }

    void load()
    timer = setTimeout(tick, nextDelay())
    const doc = currentDocument()
    if (doc !== undefined) doc.addEventListener('visibilitychange', onVisible)

    return () => {
      disposed = true
      if (timer !== null) clearTimeout(timer)
      if (doc !== undefined) doc.removeEventListener('visibilitychange', onVisible)
    }
  }, [fetchOverview])

  // First load of the page session only: the tab strip and the config tab are
  // already usable, and the board area shows placeholder rows rather than one
  // centred "loading" line, so the section never reads as a blank page.
  if (loading) {
    return (
      <div className={css.board} aria-busy="true" aria-label={t('hover.loading')}>
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className={css.skeletonRow} />
        ))}
      </div>
    )
  }
  const hasBoard = totalMarked > 0 || unmarked.count > 0
  // A failure with nothing painted yet is the only case that replaces the
  // board; with a cached payload the rows stay and the hint below reports it.
  if (error && !hasBoard) {
    return <div className={css.loading}>{t('hover.error')}</div>
  }
  return (
    <>
      {error ? <div className={css.stale}>{t('hover.error')}</div> : null}
      {!hasBoard ? <div className={css.empty}>{t('overview.empty')}</div> : null}
      {groups.map((group) => <GroupBlock key={group.status} group={group} t={t} />)}
      <UnmarkedBlock unmarked={unmarked} t={t} />
    </>
  )
}

/** One editable row of the configuration form. */
interface ConfigRow {
  /**
   * Literal `cordis.patch.yml` key, shown verbatim: it is the string a user
   * pastes into the profile, so translating it would make the row unusable.
   */
  readonly key: ConfigFieldKey
  /** Formatted current value; `undefined` renders as an em dash. */
  readonly value: string | undefined
  /**
   * Resolved default-value label, shown right beside the key. It is a full
   * localized string (e.g. `默认 300`, `无默认（必填）`, `默认 86400000 ms（24 小时）`)
   * because each default is a fixed, field-specific fact whose human-readable
   * time differs from row to row, so it is resolved through `t()` here rather
   * than assembled from shared fragments.
   */
  readonly defaultLabel: string
  /** Locale key of the one-line description of what this value means. */
  readonly descriptionKey: string
  /** Control the Host schema declares for this field. */
  readonly type: 'boolean' | 'number'
  /** Whether the schema has no default and demands an explicit value. */
  readonly required: boolean
  /** Inclusive lower bound for numeric fields, or `null` for flags. */
  readonly min: number | null
  /** Effective value the form edits. */
  readonly current: boolean | number
}

/** Fields whose value is a duration and therefore reads with a human span. */
const DURATION_KEYS: ReadonlySet<ConfigFieldKey> = new Set<ConfigFieldKey>([
  'autoExpireMs',
  'refreshIntervalMs',
  'observationTtlMs',
])

/** Format a flag with the localized On/Off word. */
function formatFlag(t: StatusOverviewInjected['t'], flag: boolean): string {
  return flag ? t('config.on') : t('config.off')
}

/**
 * Restate a duration as the localized human-readable half of a value
 * (`24 小时` / `2 秒` / `5 分钟`). The millisecond count itself is always shown
 * too (see {@link formatDuration}), because that is what
 * `cordis.patch.yml` takes.
 */
function humanMs(t: StatusOverviewInjected['t'], ms: number): string {
  if (ms >= 3600_000) return t('config.durationHour', { value: String(ms / 3600_000) })
  if (ms >= 60_000) return t('config.durationMinute', { value: String(ms / 60_000) })
  return t('config.durationSecond', { value: String(ms / 1000) })
}

/**
 * Format a duration as the localized `{milliseconds} ms（{readable}）` string.
 * The raw millisecond count stays first because it is what
 * `cordis.patch.yml` takes; the readable half is the localized restatement.
 */
function formatDuration(t: StatusOverviewInjected['t'], ms: number): string {
  return t('config.duration', { value: String(ms), readable: humanMs(t, ms) })
}

/**
 * The default-value label of a duration field: both the millisecond number and
 * its readable restatement, so a reader who never converted the units still
 * knows whether the default means a day or two seconds.
 */
function defaultDurationLabel(t: StatusOverviewInjected['t'], ms: number): string {
  return t('config.default', { value: formatDuration(t, ms) })
}

/**
 * Build the fallback configuration rows from the page-injected effective
 * values. These rows are what the form shows while the Host snapshot is still
 * loading, and what it keeps when the Host has no `configEditor` and answers
 * 503. The order is the Host schema's declaration order.
 */
function configRows(config: StatusOverviewConfig, t: StatusOverviewInjected['t']): readonly ConfigRow[] {
  return [
    {
      key: 'rowActionOrder',
      value: String(config.rowActionOrder),
      defaultLabel: t('config.default', { value: String(DEFAULT_ROW_ACTION_ORDER) }),
      descriptionKey: 'config.desc.rowActionOrder',
      type: 'number',
      required: false,
      min: 0,
      current: config.rowActionOrder,
    },
    {
      key: 'menuItemOrder',
      value: String(config.menuItemOrder),
      defaultLabel: t('config.default', { value: String(DEFAULT_MENU_ITEM_ORDER) }),
      descriptionKey: 'config.desc.menuItemOrder',
      type: 'number',
      required: false,
      min: 0,
      current: config.menuItemOrder,
    },
    {
      key: 'autoInfer',
      value: config.autoInfer === null ? undefined : formatFlag(t, config.autoInfer),
      defaultLabel: t('config.defaultRequired'),
      descriptionKey: 'config.desc.autoInfer',
      type: 'boolean',
      required: true,
      min: null,
      current: config.autoInfer ?? false,
    },
    {
      key: 'autoFallback',
      value: formatFlag(t, config.autoFallback),
      defaultLabel: t('config.default', { value: t('config.on') }),
      descriptionKey: 'config.desc.autoFallback',
      type: 'boolean',
      required: false,
      min: null,
      current: config.autoFallback,
    },
    {
      key: 'turnEndAwaitingAnswer',
      value: formatFlag(t, config.turnEndAwaitingAnswer),
      defaultLabel: t('config.default', { value: t('config.off') }),
      descriptionKey: 'config.desc.turnEndAwaitingAnswer',
      type: 'boolean',
      required: false,
      min: null,
      current: config.turnEndAwaitingAnswer,
    },
    {
      key: 'maxNoteLength',
      value: String(config.maxNoteLength),
      defaultLabel: t('config.defaultRequired'),
      descriptionKey: 'config.desc.maxNoteLength',
      type: 'number',
      required: true,
      min: 1,
      current: config.maxNoteLength,
    },
    {
      key: 'autoExpireMs',
      value: config.autoExpireMs === null ? undefined : formatDuration(t, config.autoExpireMs),
      defaultLabel: defaultDurationLabel(t, DEFAULT_AUTO_EXPIRE_MS),
      descriptionKey: 'config.desc.autoExpireMs',
      type: 'number',
      required: false,
      min: 0,
      current: config.autoExpireMs ?? DEFAULT_AUTO_EXPIRE_MS,
    },
    {
      key: 'refreshIntervalMs',
      value: formatDuration(t, config.refreshIntervalMs),
      defaultLabel: defaultDurationLabel(t, DEFAULT_REFRESH_INTERVAL_MS),
      descriptionKey: 'config.desc.refreshIntervalMs',
      type: 'number',
      required: false,
      min: 250,
      current: config.refreshIntervalMs,
    },
    {
      key: 'observationTtlMs',
      value: formatDuration(t, config.observationTtlMs),
      defaultLabel: defaultDurationLabel(t, DEFAULT_OBSERVATION_TTL_MS),
      descriptionKey: 'config.desc.observationTtlMs',
      type: 'number',
      required: false,
      min: 0,
      current: config.observationTtlMs,
    },
  ]
}

/**
 * Build the form rows from a Host snapshot, preserving the schema's declaration
 * order even if the response arrives in another order.
 */
function rowsFromFields(
  fields: readonly ConfigFieldDescriptor[],
  t: StatusOverviewInjected['t'],
): readonly ConfigRow[] {
  const byKey = new Map(fields.map((field) => [field.key, field]))
  const rows: ConfigRow[] = []
  for (const key of CONFIG_FIELD_KEYS) {
    const field = byKey.get(key)
    if (field !== undefined) rows.push(rowFromField(field, t))
  }
  return rows
}

/** Turn one Host descriptor into the row the form renders. */
function rowFromField(field: ConfigFieldDescriptor, t: StatusOverviewInjected['t']): ConfigRow {
  return {
    key: field.key,
    value: typeof field.current === 'boolean'
      ? formatFlag(t, field.current)
      : DURATION_KEYS.has(field.key)
        ? formatDuration(t, field.current)
        : String(field.current),
    defaultLabel: defaultLabelForField(field, t),
    descriptionKey: field.descriptionKey,
    type: field.type,
    required: field.required,
    min: field.min,
    current: field.current,
  }
}

/** Render the default label from a Host descriptor, not from a UI literal. */
function defaultLabelForField(
  field: ConfigFieldDescriptor,
  t: StatusOverviewInjected['t'],
): string {
  if (field.required) return t('config.defaultRequired')
  if (field.default === null) return '—'
  if (typeof field.default === 'boolean') {
    return t('config.default', { value: field.default ? t('config.on') : t('config.off') })
  }
  if (DURATION_KEYS.has(field.key)) return defaultDurationLabel(t, field.default)
  return t('config.default', { value: String(field.default) })
}

/** Outcome of checking one numeric draft before it becomes a request. */
type DraftCheck =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false }

/**
 * Validate a numeric draft against the Host descriptor: an integer at or above
 * the field's inclusive minimum. Invalid drafts never reach the POST route.
 */
function checkDraft(row: ConfigRow, draft: string): DraftCheck {
  const text = draft.trim()
  if (!/^\d+$/.test(text)) return { ok: false }
  const value = Number(text)
  if (!Number.isSafeInteger(value)) return { ok: false }
  if (row.min !== null && value < row.min) return { ok: false }
  return { ok: true, value }
}

/** The form value of a row before the user has typed a replacement. */
function draftValue(row: ConfigRow): string {
  return String(row.current)
}

/** Panel states: loading the snapshot, editable, read-only, or no editor. */
type PanelMode = 'loading' | 'ready' | 'readOnly' | 'unavailable'

/** Per-row write state. */
type RowState = 'idle' | 'saving' | 'saved' | 'saveFailed' | 'restartRequired'

/** Result of one configuration snapshot read. */
type SnapshotRead =
  | { readonly kind: 'ok'; readonly fields: readonly ConfigFieldDescriptor[] }
  | { readonly kind: 'http'; readonly status: number }
  | { readonly kind: 'network' }

/** Result of the post-write snapshot confirmation. */
type WriteConfirmation =
  | { readonly ok: true; readonly fields: readonly ConfigFieldDescriptor[] }
  | { readonly ok: false; readonly fields?: readonly ConfigFieldDescriptor[] }

/** Read the Host configuration snapshot once. */
async function readSnapshot(): Promise<SnapshotRead> {
  try {
    const response = await fetch(MARKER_CONFIG_PATH, { headers: { accept: 'application/json' } })
    if (!response.ok) return { kind: 'http', status: response.status }
    const payload = (await response.json()) as ConfigSnapshotResponse
    return { kind: 'ok', fields: payload.fields }
  } catch {
    return { kind: 'network' }
  }
}

/** Wait between post-write confirmation attempts. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Confirm a write by re-reading the snapshot. An `edit` restarts the plugin, so
 * the route can answer 404/503 for a short window; retry those five times with
 * 200–600 ms of jitter. Any other answer ends the confirmation immediately.
 */
async function confirmWrite(
  key: ConfigFieldKey,
  value: boolean | number,
): Promise<WriteConfirmation> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (attempt > 0) await wait(200 + Math.floor(Math.random() * 401))
    const result = await readSnapshot()
    if (result.kind === 'ok') {
      const field = result.fields.find((entry) => entry.key === key)
      if (field !== undefined && field.current === value) {
        return { ok: true, fields: result.fields }
      }
      return { ok: false, fields: result.fields }
    }
    if (result.kind === 'http' && (result.status === 404 || result.status === 503)) continue
    return { ok: false }
  }
  return { ok: false }
}

/** Localized status label of one row write state. */
function rowStatusText(t: StatusOverviewInjected['t'], state: RowState): string | undefined {
  switch (state) {
    case 'saving':
      return t('config.action.saving')
    case 'saved':
      return t('config.action.saved')
    case 'saveFailed':
      return t('config.action.saveFailed')
    case 'restartRequired':
      return t('config.action.restartRequired')
    default:
      return undefined
  }
}

type ConfigPanelProps = {
  readonly t: StatusOverviewInjected['t']
  readonly config: StatusOverviewConfig
}

/**
 * Tab two: the editable configuration form.
 *
 * The form loads the Host snapshot on mount, then renders one row per field in
 * schema order: literal key, default label, current value, control and the
 * localized meaning. A numeric row saves through its own button after local
 * validation; a flag saves as soon as its switch moves. A successful POST is
 * always confirmed with a fresh GET because the profile edit restarts the
 * plugin. A Host without `configEditor` answers 503 and the form falls back to
 * the page-injected values with every control disabled.
 */
function ConfigPanel({ t, config }: ConfigPanelProps) {
  const [mode, setMode] = useState<PanelMode>('loading')
  const [fields, setFields] = useState<readonly ConfigFieldDescriptor[] | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({})
  const [rowErrors, setRowErrors] = useState<Record<string, string | undefined>>({})

  useEffect(() => {
    let active = true
    async function load() {
      const result = await readSnapshot()
      if (!active) return
      if (result.kind === 'ok') {
        setFields(result.fields)
        setDrafts(Object.fromEntries(result.fields.map((field) => [field.key, String(field.current)])))
        setMode('ready')
        return
      }
      setMode(result.kind === 'http' && result.status === 503 ? 'readOnly' : 'unavailable')
    }
    void load()
    return () => { active = false }
  }, [])

  /** Reset the row's write state when its draft changes. */
  function markDirty(key: ConfigFieldKey) {
    setRowStates((previous) => {
      const state = previous[key]
      if (state === undefined || state === 'idle') return previous
      return { ...previous, [key]: 'idle' }
    })
    setRowErrors((previous) => {
      if (previous[key] === undefined) return previous
      return { ...previous, [key]: undefined }
    })
  }

  /** Adopt a confirmed snapshot and refresh the saved row's draft. */
  function adoptFields(next: readonly ConfigFieldDescriptor[], key: ConfigFieldKey) {
    setFields(next)
    const field = next.find((entry) => entry.key === key)
    if (field !== undefined && typeof field.current === 'number') {
      setDrafts((previous) => ({ ...previous, [key]: String(field.current) }))
    }
  }

  /** Write one field, then confirm the effective value with a fresh read. */
  async function saveRow(row: ConfigRow, value: boolean | number) {
    if (mode !== 'ready') return
    setRowStates((previous) => ({ ...previous, [row.key]: 'saving' }))
    setRowErrors((previous) => ({ ...previous, [row.key]: undefined }))
    const body: ConfigWriteBody = { key: row.key, value }
    try {
      const response = await fetch(MARKER_CONFIG_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as ConfigErrorResponse | null
        setRowStates((previous) => ({ ...previous, [row.key]: 'saveFailed' }))
        if (payload !== null && typeof payload.message === 'string' && payload.message !== '') {
          setRowErrors((previous) => ({ ...previous, [row.key]: payload.message }))
        }
        return
      }
      const confirmation = await confirmWrite(row.key, value)
      if (confirmation.fields !== undefined) adoptFields(confirmation.fields, row.key)
      if (confirmation.ok) {
        setRowStates((previous) => ({ ...previous, [row.key]: 'saved' }))
        return
      }
      setRowStates((previous) => ({ ...previous, [row.key]: 'restartRequired' }))
    } catch {
      const confirmation = await confirmWrite(row.key, value)
      if (confirmation.fields !== undefined) adoptFields(confirmation.fields, row.key)
      setRowStates((previous) => ({
        ...previous,
        [row.key]: confirmation.ok ? 'saved' : 'restartRequired',
      }))
    }
  }

  /** Validate and save a numeric row. */
  function saveNumeric(row: ConfigRow) {
    const draft = drafts[row.key] ?? draftValue(row)
    const checked = checkDraft(row, draft)
    if (!checked.ok) {
      setRowStates((previous) => ({ ...previous, [row.key]: 'saveFailed' }))
      return
    }
    void saveRow(row, checked.value)
  }

  const rows = fields === null ? configRows(config, t) : rowsFromFields(fields, t)
  const canEdit = mode === 'ready'
  // Any in-flight write (including its confirmation read) serializes the form:
  // the Host edit restarts the plugin, so overlapping writes could lose one
  // field's change even when both requests answer 200.
  const anySaving = Object.values(rowStates).some((state) => state === 'saving')
  const disabled = !canEdit || anySaving

  return (
    <div className={css.config}>
      {mode === 'readOnly' ? (
        <div className={css.configNotice} role="status">
          <span>{t('config.action.readOnly')}</span>
          <span>{t('config.action.unavailable')}</span>
        </div>
      ) : null}
      {mode === 'unavailable' ? (
        <div className={css.configNotice} role="status">{t('config.action.unavailable')}</div>
      ) : null}
      <dl className={css.configList}>
        {rows.map((row) => {
          const state = rowStates[row.key] ?? 'idle'
          const status = rowStatusText(t, state)
          const error = rowErrors[row.key]
          const draft = drafts[row.key] ?? draftValue(row)
          return (
            <div key={row.key} className={css.configRow}>
              <dt className={css.configKey}>
                <span className={css.configKeyName}>{row.key}</span>
                <span className={css.configDefault}>{row.defaultLabel}</span>
              </dt>
              <dd className={css.configValue}>{row.value ?? '—'}</dd>
              <dd className={css.configControl}>
                {row.type === 'boolean' ? (
                  <Switch
                    checked={typeof row.current === 'boolean' ? row.current : false}
                    onChange={(next) => { void saveRow(row, next) }}
                    label={row.key}
                    disabled={disabled}
                    className={css.configSwitch}
                  />
                ) : (
                  <Input
                    type="number"
                    min={row.min ?? undefined}
                    step={1}
                    value={draft}
                    disabled={disabled}
                    aria-label={row.key}
                    className={css.configInput}
                    onChange={(event) => {
                      markDirty(row.key)
                      setDrafts((previous) => ({ ...previous, [row.key]: event.target.value }))
                    }}
                  />
                )}
                {row.type === 'number' && canEdit ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => saveNumeric(row)}
                  >
                    {t('config.action.save')}
                  </Button>
                ) : null}
              </dd>
              <dd className={css.configDesc}>{t(row.descriptionKey)}</dd>
              {status !== undefined ? (
                <dd
                  className={state === 'saveFailed' ? css.configError : css.configStatus}
                  role="status"
                >
                  {status}
                </dd>
              ) : null}
              {error !== undefined ? (
                <dd className={css.configError} role="alert">{error}</dd>
              ) : null}
            </div>
          )
        })}
      </dl>
      <p className={css.configHint}>{t('config.hint')}</p>
    </div>
  )
}

/** The two pages of this section, in tab order. */
type TabId = 'overview' | 'config'

export function StatusOverview(props: StatusOverviewProps) {
  const { t, fetchOverview, config } = props
  // Default tab: the board, i.e. what the section showed before the tabs
  // existed. The configuration tab is the deliberate second stop.
  const [tab, setTab] = useState<TabId>('overview')
  const tabsId = useId()

  /** Stop events bubbling to the settings panel's interactive chrome. */
  function stop(event: SyntheticEvent) {
    event.stopPropagation()
  }
  const guard = { onClick: stop, onKeyDown: stop }

  // The host's own SegmentedTabs owns the roving tab stop, the arrow/Home/End
  // keys, and the sliding indicator; the panels below stay ours, matched by
  // `panelId`.
  const tabItems: [SegmentedTab<TabId>, ...SegmentedTab<TabId>[]] = [
    { value: 'overview', label: t('overview.nav'), id: `${tabsId}-overview`, panelId: `${tabsId}-overview-panel` },
    { value: 'config', label: t('config.tab'), id: `${tabsId}-config`, panelId: `${tabsId}-config-panel` },
  ]

  return (
    <div className={css.page} {...guard}>
      <div className={css.title}>{t('overview.title')}</div>
      <SegmentedTabs items={tabItems} value={tab} onChange={setTab} label={t('overview.nav')} />
      <div
        role="tabpanel"
        id={`${tabsId}-overview-panel`}
        aria-labelledby={`${tabsId}-overview`}
        className={tab === 'overview' ? css.panel : css.panelHidden}
        hidden={tab !== 'overview'}
      >
        <StatusBoard t={t} fetchOverview={fetchOverview} />
      </div>
      <div
        role="tabpanel"
        id={`${tabsId}-config-panel`}
        aria-labelledby={`${tabsId}-config`}
        className={tab === 'config' ? css.panel : css.panelHidden}
        hidden={tab !== 'config'}
      >
        <ConfigPanel t={t} config={config} />
      </div>
    </div>
  )
}
