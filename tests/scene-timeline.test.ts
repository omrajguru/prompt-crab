import { expect, test } from 'claude-code/testing'

import { MAX_RECTS, SceneTimeline } from '../hooks/scene-timeline'
import type { Mode, Scene } from '../types/index.d.ts'

const EMPTY: Scene = {
  mode: 'idle',
  agents: [],
  extra: 0,
  mail: null,
  beat: null,
  typed: 0,
  isStuck: false,
  isFull: false,
}
const MODES: readonly Mode[] = [
  'idle', 'think', 'done', 'compact', 'retry', 'fault', 'limit', 'code', 'doc', 'shell',
  'read', 'web', 'test', 'list', 'git', 'pack', 'chat', 'image',
]

test('no scene is ever too big, and rest is slow', () => {
  const agents = Array.from({ length: 5 }, (_, i) => ({
    id: `a${i}`, hat: i, screen: 'code' as const, isDone: false, isFailed: false,
  }))
  let most = 0

  for (const mode of MODES) {
    for (const kind of ['error', 'ship', 'fixed', 'low', 'stopped', 'hello', 'sent'] as const) {
      const timeline = new SceneTimeline()
      timeline.sync(EMPTY, false)
      timeline.sync(
        { ...EMPTY, mode, agents, extra: 99, isStuck: true, isFull: true, typed: 1,
          beat: { kind, count: 1 }, mail: { to: 'a4', count: 1 } },
        false,
      )

      for (let i = 0; i < 60; i += 1) {
        timeline.advance(120)
        most = Math.max(most, timeline.rects().length)
      }
    }
  }

  expect(most).toBeLessThan(MAX_RECTS)
  const timeline = new SceneTimeline()
  timeline.sync(EMPTY, false)
  expect(timeline.pace()).toBe(3000)
})
