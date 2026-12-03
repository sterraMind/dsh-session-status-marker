/** @module Regression tests for the editable configuration form.
 *
 * The settings tab used to be a read-only key/value list. These assertions pin
 * the form contract that replaced it: one control per field, client-side
 * validation before the POST, the write/confirmation state machine, the
 * read-only fallback when the Host has no `configEditor`, and the localized
 * copy keys the form is allowed to use.
 *
 * The component is a React function, so the suite reads its source the same way
 * the neighbouring annotation tests do; the build step compiles the bundle
 * separately. This keeps the suite runnable under `node --test` without a DOM
 * harness or the esbuild service the Windows sandbox blocks.
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from './vitest-shim.mjs'

import { DICTIONARIES } from '../lib/client/locales.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OVERVIEW = await readFile(join(ROOT, 'src', 'client', 'StatusOverview.tsx'), 'utf8')
const CONFIG_CSS = await readFile(join(ROOT, 'src', 'client', 'overview.module.css'), 'utf8')

const PANEL_START = OVERVIEW.indexOf('function ConfigPanel')
const PANEL_END = OVERVIEW.indexOf('export function StatusOverview')
const PANEL = OVERVIEW.slice(PANEL_START, PANEL_END)
const VALIDATION = OVERVIEW.slice(OVERVIEW.indexOf('function checkDraft'), OVERVIEW.indexOf('type PanelMode'))
const CONFIRMATION = OVERVIEW.slice(OVERVIEW.indexOf('async function confirmWrite'), OVERVIEW.indexOf('function rowStatusText'))

const LANGUAGES = ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt']
const ACTION_KEYS = [
  'config.action.save',
  'config.action.saving',
  'config.action.saved',
  'config.action.saveFailed',
  'config.action.restartRequired',
  'config.action.readOnly',
  'config.action.unavailable',
]

function blockOf(styleText, className) {
  const match = styleText.match(new RegExp(`\\.${className}\\s*\\{([\\s\\S]*?)\\}`))
  return match ? match[1] : ''
}

describe('config form: editable controls', () => {
  it('renders a switch for flags and a number input for numeric fields', () => {
    expect(PANEL).toContain('<Switch')
    expect(PANEL).toContain('checked={typeof row.current === \'boolean\' ? row.current : false}')
    expect(PANEL).toContain('<Input')
    expect(PANEL).toContain('type="number"')
    expect(PANEL).toContain('step={1}')
    expect(PANEL).toContain('min={row.min ?? undefined}')
  })

  it('disables the row control while that row is saving or the panel is read-only', () => {
    expect(PANEL).toContain("const anySaving = Object.values(rowStates).some((state) => state === 'saving')")
    expect(PANEL).toContain('const disabled = !canEdit || anySaving')
    expect(PANEL).toContain('disabled={disabled}')
    // The read-only path disables the same controls through `canEdit`.
    expect(PANEL).not.toContain("const disabled = !canEdit || state === 'saving'")
    // The save button exists only for numeric rows and only while editable.
    expect(PANEL).toContain('row.type === \'number\' && canEdit')
  })

  it('serializes writes by disabling every row while any row is in flight', () => {
    // A per-row `state === 'saving'` check would let a second field POST while
    // the first write is still being confirmed after the plugin restarts.
    expect(PANEL).toContain("const anySaving = Object.values(rowStates).some((state) => state === 'saving')")
    expect(PANEL).toContain('const disabled = !canEdit || anySaving')
  })

  it('shows the key, default label, current value and localized description', () => {
    expect(PANEL).toContain('<span className={css.configKeyName}>{row.key}</span>')
    expect(PANEL).toContain('<span className={css.configDefault}>{row.defaultLabel}</span>')
    expect(PANEL).toContain('<dd className={css.configValue}>{row.value ?? \'—\'}</dd>')
    expect(PANEL).toContain('<dd className={css.configDesc}>{t(row.descriptionKey)}</dd>')
  })

  it('does not use the native title attribute for its hints', () => {
    expect(PANEL).not.toMatch(/\btitle=/)
  })
})

describe('config form: client validation before the POST', () => {
  it('accepts only integer drafts and applies the field floor', () => {
    expect(VALIDATION).toContain('/^\\d+$/')
    expect(VALIDATION).toContain('Number.isSafeInteger(value)')
    expect(VALIDATION).toContain('row.min !== null && value < row.min')
  })

  it('covers the required floors declared by the Host schema', () => {
    // maxNoteLength >= 1, refreshIntervalMs >= 250, and the four >= 0 fields.
    expect(OVERVIEW).toContain("key: 'maxNoteLength'")
    expect(OVERVIEW).toMatch(/key: 'maxNoteLength',[\s\S]*?min: 1,/)
    expect(OVERVIEW).toMatch(/key: 'refreshIntervalMs',[\s\S]*?min: 250,/)
    for (const key of ['rowActionOrder', 'menuItemOrder', 'autoExpireMs', 'observationTtlMs']) {
      expect(OVERVIEW).toMatch(new RegExp(`key: '${key}',[\\s\\S]*?min: 0,`))
    }
  })

  it('formats only duration fields as milliseconds in the editable rows', () => {
    const rowFromField = OVERVIEW.slice(
      OVERVIEW.indexOf('function rowFromField'),
      OVERVIEW.indexOf('function defaultLabelForField'),
    )
    expect(rowFromField).toContain('DURATION_KEYS.has(field.key)')
    expect(rowFromField).toContain('? formatDuration(t, field.current)')
    expect(rowFromField).toContain(': String(field.current)')

    // The same three non-duration numeric fields must not inherit a human time
    // span from the shared formatter.
    for (const key of ['rowActionOrder', 'menuItemOrder', 'maxNoteLength']) {
      const start = OVERVIEW.indexOf(`key: '${key}'`)
      const end = OVERVIEW.indexOf('descriptionKey:', start)
      const row = OVERVIEW.slice(start, end)
      expect(row, `${key} value`).toContain('value: String(')
      expect(row, `${key} value`).not.toMatch(/\bms\b/)
    }
  })

  it('stops an invalid numeric draft before it can reach the POST route', () => {
    const saveNumeric = OVERVIEW.slice(
      OVERVIEW.indexOf('function saveNumeric'),
      OVERVIEW.indexOf('const rows = fields === null'),
    )
    expect(saveNumeric).toContain('const checked = checkDraft(row, draft)')
    expect(saveNumeric).toContain('if (!checked.ok)')
    expect(saveNumeric).toContain("setRowStates((previous) => ({ ...previous, [row.key]: 'saveFailed' }))")
    expect(saveNumeric).toContain('return')
    expect(saveNumeric).toContain('void saveRow(row, checked.value)')
    // The invalid branch returns before the only saveRow call.
    expect(saveNumeric.indexOf('return')).toBeLessThan(saveNumeric.indexOf('void saveRow'))
  })
})

describe('config form: write and confirmation states', () => {
  it('posts exactly one key/value pair to the config route', () => {
    expect(PANEL).toContain('const body: ConfigWriteBody = { key: row.key, value }')
    expect(PANEL).toContain('method: \'POST\'')
    expect(PANEL).toContain('JSON.stringify(body)')
  })

  it('shows saving while the request is in flight and saved only after confirmation', () => {
    expect(PANEL).toContain("setRowStates((previous) => ({ ...previous, [row.key]: 'saving' }))")
    expect(PANEL).toContain('const confirmation = await confirmWrite(row.key, value)')
    expect(PANEL).toContain("if (confirmation.ok) {")
    expect(PANEL).toContain("[row.key]: 'saved'")
    // The status copy is looked up in `rowStatusText`, which is declared just
    // above the panel; assert against that helper instead.
    const statusHelper = OVERVIEW.slice(OVERVIEW.indexOf('function rowStatusText'), OVERVIEW.indexOf('type ConfigPanelProps'))
    expect(statusHelper).toContain("t('config.action.saving')")
    expect(statusHelper).toContain("t('config.action.saved')")
  })

  it('reports a rejected write with the server message', () => {
    expect(PANEL).toContain('if (!response.ok)')
    expect(PANEL).toContain("setRowStates((previous) => ({ ...previous, [row.key]: 'saveFailed' }))")
    expect(PANEL).toContain('payload.message')
    const statusHelper = OVERVIEW.slice(OVERVIEW.indexOf('function rowStatusText'), OVERVIEW.indexOf('type ConfigPanelProps'))
    expect(statusHelper).toContain("t('config.action.saveFailed')")
  })

  it('treats an interrupted request as a possible restart and re-reads the snapshot', () => {
    expect(PANEL).toContain('} catch {')
    expect(PANEL).toContain('const confirmation = await confirmWrite(row.key, value)')
    expect(PANEL).toContain("confirmation.ok ? 'saved' : 'restartRequired'")
    const statusHelper = OVERVIEW.slice(OVERVIEW.indexOf('function rowStatusText'), OVERVIEW.indexOf('type ConfigPanelProps'))
    expect(statusHelper).toContain("t('config.action.restartRequired')")
  })

  it('retries the post-write GET five times on 404/503 with 200–600 ms jitter', () => {
    expect(CONFIRMATION).toContain('attempt < 5')
    expect(CONFIRMATION).toContain('result.status === 404 || result.status === 503')
    expect(CONFIRMATION).toContain('Math.floor(Math.random() * 401)')
    expect(CONFIRMATION).toContain('return { ok: false }')
  })
})

describe('config form: read-only fallback', () => {
  it('falls back to read-only when the Host answers 503', () => {
    expect(PANEL).toContain("result.kind === 'http' && result.status === 503 ? 'readOnly' : 'unavailable'")
    expect(PANEL).toContain("t('config.action.readOnly')")
    expect(PANEL).toContain("t('config.action.unavailable')")
  })

  it('keeps the injected values visible when the snapshot is unavailable', () => {
    expect(PANEL).toContain('const rows = fields === null ? configRows(config, t) : rowsFromFields(fields, t)')
    expect(OVERVIEW).toContain('function configRows(config: StatusOverviewConfig')
  })

  it('does not render a clickable save button in the read-only mode', () => {
    expect(PANEL).toContain('row.type === \'number\' && canEdit')
    expect(PANEL).toContain('const canEdit = mode === \'ready\'')
  })
})

describe('config form: copy keys', () => {
  it('ships every write-state key in all eight dictionaries', () => {
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      expect(dictionary, `${language} dictionary`).toBeDefined()
      for (const key of ACTION_KEYS) {
        expect(typeof dictionary[key], `${language}.${key}`).toBe('string')
      }
    }
  })

  it('keeps the dictionaries key-identical to Chinese for the action keys', () => {
    const canonical = Object.keys(DICTIONARIES.zh)
    for (const language of LANGUAGES) {
      const keys = Object.keys(DICTIONARIES[language])
      expect(keys.length).toBe(canonical.length)
      for (const key of ACTION_KEYS) expect(keys, `${language}.${key}`).toContain(key)
    }
  })

  it('keeps every dictionary key-identical to Chinese across the whole namespace', () => {
    const canonical = Object.keys(DICTIONARIES.zh).sort()
    for (const language of LANGUAGES) {
      const keys = Object.keys(DICTIONARIES[language])
      expect(keys.sort(), `${language} key set`).toEqual([...canonical])
      for (const key of canonical) {
        expect(typeof DICTIONARIES[language][key], `${language}.${key}`).toBe('string')
      }
    }
  })

  it('states the required copy without naming profile config syntax', () => {
    // The editable panel speaks in Host-load-time requirements. It must not
    // quote configuration file syntax that users are not expected to hand-edit.
    for (const language of LANGUAGES) {
      const dictionary = DICTIONARIES[language]
      for (const key of ['autoInfer', 'maxNoteLength']) {
        expect(dictionary[`config.desc.${key}`], `${language}.${key}`)
          .not.toContain('cordis.patch.yml')
      }
    }
  })
})

describe('config form: styling', () => {
  it('defines the control, status and notice classes', () => {
    for (const className of ['configControl', 'configInput', 'configStatus', 'configError', 'configNotice']) {
      expect(blockOf(CONFIG_CSS, className), className).not.toBe('')
    }
  })

  it('wraps long status and error text instead of overflowing', () => {
    for (const className of ['configStatus', 'configError', 'configNotice']) {
      expect(blockOf(CONFIG_CSS, className), className).toContain('overflow-wrap')
    }
  })

  it('uses no literal colours in the form styles', () => {
    expect(CONFIG_CSS).not.toMatch(/#[0-9a-f]{3,8}/i)
    expect(CONFIG_CSS).not.toMatch(/rgba?\(/)
    const error = blockOf(CONFIG_CSS, 'configError')
    expect(error).toContain('var(--dsw-alias-state-error-primary)')
  })
})
