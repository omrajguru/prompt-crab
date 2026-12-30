import type { On } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'

import type { Scene } from '../types'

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

/** Stands for the engine beneath the mod, and counts what it is asked. */
const engine = (on: On) => {
  const clock = mock.clock(on)
  const seen = { writes: 0, ran: 0, agents: 0 }
  const next = { answer: { result: {} } as Record<string, unknown> }
  on('state.set', (_, e, go) => {
    seen.writes += 1

    return go(e)
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('prompt.edit', (_, e) => ({ text: e.text + e.inputText, cursor: 0 }))
  on('session.stop', (_, e) => ({ isTurnRunning: e.isTurnRunning }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('agent.spawn', () => ({ model: 'm', agentId: `a${(seen.agents += 1)}` }))
  on('tool.call', () => {
    seen.ran += 1

    return next.answer as { result: unknown }
  })

  return { clock, seen, next }
}
const spawn = (id: string) => ({
  tool_use_id: id,
  prompt: 'p',
  description: 'd',
  subagentType: 'general-purpose',
  provider: { plugin: 'engine', tier: 'core' } as const,
  background: true,
  parentModel: 'm',
  fork: false,
})

describe('what the session tells', () => {
  test('tools, trouble, typing and the end each reach the crab', async ($, on) => {
    const { clock, next } = engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...BESIDE, props: PROPS })
    const told = async () => {
      await clock.advance(400)
      const client = await ui.find({ type: 'Client' })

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

    await $.prompt.submit({ text: 'go', wait: false, origin: { kind: 'sdk' } })
    await $.turn.start({ text: 'go', turnId: 't' })
    const sent = await told()
    expect([sent.beat?.kind, sent.mode]).toEqual(['sent', 'think'])

    next.answer = { isError: true, result: 'x', text: 'Exit code 1' }

    for (let i = 0; i < 3; i += 1) {
      await $.tool.call({ tool: 'Bash', command: 'npm test' })
    }

    const stuck = await told()
    expect([stuck.beat?.kind, stuck.isStuck]).toEqual(['error', true])

    next.answer = { result: {} }
    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    const fixed = await told()
    expect([fixed.beat?.kind, fixed.isStuck]).toEqual(['fixed', false])

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    expect((await told()).beat?.kind).toBe('pass')
    await $.tool.call({ tool: 'Bash', command: 'git push' })
    expect((await told()).beat?.kind).toBe('ship')

    const before = (await told()).beat?.count
    next.answer = { isError: true, result: 'x', text: "The user doesn't want to proceed" }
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
      const client = await ui.find({ type: 'Client' })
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
    expect([seen.ran, seen.writes]).toEqual([1, 0])
  })
})

describe('the drawing', () => {
  test('a press gets a reaction; hidden or unseen it holds still', async ($, on) => {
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
    expect(boxes(await away.drawn({ in: 'crab' }))).toHaveLength(1)
    await away.unmount()
  })

  test('at rest it leaves words under it readable', async ($, on) => {
    engine(on)
    const ui = await $.ui.mount({ ...BESIDE, props: { ...PROPS, isWorking: false } })
    await ui.advance(4000)
    expect(boxes(await ui.drawn({ in: 'crab' })).length).toBeGreaterThan(5)
    await ui.resize({ columns: 20, rows: 6 })
    await ui.setBeneath([{ x: 0, y: 5, columns: 20, rows: 1, kind: 'conversation' }])
    expect(boxes(await ui.drawn({ in: 'crab' }))).toHaveLength(1)
    await ui.unmount()
  })
})

describe('under load', () => {
  test('a storm of calls and agents becomes a few writes', async ($, on) => {
    const { clock, seen } = engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...BESIDE, props: PROPS })
    await $.turn.start({ text: 'hi', turnId: 't' })
    const from = Date.now()
    await Promise.all(Array.from({ length: 200 }, (_, i) => $.agent.spawn(spawn(String(i)))))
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
    // At most one write each 120 ms, and the few that were under way.
    expect(seen.writes).toBeLessThan(took / 120 + 12)

    await clock.advance(1000)
    const client = await ui.find({ type: 'Client' })
    const { scene } = client?.props.props as { scene: Scene }
    expect(scene.agents.length).toBeLessThanOrEqual(5)
    expect(scene.agents.length + scene.extra).toBe(200)
    await ui.unmount()
  })

  test('state that cannot be written stops nothing', async ($, on) => {
    const clock = mock.clock(on)
    let refused = 0
    on('state.set', () => {
      refused += 1

      return { deny: 'no' }
    })
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('turn.start', (_, e) => ({ turnId: e.turnId }))
    on('tool.call', () => ({ result: 'ran' }))
    await $.session.start(START)
    await $.turn.start({ text: 'hi', turnId: 't' })

    for (let i = 0; i < 40; i += 1) {
      const ran = await $.tool.call({ tool: i % 2 === 0 ? 'Read' : 'Bash', command: 'ls', file_path: '/a' })
      expect(ran.result).toBe('ran')
      await clock.advance(200)
    }

    expect(refused).toBeLessThan(20)
  })
})
