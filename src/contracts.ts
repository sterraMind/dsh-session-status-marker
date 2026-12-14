/** @module Shared constants between Host and Browser halves — no runtime deps.
 *
 * This module is deliberately zero-import: the Browser bundle may only call
 * `require()` for specifiers present in the frozen shell module table
 * (`.research/dsh-repo/packages/client/web/src/platform.ts`). Keeping contracts
 * here means the bundle does not pull in `zod` or any host-only package.
 */

/** Current storage-domain format version. Bump with `compatibleVersions` when the row shape changes. */
export const MARK_VERSION = 1 as const

/** All user-selectable statuses. `done` is terminal-success; `stopped` is terminal-abnormal. */
export const STATUS_VALUES = [
  'todo', 'done', 'stopped', 'blocked',
  'review', 'pending-subagent', 'awaiting-answer', 'feedback',
] as const

/** Union of status labels. */
export type StatusEnum = (typeof STATUS_VALUES)[number]

/** Rule codes for auto-inferred marks. */
export const AUTO_REASON_VALUES = [
  'turn-interrupted',
  'turn-blocked',
  'turn-completed',
  'tool-write-todo',
  'tool-result-progress',
  'job-failed',
  'goal-blocked',
  'session-stop-invoked',
  // Fallback-layer codes. These are written only when the session has no mark
  // at all (the last-resort catch-all), and are distinct from the event-driven
  // inference codes above so the hover card can tell "the loop inferred this"
  // from "the fallback net fired".
  // `fallback-awaiting` is retained for marks written before the default
  // completed-turn status moved from awaiting-answer to feedback; it is no
  // longer produced but must stay readable.
  'fallback-awaiting',
  'fallback-feedback',
  'fallback-running',
  'fallback-subagent',
] as const

/** Union of auto-inference rule codes. */
export type AutoReasonCode = (typeof AUTO_REASON_VALUES)[number]

/**
 * Who set the mark.
 *
 * - `manual`: the user clicked a status cell or edited a note.
 * - `agent`: the model called `set_session_status` / `clear_session_status`.
 * - `auto`: the Host inferred the status from the session event log.
 *
 * `manual` and `agent` are both explicit intent and always win over `auto`;
 * they stay separate so the hover card can say who decided.
 */
export const MARK_SOURCES = ['manual', 'agent', 'auto'] as const
export type MarkSource = (typeof MARK_SOURCES)[number]

/**
 * Canonical session events that can leave a system-observation trace.
 *
 * The observation layer records *what the Host saw* independently from the
 * explicit mark, so a session can show both "the user set done" and "a turn is
 * running right now". Only events with a readable state belong here:
 * `subagent/start` and `subagent/end` maintain the in-process running counter
 * and carry no state of their own, so they are excluded on purpose.
 */
export const OBSERVED_EVENT_VALUES = [
  'turn/start',
  'turn/end',
  'job/settled',
  'goal/change',
] as const
export type ObservedEvent = (typeof OBSERVED_EVENT_VALUES)[number]

/**
 * One observation snapshot, produced by the Host and stored on the mark row.
 *
 * This is the second display layer. `status` / `source` / `autoReason` stay the
 * explicit layer; these fields record what the event log last showed, whatever
 * the explicit layer says.
 */
export interface ObservedSnapshot {
  readonly status: StatusEnum
  readonly event: ObservedEvent
  /** When the Host observed it, ms since epoch. */
  readonly atMs: number
}

/** Sources that express explicit intent and are never overwritten by inference. */
export const EXPLICIT_SOURCES = ['manual', 'agent'] as const
export type ExplicitSource = (typeof EXPLICIT_SOURCES)[number]

/** Max characters accepted in a note when no boot-time `maxNoteLength` is set. */
export const DEFAULT_MAX_NOTE_LENGTH = 200

/** Browser re-read cadence used until the Host reports its configured value. */
export const DEFAULT_REFRESH_INTERVAL_MS = 2000

/**
 * How long an automatic mark stays authoritative before it is treated as gone.
 *
 * Automatic rows are written by the inference and fallback layers for events
 * that may never be followed by another event (`turn/start` writes `todo`, a
 * normal `turn/end` writes `feedback`). Without a deadline those rows live
 * forever: every session that ever ran a turn keeps a badge, the "unmarked"
 * section empties, and the status stops meaning anything. A day is long enough
 * that an active session keeps its mark across a workday and short enough that
 * a forgotten session returns to "no opinion". `0` disables expiry.
 */
export const DEFAULT_AUTO_EXPIRE_MS = 86_400_000

/**
 * How long a system observation stays fresh before the UI demotes it, in ms.
 *
 * Five minutes is longer than a typical turn and shorter than a coffee break:
 * an observation that old is still worth showing, but not worth trusting as the
 * session's current state. `0` disables staleness entirely, matching
 * `autoExpireMs`.
 */
export const DEFAULT_OBSERVATION_TTL_MS = 300_000

/**
 * Whether a system observation has gone stale and should be shown as outdated.
 *
 * A display rule, so it lives in the zero-dependency contracts both halves
 * share. Staleness never deletes the observation: a session last seen running
 * five minutes ago should still say *what* was seen and *when*, just demoted.
 * Deleting it would make the session look unobserved, which is worse than
 * looking outdated.
 *
 * @param observedAtMs when the observation was taken, ms since epoch.
 * @param now the current time, ms since epoch.
 * @param ttlMs how long an observation stays fresh; `<= 0` means it never goes stale.
 */
export function isObservationStale(observedAtMs: number | null, now: number, ttlMs: number): boolean {
  if (observedAtMs === null) return false
  if (ttlMs <= 0) return false
  return now - observedAtMs > ttlMs
}

/**
 * Whether an observation should be *rendered* as outdated.
 *
 * Differs from {@link isObservationStale} in one case: a `todo` observation
 * describes an activity that is still going. `turn/start` is the only event
 * that produces it and nothing contradicts it until the turn ends, so its age
 * says nothing about whether it still holds — demoting it after the TTL would
 * label every turn longer than five minutes as outdated while it is running.
 * Terminal states do go stale, because "finished, and nothing heard since" is
 * exactly what an outdated observation means.
 *
 * @param status the observed status.
 * @param observedAtMs when the observation was taken, ms since epoch.
 * @param now the current time, ms since epoch.
 * @param ttlMs how long an observation stays fresh; `<= 0` means it never goes stale.
 */
export function isObservationOutdated(
  status: StatusEnum,
  observedAtMs: number | null,
  now: number,
  ttlMs: number,
): boolean {
  if (status === 'todo') return false
  return isObservationStale(observedAtMs, now, ttlMs)
}

/**
 * Deadline for one overview fetch. The Host reads three optional services in
 * sequence; a hung service must not leave the settings board on "loading"
 * forever. Past the deadline the client aborts, surfaces the error state and
 * keeps the previous data on screen.
 */
export const OVERVIEW_FETCH_TIMEOUT_MS = 8000

/**
 * Host-side deadline for one optional service read inside the overview
 * background refresh, in ms.
 *
 * The request never waits on this budget: it joins the shared background
 * refresh for at most `OVERVIEW_REFRESH_WAIT_MS` and then answers from the
 * caches, so this can be far larger than the client's `OVERVIEW_FETCH_TIMEOUT_MS`.
 * It must instead cover one slow transcript batch: on a desktop install with
 * 856 sessions, decoding just 36 ids took 3.9 s of pure decode + parse, so a
 * 4 s budget aborted every batch before a single title was cached and the
 * board stayed on "untitled" forever. Fifteen seconds lets a batch settle; a
 * batch that still overruns it degrades exactly as before (fallback snapshot,
 * logged warning) without blocking the request path.
 */
export const OVERVIEW_SERVICE_TIMEOUT_MS = 15000

/**
 * How long one overview request may wait for the shared background refresh.
 *
 * The persisted session list is a fully serial walk of every session directory
 * on disk (upstream: one libuv round-trip per file, no concurrency, no cache),
 * so on a large store it costs far more than any request budget. The response
 * is therefore built from the caches and the scan runs behind it; a request
 * joins that scan for at most this long and then answers with the last
 * snapshot, so the client never reaches its own abort.
 */
export const OVERVIEW_REFRESH_WAIT_MS = 2000

/** How long a remembered cold title is reused before it is read again. */
export const TITLE_CACHE_TTL_MS = 60_000

/**
 * How long a cold id that came back without a title is remembered as absent
 * before the next refresh re-reads its transcript.
 *
 * Longer than {@link TITLE_CACHE_TTL_MS} on purpose: confirming that a
 * multi-megabyte session log has no title event means decoding the whole log,
 * and a closed session without a title event rarely gains one. Trusting the
 * absence for five minutes keeps a title-less session from re-decoding its
 * transcript on every two-second poll.
 */
export const TITLE_ABSENT_TTL_MS = 300_000

/**
 * Default order of the row-action status button, after the host's archive (100)
 * and pin (200). Configurable so other plugins can be placed around it.
 */
export const DEFAULT_ROW_ACTION_ORDER = 300

/** Default order of the row-menu status item, matching the row-action button. */
export const DEFAULT_MENU_ITEM_ORDER = 300

/**
 * Upper bound on how many unmarked sessions the overview route returns. The
 * board only needs enough to offer a few candidates; sending every historical
 * session would bloat the response on installs with hundreds of sessions.
 */
export const DEFAULT_UNMARKED_LIMIT = 20

/**
 * Global injected into the browser by the Host so the Client can read the
 * configured slot orders. `window.__ModuleLoader__` rows carry no config, so
 * this follows the official `webserver/index-inject` pattern.
 */
export const CLIENT_CONFIG_GLOBAL = '__DSH_SESSION_MARKER_CONFIG__'

/**
 * Effective configuration the Host pushes to the page.
 *
 * Every field is the value the Host actually resolved from `cordis.patch.yml`
 * plus schema defaults, so the settings page can show what this install runs
 * with instead of repeating default literals in the UI. Adding a field here is
 * backward compatible: the Client reads each key defensively and falls back to
 * its own default when the Host predates the key.
 */
export interface ClientEffectiveConfig {
  /** Slot order of the row-action status button. */
  readonly rowActionOrder: number
  /** Slot order of the row-menu status item. */
  readonly menuItemOrder: number
  /** Whether event-driven inference writes automatic marks. */
  readonly autoInfer: boolean
  /** Whether the fallback net marks otherwise-blank sessions. */
  readonly autoFallback: boolean
  /** Whether a normally completed turn falls back to `awaiting-answer`. */
  readonly turnEndAwaitingAnswer: boolean
  /** Maximum note length the Host accepts, in characters. */
  readonly maxNoteLength: number
  /** Age at which an automatic mark is discarded, in ms; `0` disables expiry. */
  readonly autoExpireMs: number
  /** Browser re-read cadence for the mark list, in ms. */
  readonly refreshIntervalMs: number
  /** Age at which a system observation renders as outdated, in ms; `0` never. */
  readonly observationTtlMs: number
}

/**
 * Default upper bound of the per-session title cache on the Host. Beyond this
 * many distinct sessions the map would keep growing with every new session id
 * for the whole process lifetime; the oldest entries are dropped on insert.
 */
export const TITLE_CACHE_MAX_ENTRIES = 4096

/**
 * TTL of the overview's in-memory snapshots (persisted headers, the
 * cross-corpus session list) in ms. The board tolerates ten seconds of
 * staleness, which is what turns the per-poll full corpus scan into at most
 * one scan per window.
 */
export const OVERVIEW_CACHE_TTL_MS = 10_000

/**
 * Random offset added to `OVERVIEW_CACHE_TTL_MS` when a snapshot is written.
 * Jitter keeps the windows of several pollers and cache entries from expiring
 * on the same tick, so their refresh scans do not pile into one burst.
 */
export const OVERVIEW_CACHE_TTL_JITTER_MS = 2000

/**
 * Derive a stable revision from one durable row.
 *
 * The Host sorts every mark by session id and serializes this tuple, so the same
 * stored data yields the same revision after a Host restart. A module-level
 * counter would reset on restart and leave browsers permanently stuck on 304.
 * Every mutable field participates, so a note or source change cannot be
 * mistaken for an unchanged snapshot. The observation fields participate too:
 * they change without touching the explicit layer, and a revision that ignored
 * them would leave an already-open browser panel showing a frozen observation.
 */
export function markRevisionPart(row: MarkRecord): string {
  return JSON.stringify([
    row.sessionId,
    row.status,
    row.insertedAtMs,
    row.seq,
    row.source,
    row.subjectId,
    row.autoReason,
    row.note,
    row.observedStatus,
    row.observedEvent,
    row.observedAtMs,
  ])
}

/**
 * Derive the revision of a complete snapshot of marks.
 *
 * Rows are sorted by session id so the result does not depend on storage
 * iteration order. An empty snapshot has the fixed revision `""`.
 *
 * The rows are folded into a 64-bit digest instead of being concatenated: the
 * browser sends this value back as `?since=`, and a full snapshot text would put
 * thousands of characters into the request URL and into every "unchanged"
 * response. Two independent FNV-1a passes keep this module free of `node:crypto`
 * so the Browser half can import it.
 */
export function marksRevision(marks: readonly MarkRecord[]): string {
  if (marks.length === 0) return ''
  const sorted = [...marks].sort((a, b) => a.sessionId.localeCompare(b.sessionId))
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (const row of sorted) {
    const part = markRevisionPart(row)
    for (let i = 0; i < part.length; i++) {
      const code = part.charCodeAt(i)
      h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0
      h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b) >>> 0
    }
    // A separator keeps ["ab","c"] from hashing like ["a","bc"].
    h1 = Math.imul(h1 ^ 0x1f, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ 0x1f, 0x85ebca6b) >>> 0
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

/**
 * Derive the revision of one overview payload.
 *
 * The caller serializes the payload ({groups, totalMarked, unmarked}) into one
 * canonical JSON string — stable key order, group order fixed by
 * `STATUS_VALUES`, entries already sorted — so the same data yields the same
 * digest on every call and after a Host restart. The two independent FNV-1a
 * passes keep this module free of `node:crypto`, like {@link marksRevision}.
 *
 * @param payload - Canonical JSON text of the overview payload.
 * @returns Sixteen hex characters identifying the payload.
 */
export function overviewRevision(payload: string): string {
  if (payload.length === 0) return ''
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < payload.length; i++) {
    const code = payload.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b) >>> 0
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

/** One durable row. Mirrored by `MarkRecordSchema` in `./types.ts`. */
export interface MarkRecord {
  readonly version: typeof MARK_VERSION
  readonly insertedAtMs: number
  readonly seq: number
  readonly sessionId: string
  readonly status: StatusEnum
  readonly source: MarkSource
  readonly subjectId: string | null
  readonly autoReason: AutoReasonCode | null
  readonly note: string | null
  /**
   * Observation layer: the last state the Host saw in the event log, kept
   * beside the explicit mark instead of replacing it. `null` on rows written
   * before the layer existed and on sessions nothing has observed yet.
   */
  readonly observedStatus: StatusEnum | null
  readonly observedEvent: ObservedEvent | null
  /** When the observation was taken, ms since epoch; `null` when there is none. */
  readonly observedAtMs: number | null
}

/** Request body for the set action of the POST exact route and the `set_session_status` tool. */
export interface SetMarkBody {
  readonly action: 'set'
  readonly sessionId: string
  readonly status: StatusEnum
  readonly source: ExplicitSource
  readonly note: string | null
  readonly subjectId: string | null
}

/** Request body for the clear action of the POST exact route. */
export interface ClearMarkBody {
  readonly action: 'clear'
  readonly sessionId: string
}

/** Response returned by `GET /api/session-status-marker.state`. */
export interface MarkSnapshot {
  readonly sessionId: string
  readonly mark: MarkRecord | null
}

/** Response returned by `GET /api/session-status-marker.list`. */
export interface AllMarksResponse {
  readonly marks: readonly MarkRecord[]
  /** How often the Browser should re-read this route, from the Host config. */
  readonly refreshIntervalMs: number
  /**
   * Stable fingerprint of the full mark snapshot, derived only from its rows.
   * Absent on an `unchanged` response: the client sent this revision as
   * `?since=` and already holds it, so echoing it would only repeat bytes.
   */
  readonly revision?: string
  /** True when `revision` equals the client's last read, so `marks` is empty and subscribers must not repaint. */
  readonly unchanged: boolean
}

/** One session row inside a status group, enriched with its display title. */
export interface OverviewEntry {
  readonly sessionId: string
  /** Session display title; `null` when the session has none. */
  readonly title: string | null
  readonly status: StatusEnum
  readonly note: string | null
  readonly source: MarkSource
  readonly autoReason: AutoReasonCode | null
  /** Last modification time of the mark, ms since epoch. */
  readonly updatedAtMs: number
  /**
   * Observation layer, optional so an older client that does not read these
   * keys still parses the overview response.
   */
  readonly observedStatus?: StatusEnum | null
  readonly observedEvent?: ObservedEvent | null
  readonly observedAtMs?: number | null
}

/** All marked sessions grouped by status; only non-empty groups are present. */
export interface StatusGroup {
  readonly status: StatusEnum
  readonly count: number
  /** Group members, `updatedAtMs` descending. */
  readonly entries: readonly OverviewEntry[]
}

/**
 * One session that carries no mark yet. The board lists a bounded slice of
 * these so a session nobody has classified can still be marked from the
 * overview page instead of only from its sidebar row.
 */
export interface UnmarkedEntry {
  readonly sessionId: string
  /** Session display title; `null` when the session has none. */
  readonly title: string | null
  /** Last activity time of the session, ms since epoch. */
  readonly updatedAtMs: number
}

/** Sessions without a mark, newest first and capped by the Host. */
export interface UnmarkedSessions {
  /** Total number of unmarked sessions, even when `entries` is truncated. */
  readonly count: number
  /** Newest unmarked sessions, at most {@link DEFAULT_UNMARKED_LIMIT}. */
  readonly entries: readonly UnmarkedEntry[]
}

/** Response returned by `GET /api/session-status-marker.overview`. */
export interface OverviewResponse {
  /** Non-empty status groups in `STATUS_VALUES` order. */
  readonly groups: readonly StatusGroup[]
  /** Number of marked sessions across all groups. */
  readonly totalMarked: number
  /** Sessions that still have no mark, so the board can offer them for marking. */
  readonly unmarked: UnmarkedSessions
  /** How often the Browser should re-read this route, from the Host config. */
  readonly refreshIntervalMs: number
  /**
   * Stable digest of `{groups, totalMarked, unmarked}`, derived only from the
   * payload itself. Both fields are absent from `unchanged` responses (the
   * client already holds them) and optional overall, so older clients that
   * never send `?since=` keep working unchanged.
   */
  readonly revision?: string
  /** True when the payload matches the client's `?since=` revision; then `groups`, `totalMarked` and `unmarked` are absent and the client must not repaint. */
  readonly unchanged?: boolean
}

/** Success response for mutation routes. */
export interface MutationOk {
  readonly ok: true
  readonly sessionId: string
  readonly mark: MarkRecord | null
  readonly deleted?: boolean
}

/** Failure response for mutation routes; `code` is a stable machine-readable token. */
export interface MutationError {
  readonly ok: false
  readonly code: 'invalid-json' | 'invalid-body' | 'unsupported-action'
  readonly message: string
}

/**
 * Glyph ids drawn from the official DSH icon set (`ICON_ARTWORK` keys).
 *
 * The union is the contract between {@link StatusMeta.icon} and the Browser
 * bundle's `ICONS` table: a status naming a glyph the table does not carry is a
 * compile error rather than a badge that silently renders nothing.
 */
export type MarkIconKey =
  | 'checklist-outline'
  | 'check-circle-fill'
  | 'stop-fill'
  | 'warning-triangle-outline'
  | 'browse-outline'
  | 'agent-preset-outline'
  | 'pause-outline'
  | 'like-outline'

/** Human-facing metadata for each status, used by the Browser badge + hover card. */
export interface StatusMeta {
  /** Glyph id from the official DSH icon set (`ICON_ARTWORK` keys). */
  readonly icon: MarkIconKey
  /** Theme token carrying the status color (`--dsw-alias-state-*-primary`). */
  readonly tone: string
  /**
   * Color token for the hover card status icon.
   *
   * The hover card's host surface is repainted with the DSH theme aliases by
   * the client stylesheet (`:has([data-status-slot])` overrides the host card's
   * hard-coded dark surface and light text lines), so the card follows light
   * and dark like the rest of the UI. The icon therefore uses the same
   * theme-aware state token as the badge. Keeping `hoverTone` distinct from
   * `tone` leaves room for a future surface with different contrast needs.
   */
  readonly hoverTone: string
  /** Localization key for the status label (see `./client/locales.ts`). */
  readonly labelKey: StatusLabelKey
}

/** Template-literal key union for status labels; assignable to the locale key union. */
export type StatusLabelKey = `status.${StatusEnum}`

/** Per-status presentation metadata, shared by the Browser UI. */
export const STATUS_META: Readonly<Record<StatusEnum, StatusMeta>> = {
  todo: { icon: 'checklist-outline', tone: 'var(--dsw-alias-state-business-primary)', hoverTone: 'var(--dsw-alias-state-business-primary)', labelKey: 'status.todo' },
  done: { icon: 'check-circle-fill', tone: 'var(--dsw-alias-state-success-primary)', hoverTone: 'var(--dsw-alias-state-success-primary)', labelKey: 'status.done' },
  stopped: { icon: 'stop-fill', tone: 'var(--dsw-alias-state-error-primary)', hoverTone: 'var(--dsw-alias-state-error-primary)', labelKey: 'status.stopped' },
  blocked: { icon: 'warning-triangle-outline', tone: 'var(--dsw-alias-state-warn-primary)', hoverTone: 'var(--dsw-alias-state-warn-primary)', labelKey: 'status.blocked' },
  review: { icon: 'browse-outline', tone: 'var(--dsw-alias-state-business-primary)', hoverTone: 'var(--dsw-alias-state-business-primary)', labelKey: 'status.review' },
  'pending-subagent': { icon: 'agent-preset-outline', tone: 'var(--dsw-alias-state-success-primary)', hoverTone: 'var(--dsw-alias-state-success-primary)', labelKey: 'status.pending-subagent' },
  'awaiting-answer': { icon: 'pause-outline', tone: 'var(--dsw-alias-label-secondary)', hoverTone: 'var(--dsw-alias-label-secondary)', labelKey: 'status.awaiting-answer' },
  feedback: { icon: 'like-outline', tone: 'var(--dsw-alias-state-done-primary)', hoverTone: 'var(--dsw-alias-state-done-primary)', labelKey: 'status.feedback' },
}

/** Exact-route absolute paths (Host registration). */
export const MARKER_STATE_PATH = '/api/session-status-marker.state'
export const MARKER_LIST_PATH = '/api/session-status-marker.list'
export const MARKER_MUTATE_PATH = '/api/session-status-marker.mutate'
export const MARKER_OVERVIEW_PATH = '/api/session-status-marker.overview'

/** Exact-route document-relative paths (Browser `fetch`). */
export const MARKER_STATE_ROUTE = MARKER_STATE_PATH.slice(1)
export const MARKER_LIST_ROUTE = MARKER_LIST_PATH.slice(1)
export const MARKER_MUTATE_ROUTE = MARKER_MUTATE_PATH.slice(1)
export const MARKER_OVERVIEW_ROUTE = MARKER_OVERVIEW_PATH.slice(1)

/**
 * Exact route for the editable configuration form. Reads the nine schema fields
 * with their live values, defaults, bounds and locale keys; writes one field at
 * a time through the Host's official profile editor.
 */
export const MARKER_CONFIG_PATH = '/api/session-status-marker.config'

/** Exact-route document-relative path (Browser `fetch`) for the configuration form. */
export const MARKER_CONFIG_ROUTE = MARKER_CONFIG_PATH.slice(1)

/**
 * Editable configuration keys in the order the settings form displays them.
 * The same list is the write whitelist: a key outside it is never persisted.
 */
export const CONFIG_FIELD_KEYS = [
  'rowActionOrder',
  'menuItemOrder',
  'autoInfer',
  'autoFallback',
  'turnEndAwaitingAnswer',
  'maxNoteLength',
  'autoExpireMs',
  'refreshIntervalMs',
  'observationTtlMs',
] as const

/** Union of the nine editable configuration keys. */
export type ConfigFieldKey = (typeof CONFIG_FIELD_KEYS)[number]

/** Value type the settings form edits for one field. */
export type ConfigFieldType = 'boolean' | 'number'

/** Locale key carrying the human-readable meaning of one field. */
export type ConfigDescriptionKey = `config.desc.${ConfigFieldKey}`

/** One editable field's live value, metadata and validation floor. */
export interface ConfigFieldDescriptor {
  /** Schema key, also the `key` value accepted by the POST route. */
  readonly key: ConfigFieldKey
  /** Editor control type; numeric fields render a numeric input, flags a switch. */
  readonly type: ConfigFieldType
  /** Whether the schema requires the field, in which case it has no default. */
  readonly required: boolean
  /** Schema default, or `null` for a required field with no default. */
  readonly default: boolean | number | null
  /** Inclusive lower bound for numeric fields, or `null` for boolean fields. */
  readonly min: number | null
  /** Value the running Host actually uses, after schema defaults are applied. */
  readonly current: boolean | number
  /** Whether the profile sets this key explicitly instead of taking a default. */
  readonly explicit: boolean
  /** Typed locale key for the field's meaning and, where relevant, its units. */
  readonly descriptionKey: ConfigDescriptionKey
}

/** Response returned by `GET /api/session-status-marker.config`. */
export interface ConfigSnapshotResponse {
  /** All nine fields, in {@link CONFIG_FIELD_KEYS} order. */
  readonly fields: readonly ConfigFieldDescriptor[]
}

/** Request body accepted by `POST /api/session-status-marker.config`. */
export interface ConfigWriteBody {
  /** One key from {@link CONFIG_FIELD_KEYS}. */
  readonly key: ConfigFieldKey
  /** Value of the type declared by that field's descriptor. */
  readonly value: boolean | number
}

/** Success response for a configuration write. */
export interface ConfigWriteOk {
  readonly ok: true
  readonly key: ConfigFieldKey
  readonly value: boolean | number
}

/** Stable failure codes shared by the configuration read and write routes. */
export type ConfigErrorCode =
  | 'invalid-json'
  | 'invalid-body'
  | 'invalid-key'
  | 'invalid-value'
  | 'editor-unavailable'
  | 'editor-rejected'

/** Failure response for a configuration read or write. */
export interface ConfigErrorResponse {
  readonly ok: false
  readonly code: ConfigErrorCode
  /** Human-readable reason from this Host or from the profile editor. */
  readonly message: string
}
