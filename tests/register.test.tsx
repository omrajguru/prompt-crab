import type { On } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'

import type { Scene } from '../hooks/scene'

const BESIDE = { plugin: 'prompt-crab', surface: 'desktop', component: 'BesidePrompt' } as const
const PROPS = { maxColumns: 0, floatRows: 14, floatColumns: 100, isWorking: true, view: {} }
const START = { cwd: '/', surface: null, isInteractive: false } as const
const ENDED = { answer: 'ok', durationMs: 1, isAborted: false } as const

type Node = { props?: Record<string, unknown>; children?: unknown[] }
const boxes = (tree: unknown): Node[] => {
  const node = tree as Node

  return typeof node !== 'object' || node === null
    ? []
    : [node, ...(node.children ?? []).flatMap(boxes)]
}

const INK = '#1a1a1a'
const eyes = (tree: unknown) =>
  boxes(tree).filter(one => one.props?.backgroundColor === INK).length
/** How far the drawing reaches over the message box, in dots. */
const height = async (ui: { drawn: (scope: { in: string }) => Promise<unknown> }) =>
  Math.max(
    ...boxes(await ui.drawn({ in: 'crab' }))
      .filter(one => one.props?.backgroundColor !== undefined)
      .map(one => 48 - Number(one.props?.top) * 8),
  )

/** Stands for the engine beneath the mod, and counts what it is asked. */
const engine = (on: On) => {
  const clock = mock.clock(on)
  const seen = { redraws: 0, ran: 0 }
  const reply = { answer: { result: {} } as Record<string, unknown> }
  on('ui.invalidate', (_, e, go) => {
    seen.redraws += 1

    return go(e)
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('prompt.edit', (_, e) => ({ text: e.text + e.inputText, cursor: 0 }))
  on('session.stop', (_, e) => ({ isTurnRunning: e.isTurnRunning }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('tool.call', () => {
    seen.ran += 1

    return reply.answer as { result: unknown }
  })

  return { clock, seen, reply }
}
describe('what the session tells', () => {
  test('tools, trouble, typing and the end each reach the crab', async ($, on) => {
    const { clock, reply } = engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...BESIDE, props: PROPS })
    const told = async () => {
      await clock.advance(400)
      const client = await ui.find({ key: 'crab' })

      return (client?.props.props as { scene: Scene }).scene
    }

    expect((await told()).beat?.kind).toBe('hello')
    await (
      $.prompt as unknown as { edit: (e: unknown) => Promise<unknown> }
    ).edit({
      origin: { kind: 'composer' }, text: 'secret', cursor: 6, start: 6, end: 6, inputText: '!',
    })
    const typed = await told()
    expect(typed.typed).toBe(1)
    expect(JSON.stringify(typed)).not.toContain('secret')

    await $.turn.start({ text: 'go', turnId: 't' })
    const sent = await told()
    expect([sent.beat?.kind, sent.mode]).toEqual(['sent', 'think'])

    reply.answer = { isError: true, result: 'x', text: 'Exit code 1' }

    for (let i = 0; i < 3; i += 1) {
      await $.tool.call({ tool: 'Bash', command: 'npm test' })
    }

    const stuck = await told()
    expect([stuck.beat?.kind, stuck.isStuck]).toEqual(['error', true])

    reply.answer = { result: {} }
    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    const fixed = await told()
    expect([fixed.beat?.kind, fixed.isStuck]).toEqual(['fixed', false])

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    expect((await told()).beat?.kind).toBe('pass')
    await $.tool.call({ tool: 'Bash', command: 'git push' })
    expect((await told()).beat?.kind).toBe('ship')

    const before = (await told()).beat?.count
    reply.answer = { isError: true, result: 'x', text: "The user doesn't want to proceed" }
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    expect((await told()).beat?.count).toBe(before)

    await $.session.stop({ isTurnRunning: true })
    expect((await told()).beat?.kind).toBe('stopped')
    await $.turn.complete({ ...ENDED, reason: 'error', turnId: 't' })
    expect((await told()).mode).toBe('fault')
    await $.turn.start({ text: 'go', turnId: 'u' })
    await $.turn.complete({ ...ENDED, reason: 'answer', turnId: 'u' })
    expect((await told()).mode).toBe('done')
    await ui.unmount()
  })

  test('the activity line tells of edits and of a lost line', async ($, on) => {
    const { clock } = engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...BESIDE, props: PROPS })
    await $.turn.start({ text: 'hi', turnId: 't' })

    for (const [props, mode] of [
      [{ word: 'Editing app.ts', message: null, suffix: '', mode: 'tool-use' }, 'code'],
      [{ word: 'Working', message: null, suffix: '', mode: 'responding' }, 'doc'],
      [{ word: 'Working', message: 'Retrying in 4s', suffix: '', mode: 'requesting' }, 'retry'],
    ] as const) {
      await clock.advance(400)
      const line = await $.ui.mount({
        plugin: 'prompt-crab', surface: 'desktop', component: 'Spinner', props,
      })
      await clock.advance(400)
      const client = await ui.find({ key: 'crab' })
      expect((client?.props.props as { scene: Scene }).scene.mode).toBe(mode)
      await line.unmount()
    }

    await ui.unmount()
  })

  test('a terminal session is left alone', async ($, on) => {
    const { clock, seen } = engine(on)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await $.turn.start({ text: 'hi', turnId: 't' })
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    await clock.advance(1000)
    expect([seen.ran, seen.redraws]).toEqual([1, 0])
  })
})

describe('the drawing', () => {
  test('a press gets a reaction; unseen it holds still', async ($, on) => {
    engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...BESIDE, props: { ...PROPS, isWorking: false } })
    await ui.advance(4000)
    const calm = boxes(await ui.drawn({ in: 'crab' })).length
    await ui.pointer({ type: 'down', x: 5, y: 5, button: 'left' })
    expect(boxes(await ui.drawn({ in: 'crab' })).length).toBeGreaterThan(calm)

    await ui.setWindowFocused(false)
    const before = JSON.stringify(await ui.drawn({ in: 'crab' }))
    await ui.advance(5000)
    expect(JSON.stringify(await ui.drawn({ in: 'crab' }))).toBe(before)
    await ui.unmount()

    const away = await $.ui.mount({
      ...BESIDE,
      props: { ...PROPS, view: { isScrolledBack: true } },
    })
    // Scrolled back, its eyes stay over the edge.
    expect(eyes(await away.drawn({ in: 'crab' }))).toBe(2)
    await away.unmount()
  })

  test('at rest it ducks for words, and never goes away', async ($, on) => {
    engine(on)
    const ui = await $.ui.mount({ ...BESIDE, props: { ...PROPS, isWorking: false } })
    await ui.advance(4000)
    expect(boxes(await ui.drawn({ in: 'crab' })).length).toBeGreaterThan(5)
    await ui.resize({ columns: 20, rows: 6 })
    expect(await height(ui)).toBe(20)

    // Two free rows, one and a half, and words right down to the edge.
    for (const [bottom, tall] of [[3.5, 20], [4.25, 14], [6, 10]] as const) {
      await ui.setBeneath([{ x: 0, y: 0, columns: 20, rows: bottom, kind: 'conversation' }])
      expect([bottom, await height(ui)]).toEqual([bottom, tall])
      expect(eyes(await ui.drawn({ in: 'crab' }))).toBe(2)
    }

    await ui.unmount()
  })
})

describe('under load', () => {
  test('a storm of calls and agents becomes a few redraws', async ($, on) => {
    const { clock, seen } = engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...BESIDE, props: PROPS })
    await $.turn.start({ text: 'hi', turnId: 't' })
    const from = Date.now()
    await Promise.all(Array.from({ length: 200 }, (_, i) =>
        $.turn.start({ text: 'p', turnId: `r${i}`, agentId: `a${i}` }),
      ))
    await Promise.all(
      Array.from({ length: 1500 }, (_, i) =>
        $.tool.call({
          tool: 'Bash',
          command: `echo ${i}`,
          ...(i % 3 === 0 ? { agentId: `a${i % 200}` } : {}),
        }),
      ),
    )
    const took = Date.now() - from
    expect(seen.ran).toBe(1500)
    // At most one redraw each 120 ms, and the few that were under way.
    expect(seen.redraws).toBeLessThan(took / 120 + 12)

    await clock.advance(1000)
    const client = await ui.find({ key: 'crab' })
    const { scene } = client?.props.props as { scene: Scene }
    expect(scene.agents.length).toBeLessThanOrEqual(5)
    expect(scene.agents.length + scene.extra).toBe(200)
    await ui.unmount()
  })

  test('a redraw that is refused stops nothing', async ($, on) => {
    const clock = mock.clock(on)
    on('ui.invalidate', () => ({ deny: 'no' }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('turn.start', (_, e) => ({ turnId: e.turnId }))
    on('tool.call', () => ({ result: 'ran' }))
    await $.session.start(START)
    await $.turn.start({ text: 'hi', turnId: 't' })

    for (let i = 0; i < 40; i += 1) {
      const ran = await $.tool.call({ tool: 'Read', file_path: '/a' })
      expect(ran.result).toBe('ran')
      await clock.advance(200)
    }
  })
})
