/** @module Host-only helpers for the editable configuration route.
 *
 * The profile editor is an optional Host service. This module never opens or
 * rewrites `cordis.patch.yml` itself: it resolves the official `configEditor`
 * service, validates one field locally, and hands a replacement config to
 * `edit` together with the running plugin's Loader entry.
 */

import type { Context } from '@deepseek-ai/cordis'
import {
  DEFAULT_AUTO_EXPIRE_MS,
  DEFAULT_MENU_ITEM_ORDER,
  DEFAULT_OBSERVATION_TTL_MS,
  DEFAULT_REFRESH_INTERVAL_MS,
  DEFAULT_ROW_ACTION_ORDER,
  type ConfigDescriptionKey,
  type ConfigFieldDescriptor,
  type ConfigFieldKey,
  type ConfigFieldType,
  type ConfigSnapshotResponse,
} from './contracts.js'

/** The nine values held by the service config, structurally matched here. */
export interface ConfigValues {
  /** Whether event-driven inference writes automatic marks. */
  readonly autoInfer: boolean
  /** Maximum characters accepted in a note. */
  readonly maxNoteLength: number
  /** Age at which an automatic mark is discarded, in ms. */
  readonly autoExpireMs: number
  /** Browser re-read cadence for the mark list, in ms. */
  readonly refreshIntervalMs: number
  /** Order of the row-action status button. */
  readonly rowActionOrder: number
  /** Order of the row-menu status item. */
  readonly menuItemOrder: number
  /** Whether a normally completed turn falls back to `awaiting-answer`. */
  readonly turnEndAwaitingAnswer: boolean
  /** Whether the fallback net marks otherwise-blank sessions. */
  readonly autoFallback: boolean
  /** Age at which a system observation renders as outdated, in ms. */
  readonly observationTtlMs: number
}

/** Static metadata the settings form needs before it has any live values. */
export interface ConfigFieldSpec {
  /** Schema key and the POST whitelist entry. */
  readonly key: ConfigFieldKey
  /** Type accepted from the form and checked before a write. */
  readonly type: ConfigFieldType
  /** Whether the schema has no default and demands an explicit value. */
  readonly required: boolean
  /** Schema default, or `null` for a required field. */
  readonly default: boolean | number | null
  /** Inclusive lower bound for numbers, or `null` for booleans. */
  readonly min: number | null
}

/** The nine editable fields in settings-form order, with schema defaults and floors. */
export const CONFIG_FIELD_SPECS: readonly ConfigFieldSpec[] = [
  { key: 'rowActionOrder', type: 'number', required: false, default: DEFAULT_ROW_ACTION_ORDER, min: 0 },
  { key: 'menuItemOrder', type: 'number', required: false, default: DEFAULT_MENU_ITEM_ORDER, min: 0 },
  { key: 'autoInfer', type: 'boolean', required: true, default: null, min: null },
  { key: 'autoFallback', type: 'boolean', required: false, default: true, min: null },
  { key: 'turnEndAwaitingAnswer', type: 'boolean', required: false, default: false, min: null },
  { key: 'maxNoteLength', type: 'number', required: true, default: null, min: 1 },
  { key: 'autoExpireMs', type: 'number', required: false, default: DEFAULT_AUTO_EXPIRE_MS, min: 0 },
  { key: 'refreshIntervalMs', type: 'number', required: false, default: DEFAULT_REFRESH_INTERVAL_MS, min: 250 },
  { key: 'observationTtlMs', type: 'number', required: false, default: DEFAULT_OBSERVATION_TTL_MS, min: 0 },
]

/** Structural slice of the official `configEditor` service used by this plugin. */
export interface ConfigEditorLike {
  /**
   * Validate and persist a replacement config for one Loader entry.
   * @param entry the Loader entry that owns this plugin.
   * @param update builds the candidate from the entry's current config.
   */
  edit(
    entry: Record<string, unknown>,
    update: (current: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<void>
}

/** Whether an unknown value offers the `configEditor.edit` method. */
function isConfigEditor(value: unknown): value is ConfigEditorLike {
  if (!isRecord(value)) return false
  const edit: unknown = value.edit
  return typeof edit === 'function'
}

/** Whether a value is a plain data object usable as a config or Loader entry. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Empty explicit-key set shared by Hosts without a readable profile entry. */
const NO_EXPLICIT_KEYS: ReadonlySet<string> = new Set<string>()

/**
 * Resolve the optional official configuration editor through reflection.
 * A Host that does not mount it keeps the plugin loadable; callers report 503.
 *
 * @param ctx the plugin's Cordis context.
 * @returns the editor service, or `undefined` when absent or unusable.
 */
export function configEditorOf(ctx: Context): ConfigEditorLike | undefined {
  let candidate: unknown
  try {
    candidate = ctx.reflect.get('configEditor')
  } catch {
    return undefined
  }
  return isConfigEditor(candidate) ? candidate : undefined
}

/**
 * Read the Loader entry that owns this plugin, passed unchanged to `edit`.
 *
 * @param ctx the plugin's Cordis context.
 * @returns the entry object, or `undefined` on Hosts with no editable entry.
 */
export function profileEntryOf(ctx: Context): Record<string, unknown> | undefined {
  try {
    const fiber: unknown = ctx.fiber
    if (!isRecord(fiber)) return undefined
    const entry: unknown = Reflect.get(fiber, 'entry')
    return isRecord(entry) ? entry : undefined
  } catch {
    return undefined
  }
}

/**
 * Read keys the profile sets explicitly, so the form can distinguish a user
 * value from a schema default without parsing the patch file.
 *
 * @param ctx the plugin's Cordis context.
 * @returns keys present in the fiber's raw plugin input.
 */
export function explicitConfigKeys(ctx: Context): ReadonlySet<string> {
  try {
    const fiber: unknown = ctx.fiber
    if (!isRecord(fiber)) return NO_EXPLICIT_KEYS
    const raw: unknown = Reflect.get(fiber, 'rawConfig')
    return isRecord(raw) ? new Set(Object.keys(raw)) : NO_EXPLICIT_KEYS
  } catch {
    return NO_EXPLICIT_KEYS
  }
}

/**
 * Look up one editable field's static metadata.
 *
 * @param key candidate key from a write request.
 * @returns the matching spec, or `undefined` when the key is not whitelisted.
 */
export function configFieldSpec(key: string): ConfigFieldSpec | undefined {
  return CONFIG_FIELD_SPECS.find((spec) => spec.key === key)
}

/** Outcome of checking one value before it reaches the profile editor. */
export type ConfigValueCheck =
  | { readonly ok: true; readonly value: boolean | number }
  | { readonly ok: false; readonly message: string }

/**
 * Check a value against a field's type and lower bound. Invalid values never
 * reach `edit`, so a bad form submission cannot disturb a valid profile.
 *
 * @param spec metadata of the field being written.
 * @param value untrusted value from the request body.
 * @returns the accepted value or a readable rejection reason.
 */
export function checkConfigValue(spec: ConfigFieldSpec, value: unknown): ConfigValueCheck {
  if (spec.type === 'boolean') {
    if (typeof value !== 'boolean') return { ok: false, message: `${spec.key} must be a boolean` }
    return { ok: true, value }
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return { ok: false, message: `${spec.key} must be an integer` }
  }
  if (spec.min !== null && value < spec.min) {
    return { ok: false, message: `${spec.key} must be >= ${spec.min}` }
  }
  return { ok: true, value }
}

/**
 * Build the GET payload from the running config and the profile's explicit keys.
 *
 * @param config effective service config, with schema defaults already applied.
 * @param explicitKeys keys present in the profile's raw config.
 * @returns one descriptor per editable field, in settings-form order.
 */
export function configSnapshot(config: ConfigValues, explicitKeys: ReadonlySet<string>): ConfigSnapshotResponse {
  const fields: ConfigFieldDescriptor[] = CONFIG_FIELD_SPECS.map((spec) => ({
    key: spec.key,
    type: spec.type,
    required: spec.required,
    default: spec.default,
    min: spec.min,
    current: config[spec.key],
    explicit: explicitKeys.has(spec.key),
    descriptionKey: `config.desc.${spec.key}` satisfies ConfigDescriptionKey,
  }))
  return { fields }
}
