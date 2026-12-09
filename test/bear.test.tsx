import { expect, test } from 'claude-code/testing'

type On = Parameters<Parameters<typeof test>[1]>[1]

// An in-memory $.store beneath the mod.
function memoryStore(on: On, seed: Record<string, unknown> = {}, surfaces: string[] = ['terminal']) {
  const data = new Map<string, unknown>(Object.entries(seed))
  on('store.get', (_, e) => ({ value: data.get(e.key) }))
  on('store.set', (_, e) => {
    data.set(e.key, e.value)
    return { value: undefined }
  })
  on('store.delete', (_, e) => {
    data.delete(e.key)
    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('session.surfaces', () => ({ value: surfaces }))
  on('ui.close', () => ({ value: undefined }))
  return data
}

const BAND = { plugin: 'posture-bear', surface: 'terminal', component: 'AbovePrompt' } as const
const PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 100 }

test('the bear pops up with both buttons, and Got it resets the timer', async ($, on) => {
  const store = memoryStore(on, { activeMs: 39 * 60_000 })
  const ran = await $.command.run({ command: 'posture-bear', args: '' })
  expect(String(JSON.stringify(ran))).toContain('bear')

  const ui = await $.ui.mount({ ...BAND, props: PROPS })
  expect(await ui.find({ type: 'Button', key: 'got-it' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'snooze' })).toBeDefined()

  await ui.press({ key: 'got-it' })
  expect(store.get('activeMs')).toBe(0)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('snooze holds the bear for an hour', async ($, on) => {
  const store = memoryStore(on)
  await $.command.run({ command: 'posture-bear', args: '' })
  const ui = await $.ui.mount({ ...BAND, props: PROPS })
  await ui.press({ key: 'snooze' })
  const until = Number(store.get('snoozeUntil'))
  expect(until - 1_000_000).toBeGreaterThan(59 * 60_000)
  await ui.unmount()
})

test('quips do not repeat until all 40 are used', async ($, on) => {
  memoryStore(on)
  const seen = new Set<string>()
  for (let i = 0; i < 40; i++) {
    await $.command.run({ command: 'posture-bear', args: '' })
    const ui = await $.ui.mount({ ...BAND, props: PROPS })
    const bold = (await ui.findAll({ type: 'Text' })).find(t => t.props.bold)
    const text = String(bold?.text ?? '')
    expect(text.length).toBeGreaterThan(10)
    seen.add(text)
    await ui.press({ key: 'got-it' })
    await ui.unmount()
  }
  expect(seen.size).toBe(40)
})

test('on the desktop app the bear opens in a pane', async ($, on) => {
  memoryStore(on, {}, ['desktop'])
  const opened: string[] = []
  on('ui.open', (_, e) => {
    opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  const ran = await $.command.run({ command: 'posture-bear', args: '' })
  expect(JSON.stringify(ran)).toContain('pane placed')
  expect(opened).toEqual(['posture-bear'])

  const ui = await $.ui.mount({
    plugin: 'posture-bear', surface: 'desktop', component: 'Pane', requestId: 'posture-bear',
    props: { title: '🐻 Posture check', isFocused: false, bodyColumns: 60 },
  })
  expect(await ui.find({ type: 'Button', key: 'got-it' })).toBeDefined()
  await ui.press({ key: 'got-it' })
  expect(await ui.find({ type: 'Button', key: 'got-it' })).toBeUndefined()
  await ui.unmount()
})

test('with no screen attached, the reminder comes as text with ok and snooze', async ($, on) => {
  const store = memoryStore(on, { activeMs: 41 * 60_000 }, [])
  const ran = JSON.stringify(await $.command.run({ command: 'posture-bear', args: '' }))
  expect(ran).toContain('10-second stretch')
  expect(ran).toContain('/posture-bear ok')

  const ok = JSON.stringify(await $.command.run({ command: 'posture-bear', args: 'ok' }))
  expect(ok).toContain('Nice posture')
  expect(store.get('activeMs')).toBe(0)

  await $.command.run({ command: 'posture-bear', args: '' })
  await $.command.run({ command: 'posture-bear', args: 'snooze' })
  expect(Number(store.get('snoozeUntil'))).toBeGreaterThan(1_000_000)
})
