/**
 * @module Contract tests for the hover hints the plugin raises.
 *
 * The 1.3.1-rc.3 look is the accepted style. Hints stay on the native HTML
 * `title` attribute and the unmarked-session text lives in a visually hidden
 * span, so no bubble or grey sentence appears in the session row. The later
 * Tooltip/SegmentedTabs rewrite changed that look and is not part of this
 * release; these assertions pin the rc.3 contract back in place.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { describe, it, expect } from './vitest-shim.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const CLIENT_DIR = new URL('../src/client/', import.meta.url)
const CLIENT_TSX = readdirSync(CLIENT_DIR)
  .filter((name) => name.endsWith('.tsx'))
  .map((name) => ({ name, source: readFileSync(new URL(name, CLIENT_DIR), 'utf8') }))

const BUNDLE = read('lib/client.js')

/** The files that show a hint on hover, and the element each hint anchors to. */
const HINT_HOSTS = ['Badge.tsx', 'RowAction.tsx', 'HoverCard.tsx', 'StatusPicker.tsx', 'StatusOverview.tsx']

describe('hover hints', () => {
  it('uses the native title attribute on every hover hint', () => {
    for (const name of HINT_HOSTS) {
      const source = read(`src/client/${name}`)
      expect({ name, hasTitle: /\stitle=/.test(source) }).toEqual({ name, hasTitle: true })
    }
  })

  it('does not import the host Tooltip primitive', () => {
    for (const { name, source } of CLIENT_TSX) {
      // The settings form legitimately imports Button/Input/Switch from the
      // primitive package; only the Tooltip primitive stays out.
      expect({ name, tooltipImport: /import\s*{[^}]*\bTooltip\b[^}]*}\s*from\s*['"]@deepseek-ai\/dsh-client-ui-primitives['"]/.test(source) })
        .toEqual({ name, tooltipImport: false })
      expect({ name, usesTooltip: /<Tooltip\b/.test(source) }).toEqual({ name, usesTooltip: false })
    }
  })

  it('keeps the unmarked badge text visually hidden', () => {
    const badge = read('src/client/Badge.tsx')
    expect(badge).toMatch(/<span className={css\.visuallyHidden}>{t\('hover\.empty'\)}<\/span>/)
    expect(read('src/client/badge.module.css')).toMatch(/\.visuallyHidden\s*\{[\s\S]*?clip:\s*rect\(0, 0, 0, 0\)/)
  })

  it('shows no grey label for unmarked sessions', () => {
    for (const name of ['HoverCard.tsx', 'StatusPicker.tsx']) {
      const source = read(`src/client/${name}`)
      expect({ name, emptyLabel: source.includes("? t('hover.empty')") })
        .toEqual({ name, emptyLabel: false })
    }
  })

  it('keeps the bundle free of the host tooltip primitive', () => {
    // Button/Input/Switch are allowed; the Tooltip primitive is not.
    expect(BUNDLE).not.toMatch(/dsh_client_ui_primitives_1\.Tooltip\b/)
    expect(BUNDLE).not.toMatch(/tooltip-in|_bubble_/)
  })
})
