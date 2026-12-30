import { expect, test } from 'claude-code/testing'

import { FramePacer } from '../hooks/frame-pacer'

test('late frames slow it down, punctual ones bring it back', () => {
  const pacer = new FramePacer()

  for (let i = 0; i < 12; i += 1) {
    pacer.note(120, 900)
  }

  expect(pacer.slow(120)).toBe(1200)

  for (let i = 0; i < 60; i += 1) {
    pacer.note(1200, 1200)
  }

  expect(pacer.slow(120)).toBe(120)
})
