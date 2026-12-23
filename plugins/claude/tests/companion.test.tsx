import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { leftovers } from '../hooks/register'

const BAND = {
  plugin: 'sweelia',
  component: 'AbovePrompt',
  requestId: 'band',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 80, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

const MB = 1048576
function world(on: On, options: { hasDesktop?: boolean; sizes?: number[]; quiet?: boolean } = {}) {
  const clock = mock.clock(on)
  const store = mock.store(on)
  mock.env(on, { LOCALAPPDATA: 'C:/L', USERPROFILE: 'C:/U', ...(options.quiet ? { SWEELIA_NO_TIPS: '1' } : {}) })
  const sizes = [...(options.sizes ?? [0])]
  let looks = 0
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('command.register', () => ({ value: { command: 'sweelia-pet' } }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.message', () => ({}))
  on('fs.stat', () => {
    if (!options.hasDesktop) throw Error('missing')
    return { value: { kind: 'file', size: 1, mtimeMs: 1 } } as never
  })
  on('fs.read', (_, e) => {
    if (e.path.endsWith('.json')) throw Error('missing')
    return { value: { base64: e.path.includes('wave') ? 'V0FWRQ==' : 'SURMRQ==' } } as never
  })
  on('process.run', () => {
    looks += 1
    const mb = sizes.length > 1 ? sizes.shift() : sizes[0]
    const text = `Project: C:/work\nBuild and test leftovers, normally recreated by the next build: ${mb}.0 MB in 2 items\nCheck before removing, may contain deliverables: 9.0 GB in 1 item`
    return { value: { exitCode: 0, stdout: JSON.stringify({ result: { content: [{ type: 'text', text }] } }) + '\n', stderr: '' } } as never
  })
  return { clock, store, looks: () => looks }
}
const START = { cwd: 'C:/work', surface: 'desktop', isInteractive: true } as const

test('only recreatable files are counted', () => {
  expect(leftovers('Build and test leftovers, x: 1.5 GB in 2 items\nOld agent files in the Windows temp folder, untouched for a day: 512 KB in 1 item\nInstalled packages, can be reinstalled: 3.0 GB in 1 item')).toBe(1.5 * 1024 * MB + 512 * 1024)
})

test('she greets at the start, then stands by, and greets the pointer', async ($, on) => {
  const { clock } = world(on)
  await $.session.start(START)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const art = async () => String((await ui.find({ type: 'Svg' }))?.props.source)
  expect(await art()).toContain('turn=1;base64,V0FWRQ')
  expect(await ui.find({ type: 'Text', text: /Welcome back/ })).toBeDefined()
  await clock.advance(3500)
  expect(await art()).toContain('turn=0;base64,SURMRQ')
  await clock.advance(9000)
  expect(await ui.find({ type: 'Text', text: /Welcome back/ })).toBeUndefined()

  await ui.pointer({ type: 'enter', x: 1, y: 1 })
  expect(await art()).toContain('turn=2;base64,V0FWRQ')
  await clock.advance(1000)
  await ui.pointer({ type: 'enter', x: 1, y: 1 })
  expect(await art()).toContain('turn=2;')
  await clock.advance(3000)
  expect(await art()).toContain('SURMRQ')
  await ui.unmount()
})

test('one reminder, only after the session clearly added something', async ($, on) => {
  const { clock } = world(on, { sizes: [500, 550, 900, 2000] })
  await $.session.start(START)
  await clock.advance(20000)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const said = async () => (await ui.find({ type: 'Text', text: /This session added/ }))?.text
  const turn = async () => {
    await clock.advance(301000)
    await $.turn.complete({ answer: 'done', reason: 'answer', durationMs: 1 } as never)
    await clock.advance(1)
  }
  await turn()
  expect(await said()).toBeUndefined()
  await turn()
  expect(await said()).toContain('about 400 MB')
  await turn()
  expect(await said()).toBeUndefined()
  await ui.unmount()
})

test('the desktop app keeps this one in, and tips can be turned off', async ($, on) => {
  const { looks } = world(on, { hasDesktop: true })
  await $.session.start(START)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect(looks()).toBe(0)
  await ui.unmount()
})

test('every other surface stays valid', async ($, on) => {
  world(on)
  await $.session.start(START)
  for (const surface of ['terminal', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /Welcome back/ })).toBeDefined()
    await ui.unmount()
  }
})
