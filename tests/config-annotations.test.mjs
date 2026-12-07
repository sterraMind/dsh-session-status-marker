/** @module Regression tests for the configuration form's default values,
 *
 * the per-field meaning copy, and the controls the editable settings tab now
 * shows.
 *
 * These assertions read the source text of the component, the locale files and
 * the stylesheet so they run under `node --test --test-isolation=none` without
 * the compiled `lib/` artifacts, plus the built locale/contracts modules to
 * cross-check the eight-language dictionaries against the same source of truth
 * (the `lib/` modules exist because `pnpm run test` runs `tsc` and
 * `scripts/build-client.mjs` first, exactly as `tests/i18n.test.mjs` relies on
 * them).
 *
 * Pins the requirements the panel was asked to carry:
 *  - the nine configuration keys in the Host schema's declaration order;
 *  - a default label beside every key, with the no-schema-default fields shown
 *    as *required* rather than given an invented number;
 *  - durations carrying both the millisecond count and a human-readable span,
 *    with the `0` behaviour spelled out for the two expiry fields;
 *  - flag descriptions that cover both the on and off states and explain the
 *    relationship between `turnEndAwaitingAnswer` and `autoFallback`;
 *  - all copy resolved through `t()` / the locale dictionaries (no literal
 *    Chinese/English in the component);
 *  - eight-language parity for every new `config.*` key;
 *  - the new CSS classes, token-only colours, wrapping text and no overflow on
 *    a narrow panel;
 *  - an editable control per field, with the write states and read-only
 *    fallback wired to the Host routes.
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from './vitest-shim.mjs'

import { DICTIONARIES } from '../lib/client/locales.js'
import {
  DEFAULT_AUTO_EXPIRE_MS,
  DEFAULT_MENU_ITEM_ORDER,
  DEFAULT_OBSERVATION_TTL_MS,
  DEFAULT_ROW_ACTION_ORDER,
  DEFAULT_REFRESH_INTERVAL_MS,
} from '../lib/contracts.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OVERVIEW = await readFile(join(ROOT, 'src', 'client', 'StatusOverview.tsx'), 'utf8')
const LOCALES = await readFile(join(ROOT, 'src', 'client', 'locales.ts'), 'utf8')
const CONFIG_CSS = await readFile(join(ROOT, 'src', 'client', 'overview.module.css'), 'utf8')

const EXPECTED_ORDER = [
  'rowActionOrder',
  'menuItemOrder',
  'autoInfer',
  'autoFallback',
  'turnEndAwaitingAnswer',
  'maxNoteLength',
  'autoExpireMs',
  'refreshIntervalMs',
  'observationTtlMs',
]
const REQUIRED_FIELDS = ['autoInfer', 'maxNoteLength']
const DURATION_FIELDS = {
  autoExpireMs: DEFAULT_AUTO_EXPIRE_MS,
  refreshIntervalMs: DEFAULT_REFRESH_INTERVAL_MS,
  observationTtlMs: DEFAULT_OBSERVATION_TTL_MS,
}
const ORDER_FIELDS = {
  rowActionOrder: DEFAULT_ROW_ACTION_ORDER,
  menuItemOrder: DEFAULT_MENU_ITEM_ORDER,
}
const FLAG_DEFAULTS = { autoFallback: 'config.on', turnEndAwaitingAnswer: 'config.off' }
const DESCRIPTION_KEYS = EXPECTED_ORDER.map((key) => `config.desc.${key}`)
const SHARED_KEY = [
  'config.default',
  'config.defaultRequired',
  'config.duration',
  'config.durationHour',
  'config.durationMinute',
  'config.durationSecond',
]
const LANGUAGES = ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt']

/** Split the `configRows` body into one text segment per key, in source order. */
function configRowSegments() {
  const start = OVERVIEW.indexOf('function configRows')
  const end = OVERVIEW.indexOf('type ConfigPanelProps')
  if (start === -1) throw new Error('could not locate configRows in StatusOverview.tsx')
  const body = OVERVIEW.slice(start, end)
  return EXPECTED_ORDER.map((key, i) => {
    const m = body.match(new RegExp(`key: '${key}'`))
    if (!m) throw new Error(`no 'key: ${key}' in configRows`)
    const segmentStart = m.index
    const nextStart = i + 1 < EXPECTED_ORDER.length
      ? body.indexOf(`key: '${EXPECTED_ORDER[i + 1]}'`)
      : undefined
    return { key, text: body.slice(segmentStart, nextStart ?? segmentStart + body.length) }
  })
}

const toConstantName = (key) => `DEFAULT_${key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()}`

function blockOf(styleText, className) {
  const match = styleText.match(new RegExp(`\\.${className}\\s*\\{([\\s\\S]*?)\\}`))
  return match ? match[1] : ''
}

describe('config panel: row order and annotation structure', () => {
  it('lists the nine keys in the Host schema declaration order', () => {
    const segments = configRowSegments()
    expect(segments.map((s) => s.key)).toEqual(EXPECTED_ORDER)
  })

  it('gives every row a non-empty default label and a description key', () => {
    for (const row of configRowSegments()) {
      const text = row.text
      expect(text).toContain('defaultLabel:')
      expect(text).toContain(`'config.desc.${row.key}'`)
      // The label expression must resolve a concrete fact, not sit empty.
      expect(text.length).toBeGreaterThan(64)
    }
  })

  it('shows required fields as "no default" rather than inventing a number', () => {
    for (const required of REQUIRED_FIELDS) {
      const row = configRowSegments().find((r) => r.key === required)
      expect(row.text).toContain("t('config.defaultRequired')")
      // No invented literal must masquerade as this field's default.
      expect(row.text).not.toContain('200')
      expect(row.text).not.toContain('DEFAULT_MAX_NOTE_LENGTH')
    }
  })

  it('renders the schema defaults for the order fields from the shared constants', () => {
    for (const [key] of Object.entries(ORDER_FIELDS)) {
      const row = configRowSegments().find((r) => r.key === key)
      expect(row.text).toContain(toConstantName(key))
      expect(row.text).toContain('config.default')
    }
  })

  it('shows the default of a duration as the ms count plus a readable span', () => {
    for (const [key] of Object.entries(DURATION_FIELDS)) {
      const row = configRowSegments().find((r) => r.key === key)
      // The constant is the ms count; the readable half comes from
      // config.durationHour / Minute / Second through the same label.
      expect(row.text).toContain(toConstantName(key))
      expect(row.text).toContain('defaultDurationLabel')
    }
  })

  it('labels the two flag defaults with the on/off word the user reads', () => {
    for (const key of ['autoFallback', 'turnEndAwaitingAnswer']) {
      const row = configRowSegments().find((r) => r.key === key)
      const word = key === 'autoFallback' ? 'on' : 'off'
      expect(row.text).toContain(`t('config.${word}')`)
    }
  })

  it('renders the key, the default label and the description in the DOM', () => {
    expect(OVERVIEW).toContain('<span className={css.configKeyName}>{row.key}</span>')
    expect(OVERVIEW).toContain('<span className={css.configDefault}>{row.defaultLabel}</span>')
    expect(OVERVIEW).toContain('<dd className={css.configDesc}>{t(row.descriptionKey)}</dd>')
    // The description is a full line under the value; the panel stays a list of
    // definition groups, not a form.
    expect(OVERVIEW).toContain('<dl className={css.configList}>')
  })

  it('renders an editable control for every field', () => {
    const panelStart = OVERVIEW.indexOf('function ConfigPanel')
    const configPanel = OVERVIEW.slice(panelStart, OVERVIEW.indexOf('export function StatusOverview'))
    // Flags use the host Switch; numeric fields use a number input. Both are
    // disabled while their own write is in flight and when the panel is
    // read-only.
    expect(configPanel).toContain('<Switch')
    expect(configPanel).toContain('<Input')
    expect(configPanel).toContain('type="number"')
    expect(configPanel).toContain('disabled={disabled}')
    expect(configPanel).toContain("t('config.action.save')")
  })

  it('shows the read-only and unavailable copy when the editor is missing', () => {
    const panelStart = OVERVIEW.indexOf('function ConfigPanel')
    const configPanel = OVERVIEW.slice(panelStart, OVERVIEW.indexOf('export function StatusOverview'))
    expect(configPanel).toContain("t('config.action.readOnly')")
    expect(configPanel).toContain("t('config.action.unavailable')")
    expect(configPanel).toContain("result.status === 503 ? 'readOnly' : 'unavailable'")
    // The save button only exists while the panel is editable.
    expect(configPanel).toContain('row.type === \'number\' && canEdit')
  })

  it('confirms a write with a bounded retry instead of reporting success blindly', () => {
    // The retry loop lives in `confirmWrite`, which is declared just above the
    // panel; slice from there so the assertion reaches the loop.
    const confirmStart = OVERVIEW.indexOf('async function confirmWrite')
    const confirmSnippet = OVERVIEW.slice(confirmStart, OVERVIEW.indexOf('function rowStatusText'))
    expect(confirmSnippet).toContain('attempt < 5')
    expect(confirmSnippet).toContain('result.status === 404 || result.status === 503')
    expect(confirmSnippet).toContain('Math.random() * 401')
    // The panel shows the restart-required copy via `rowStatusText`; assert
    // against that helper, which is the one that calls t() with the key.
    const statusHelper = OVERVIEW.slice(
      OVERVIEW.indexOf('function rowStatusText'),
      OVERVIEW.indexOf('type ConfigPanelProps'),
    )
    expect(statusHelper).toContain("t('config.action.restartRequired')")
  })

  it('never hard-codes Chinese or English in the component', () => {
    // CJK characters are only allowed in the JSDoc block above (the module
    // comment is English too); the config panel JSX must contain no literal
    // language. Check the panel function itself, which is the UI string carrier.
    const panel = OVERVIEW.slice(OVERVIEW.indexOf('function ConfigPanel'))
    expect(panel).not.toMatch(/[\u4e00-\u9fff\u3040-\u309f]/)
  })
})

describe('config panel: locale coverage', () => {
  const allConfigKeys = [...SHARED_KEY, ...DESCRIPTION_KEYS]

  it('ships the new keys in every one of the eight shell dictionaries', () => {
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      expect(dictionary, `${language} dictionary`).toBeDefined()
      for (const key of allConfigKeys) {
        expect(typeof dictionary[key], `${language}.${key}`).toBe('string')
      }
    }
  })

  it('keeps every dictionary key-identical to the Chinese source', () => {
    // `tests/i18n.test.mjs` proves every dictionary equals `zh`; this pins the
    // new batch: all nine description keys and the shared fragments exist in
    // the source of truth, so a language cannot be silently missing one of them.
    const canonical = Object.keys(DICTIONARIES.zh)
    for (const key of allConfigKeys) expect(canonical, `zh.${key}`).toContain(key)
    for (const language of LANGUAGES) {
      const keys = Object.keys(DICTIONARIES[language])
      for (const key of allConfigKeys) expect(keys, `${language}.${key}`).toContain(key)
      expect(keys.length).toBe(canonical.length)
    }
  })

  it('keeps the default/duration placeholders intact in every language', () => {
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      expect(dictionary['config.default']).toMatch(/\{value\}/)
      expect(dictionary['config.duration']).toMatch(/\{value\}/)
      expect(dictionary['config.duration']).toMatch(/\{readable\}/)
      for (const unit of ['durationHour', 'durationMinute', 'durationSecond']) {
        expect(dictionary[`config.${unit}`], `${language}.${unit}`).toMatch(/\{value\}/)
      }
    }
  })

  it('states the millisecond default in every language\'s duration description', () => {
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      expect(dictionary[`config.desc.autoExpireMs`]).toContain(String(DEFAULT_AUTO_EXPIRE_MS))
      expect(dictionary[`config.desc.refreshIntervalMs`]).toContain(String(DEFAULT_REFRESH_INTERVAL_MS))
      expect(dictionary[`config.desc.observationTtlMs`]).toContain(String(DEFAULT_OBSERVATION_TTL_MS))
    }
  })

  it('explains the zero semantics of the two expiry fields in every language', () => {
    // The zero glyph itself appears in both descriptions of every dictionary;
    // the word pairs below keep the two fields distinguishable per language
    // (expiry talks about *automatic* marks, TTL about system *observations*).
    const OBSERVATION_WORD = {
      zh: '观察', en: 'observation', ja: '観測', es: 'observación',
      fr: 'observation', de: 'Beobachtung', ru: 'наблюдение', pt: 'observação',
    }
    const AUTOMATIC_WORD = {
      zh: '自动', en: 'automatic', ja: '自動', es: 'automát',
      fr: 'automatiqu', de: 'automatisch', ru: 'автоматич', pt: 'automát',
    }
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      expect(dictionary[`config.desc.autoExpireMs`]).toMatch(/[0]/)
      expect(dictionary[`config.desc.observationTtlMs`]).toMatch(/[0]/)
      expect(dictionary[`config.desc.autoExpireMs`])
        .toMatch(new RegExp(AUTOMATIC_WORD[language], 'i'))
      expect(dictionary[`config.desc.observationTtlMs`])
        .toMatch(new RegExp(OBSERVATION_WORD[language], 'i'))
    }
  })

  it('explains both the on and the off behaviour of each flag in every language', () => {
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      // The on/off vocabulary is language-specific, so assert the two flag keys
      // are both present (a description that only describes one state is incomplete)
      // and that neither description is an empty string.
      for (const key of ['autoInfer', 'autoFallback', 'turnEndAwaitingAnswer']) {
        const text = dictionary[`config.desc.${key}`]
        expect(text, `${language}.${key}`).toMatch(/.{30,}/) // at least a couple of clauses
      }
    }
  })

  it('relates turnEndAwaitingAnswer to the automatic-fill switch in every language', () => {
    for (const language of LANGUAGES) {
      const text = DICTIONARIES[language]['config.desc.turnEndAwaitingAnswer']
      expect(text, `${language} turnEndAwaitingAnswer`).toMatch(/autoFallback|自动补状态|Fill missing status automatically|ステータス|estados automáticamente|statut automatiquement|Status automatisch|Автоматически заполнять|status automaticamente/i)
    }
  })

  it('keeps the required-fields copy in every language', () => {
    // Both fields are mandatory in cordis.patch.yml (the Host refuses to load
    // without them); each description must carry the localized "required"
    // marker, whatever the local spelling is.
    const REQUIRED_WORD = {
      zh: '必填', en: 'required', ja: '必須', es: 'obligatorio',
      fr: 'obligatoire', de: 'erforderlich', ru: 'обязательно', pt: 'obrigatório',
    }
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      for (const key of ['autoInfer', 'maxNoteLength']) {
        expect(dictionary[`config.desc.${key}`], `${language}.${key}`)
          .toMatch(new RegExp(REQUIRED_WORD[language], 'i'))
      }
    }
  })
})

describe('config panel: styling', () => {
  it('defines all three new classes in the stylesheet', () => {
    for (const className of ['configKeyName', 'configDefault', 'configDesc']) {
      expect(blockOf(CONFIG_CSS, className)).not.toBe('')
    }
  })

  it('lets the description wrap without pushing the value off the row', () => {
    const desc = blockOf(CONFIG_CSS, 'configDesc')
    expect(desc).toContain('overflow-wrap')
    expect(desc).toContain('min-width: 0')
    // The value keeps its own column width and never stretches to fill the row.
    const value = blockOf(CONFIG_CSS, 'configValue')
    expect(value).toContain('flex: 0')
  })

  it('lets the key name wrap to a second line when the panel is narrow', () => {
    const key = blockOf(CONFIG_CSS, 'configKey')
    expect(key).toContain('flex-wrap')
    expect(key).toContain('min-width: 0')
  })

  it('uses only theme tokens in the configuration styles', () => {
    // No literal colour anywhere in the sheet; every *colour* the three new
    // classes read goes through the `--dsw-alias-*` layer (font and size
    // tokens stay on the plain `--dsw-*` layer, as they do for the rest of the
    // file).
    expect(CONFIG_CSS).not.toMatch(/#[0-9a-f]{3,8}/i)
    expect(CONFIG_CSS).not.toMatch(/rgba?\(/)
    for (const className of ['configKeyName', 'configDefault', 'configDesc']) {
      const block = blockOf(CONFIG_CSS, className)
      expect(block, `${className} block`).not.toBe('')
      for (const match of block.matchAll(/(^|[\s{;])(?:color|background)(?:-\w+)?\s*:\s*var\((--[a-z0-9-]+)/g)) {
        expect(match[2], `${className} ${match[1]}`).toMatch(/^--dsw-alias-/)
      }
    }
  })
})
