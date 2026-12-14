/** @module Host configuration route tests.
 *
 * Boots `SessionStatusService` against a fake Cordis context that exposes an
 * optional `configEditor` service and a Loader entry on its fiber. Every
 * assertion runs through the registered exact route, so the nine-field read,
 * the write whitelist, local validation and editor failures are all exercised
 * on the wire rather than through private helpers alone.
 */

import assert from 'node:assert/strict'
import { describe, it, expect } from './vitest-shim.mjs'
import { Service } from '@deepseek-ai/cordis'
import { SessionStatusService } from '../lib/service.js'
import {
  CONFIG_FIELD_KEYS,
  DEFAULT_AUTO_EXPIRE_MS,
  DEFAULT_MENU_ITEM_ORDER,
  DEFAULT_OBSERVATION_TTL_MS,
  DEFAULT_REFRESH_INTERVAL_MS,
  DEFAULT_ROW_ACTION_ORDER,
  MARKER_CONFIG_PATH,
} from '../lib/contracts.js'

/** Effective values used for every read assertion. */
const CONFIG = {
  autoInfer: false,
  maxNoteLength: 20,
  autoExpireMs: DEFAULT_AUTO_EXPIRE_MS,
  refreshIntervalMs: DEFAULT_REFRESH_INTERVAL_MS,
  rowActionOrder: DEFAULT_ROW_ACTION_ORDER,
  menuItemOrder: DEFAULT_MENU_ITEM_ORDER,
  turnEndAwaitingAnswer: false,
  autoFallback: true,
  observationTtlMs: DEFAULT_OBSERVATION_TTL_MS,
}

/** Minimal in-memory storage table. */
function makeTable() {
  const map = new Map()
  return {
    get: (key) => map.get(key),
    entries: () => map.entries(),
    keys: () => map.keys(),
    get size() { return map.size },
    put: async (key, value) => { map.set(key, value) },
    delete: async (key) => map.delete(key),
    deleteMany: async () => 0,
    update: async (key, fn) => { const value = fn(map.get(key)); map.set(key, value); return value },
  }
}

/** Profile editor stub recording the entry and the replacement it was given. */
function makeEditor({ error = undefined } = {}) {
  const calls = []
  const current = { autoFallback: true, maxNoteLength: 20, secret: 'keep-me' }
  return {
    calls,
    current,
    entries: () => [{ options: { id: 'dsh-session-status-marker' } }],
    edit: async (entry, update) => {
      const next = update({ ...current })
      calls.push({ entry, next })
      if (error !== undefined) throw error
      for (const key of Object.keys(current)) delete current[key]
      Object.assign(current, next)
    },
  }
}

/** Fake plugin context with only the surfaces the service reads. */
function makeCtx({ editor, rawConfig = {}, withEntry = true } = {}) {
  const table = makeTable()
  const routes = []
  const connection = { fetch: { register: (route) => { routes.push(route); return () => {} } } }
  const entry = { options: { id: 'dsh-session-status-marker' } }
  const ctx = {
    reflect: {
      get: (name) => (name === 'configEditor' ? editor : undefined),
      provide: () => {},
    },
    fiber: { entry: withEntry ? entry : undefined, rawConfig },
    storageDomain: { open: async () => ({ table: () => table }) },
    tools: { register: () => () => {} },
    effect: (fn) => fn(),
    on: () => () => {},
    inject: (deps, callback) => {
      if (deps.includes('connection')) callback({ ...ctx, connection, effect: (fn) => fn() })
    },
    logger: { warn: () => {} },
  }
  return { ctx, routes, entry, table }
}

/** Boot a service and return its registered configuration route. */
async function boot(options = {}) {
  const harness = makeCtx(options)
  const service = new SessionStatusService(harness.ctx, { ...CONFIG })
  await service[Service.init]()
  const route = harness.routes.find((row) => row.path === MARKER_CONFIG_PATH)
  assert.ok(route, 'configuration exact route was not registered')
  return { ...harness, service, route }
}

/** Build a request on the configuration exact route. */
function request(method, body) {
  if (body === undefined) return new Request(`http://host${MARKER_CONFIG_PATH}`, { method })
  return new Request(`http://host${MARKER_CONFIG_PATH}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** Expected metadata for one field, keyed by schema key. */
const EXPECTED = {
  rowActionOrder: { type: 'number', required: false, default: DEFAULT_ROW_ACTION_ORDER, min: 0, current: DEFAULT_ROW_ACTION_ORDER },
  menuItemOrder: { type: 'number', required: false, default: DEFAULT_MENU_ITEM_ORDER, min: 0, current: DEFAULT_MENU_ITEM_ORDER },
  autoInfer: { type: 'boolean', required: true, default: null, min: null, current: false },
  autoFallback: { type: 'boolean', required: false, default: true, min: null, current: true },
  turnEndAwaitingAnswer: { type: 'boolean', required: false, default: false, min: null, current: false },
  maxNoteLength: { type: 'number', required: true, default: null, min: 1, current: 20 },
  autoExpireMs: { type: 'number', required: false, default: DEFAULT_AUTO_EXPIRE_MS, min: 0, current: DEFAULT_AUTO_EXPIRE_MS },
  refreshIntervalMs: { type: 'number', required: false, default: DEFAULT_REFRESH_INTERVAL_MS, min: 250, current: DEFAULT_REFRESH_INTERVAL_MS },
  observationTtlMs: { type: 'number', required: false, default: DEFAULT_OBSERVATION_TTL_MS, min: 0, current: DEFAULT_OBSERVATION_TTL_MS },
}

describe('Host configuration exact route', () => {
  it('registers one route for both GET and POST', async () => {
    const { route } = await boot({ editor: makeEditor() })
    assert.deepStrictEqual([...route.methods], ['GET', 'POST'])
  })

  it('GET returns nine typed fields with defaults, bounds and locale keys', async () => {
    const { route } = await boot({
      editor: makeEditor(),
      rawConfig: { autoInfer: false, maxNoteLength: 20 },
    })
    const res = await route.fetch(request('GET'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.fields.length).toBe(9)
    assert.deepStrictEqual(body.fields.map((field) => field.key), [...CONFIG_FIELD_KEYS])

    for (const field of body.fields) {
      assert.deepStrictEqual(Object.keys(field).sort(), [
        'current', 'default', 'descriptionKey', 'explicit', 'key', 'min', 'required', 'type',
      ])
      expect(field).toMatchObject({
        ...EXPECTED[field.key],
        descriptionKey: `config.desc.${field.key}`,
      })
    }
    const byKey = Object.fromEntries(body.fields.map((field) => [field.key, field]))
    expect(byKey.autoInfer.explicit).toBe(true)
    expect(byKey.maxNoteLength.explicit).toBe(true)
    expect(byKey.autoFallback.explicit).toBe(false)
    expect(typeof byKey.autoInfer.current).toBe('boolean')
    expect(typeof byKey.maxNoteLength.current).toBe('number')
  })

  it('GET reports 503 with a readable message when the editor is absent', async () => {
    const { route } = await boot()
    const res = await route.fetch(request('GET'))
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ ok: false, code: 'editor-unavailable' })
    const body = await (await route.fetch(request('GET'))).json()
    expect(typeof body.message).toBe('string')
    expect(body.message.length > 0).toBe(true)
  })

  it('POST persists one field through configEditor.edit without dropping other keys', async () => {
    const editor = makeEditor()
    const { route, entry } = await boot({ editor })
    const res = await route.fetch(request('POST', { key: 'refreshIntervalMs', value: 3000 }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, key: 'refreshIntervalMs', value: 3000 })
    expect(editor.calls.length).toBe(1)
    expect(editor.calls[0].entry).toBe(entry)
    expect(editor.calls[0].next).toMatchObject({
      refreshIntervalMs: 3000, autoFallback: true, maxNoteLength: 20, secret: 'keep-me',
    })
  })

  it('POST writes boolean fields with a real boolean', async () => {
    const editor = makeEditor()
    const { route } = await boot({ editor })
    const res = await route.fetch(request('POST', { key: 'autoInfer', value: true }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, key: 'autoInfer', value: true })
    expect(editor.calls[0].next.autoInfer).toBe(true)
  })

  it('POST refuses a key outside the nine-field whitelist', async () => {
    const editor = makeEditor()
    const { route } = await boot({ editor })
    const res = await route.fetch(request('POST', { key: 'unknownKey', value: 1 }))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ ok: false, code: 'invalid-key' })
    expect(editor.calls.length).toBe(0)
  })

  it('POST refuses wrong value types before calling the editor', async () => {
    const editor = makeEditor()
    const { route } = await boot({ editor })
    for (const body of [
      { key: 'autoInfer', value: 'true' },
      { key: 'autoFallback', value: 1 },
      { key: 'rowActionOrder', value: '300' },
      { key: 'maxNoteLength', value: 1.5 },
    ]) {
      const res = await route.fetch(request('POST', body))
      expect(res.status).toBe(400)
      expect((await res.json()).code).toBe('invalid-value')
    }
    expect(editor.calls.length).toBe(0)
  })

  it('POST refuses each numeric field below its inclusive floor', async () => {
    const editor = makeEditor()
    const { route } = await boot({ editor })
    for (const [key, value, floor] of [
      ['maxNoteLength', 0, 1],
      ['refreshIntervalMs', 249, 250],
      ['autoExpireMs', -1, 0],
      ['observationTtlMs', -1, 0],
      ['rowActionOrder', -1, 0],
      ['menuItemOrder', -1, 0],
    ]) {
      const res = await route.fetch(request('POST', { key, value }))
      expect(res.status).toBe(400)
      const body = await res.json()
      expect(body.code).toBe('invalid-value')
      expect(body.message.includes(`>= ${floor}`)).toBe(true)
    }
    expect(editor.calls.length).toBe(0)
  })

  it('POST returns the editor rejection message with status 400', async () => {
    const editor = makeEditor({ error: new Error('schema rejected the candidate') })
    const { route } = await boot({ editor })
    const res = await route.fetch(request('POST', { key: 'maxNoteLength', value: 50 }))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({
      ok: false, code: 'editor-rejected', message: 'schema rejected the candidate',
    })
  })

  it('POST reports 503 when the editor or the profile entry is missing', async () => {
    const withoutEditor = await boot()
    const noEditorRes = await withoutEditor.route.fetch(request('POST', { key: 'autoFallback', value: false }))
    expect(noEditorRes.status).toBe(503)
    expect((await noEditorRes.json()).code).toBe('editor-unavailable')

    const withoutEntry = await boot({ editor: makeEditor(), withEntry: false })
    const noEntryRes = await withoutEntry.route.fetch(request('POST', { key: 'autoFallback', value: false }))
    expect(noEntryRes.status).toBe(503)
    expect((await noEntryRes.json()).code).toBe('editor-unavailable')
  })

  it('POST rejects malformed JSON and non-object bodies', async () => {
    const editor = makeEditor()
    const { route } = await boot({ editor })
    const malformed = await route.fetch(new Request(`http://host${MARKER_CONFIG_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    }))
    expect(malformed.status).toBe(400)
    expect((await malformed.json()).code).toBe('invalid-json')

    const arrayBody = await route.fetch(request('POST', []))
    expect(arrayBody.status).toBe(400)
    expect((await arrayBody.json()).code).toBe('invalid-body')
    expect(editor.calls.length).toBe(0)
  })
})
