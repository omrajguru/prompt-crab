import type { ClientSurface } from 'claude-code'

import type { Scene } from './scene'
import { DOTS_PER_COLUMN, DOTS_PER_ROW, STAGE_HEIGHT, STAGE_WIDTH } from './sprites'
import { FramePacer } from './frame-pacer'
import { CRAB_HEIGHT, PEEK_HEIGHT, SceneTimeline, peeking } from './scene-timeline'

export type CrabViewProps = { scene: Scene; columns: number; isAside: boolean }
type Instance = {
  timeline: SceneTimeline
  pacer: FramePacer
  pace: number
  tickedAt: number
  stop: () => void
  last: string
}

const instances = new WeakMap<object, Instance>()

function start(surface: ClientSurface<number>): Instance {
  const timeline = new SceneTimeline()
  surface.onPointer(event => {
    if (event.type === 'down') {
      timeline.poke()
      surface.setState((surface.state ?? 0) + 1)
    }
  })

  return { timeline, pacer: new FramePacer(), pace: 0, tickedAt: 0, stop: () => {}, last: '' }
}

/**
 * How far it ducks behind the message box, in dots. At rest it makes way for
 * the last words of a reply, but never so far that it is gone.
 */
function ducking(timeline: SceneTimeline, surface: ClientSurface<number>, left: number) {
  if (!timeline.isResting()) {
    return 0
  }

  const lowest = surface.beneath
    .filter(
      shape =>
        shape.kind === 'conversation' &&
        shape.x + shape.columns > left &&
        shape.x < left + 40 / DOTS_PER_COLUMN,
    )
    .reduce((low, shape) => Math.max(low, shape.y + shape.rows), 0)
  const free = Math.floor(STAGE_HEIGHT - lowest * DOTS_PER_ROW)

  return CRAB_HEIGHT - Math.min(CRAB_HEIGHT, Math.max(PEEK_HEIGHT, free))
}

export default function CrabView(props: CrabViewProps, surface: ClientSurface<number>) {
  const { Box } = surface.elements
  const isStill = surface.isMotionReduced
  const crab = instances.get(surface) ?? start(surface)
  instances.set(surface, crab)
  const { timeline, pacer } = crab
  timeline.sync(props.scene, isStill)

  // One timer at most, and none while nobody looks or motion is unwanted.
  const isParked = isStill || props.isAside || !surface.isWindowFocused
  const pace = isParked ? 0 : pacer.slow(timeline.pace())

  if (pace !== crab.pace) {
    crab.stop()
    crab.pace = pace
    crab.tickedAt = Date.now()
    crab.stop =
      pace === 0
        ? () => {}
        : surface.every(pace, () => {
            const now = Date.now()
            const took = now - crab.tickedAt
            crab.tickedAt = now
            pacer.note(pace, took)
            // Late frames are skipped, not caught up on one by one.
            timeline.advance(Math.min(Math.max(took, pace), pace + 1000))

            // A frame like the last one is not drawn again.
            if (
              pacer.slow(timeline.pace()) !== pace ||
              JSON.stringify(timeline.rects()) !== crab.last
            ) {
              surface.setState((surface.state ?? 0) + 1)
            }
          })
  }

  const left = props.columns - STAGE_WIDTH / DOTS_PER_COLUMN
  crab.last = JSON.stringify(timeline.rects())

  // Older messages are being read: only its eyes stay over the edge.
  const rects = props.isAside ? peeking() : timeline.rects(ducking(timeline, surface, left))

  return (
    <Box width={props.columns} height={STAGE_HEIGHT / DOTS_PER_ROW}>
      {rects.map(([x, y, wide, tall, color]) => (
        <Box
          position="absolute"
          left={left + x / DOTS_PER_COLUMN}
          top={(STAGE_HEIGHT - y - tall) / DOTS_PER_ROW}
          width={wide / DOTS_PER_COLUMN}
          height={tall / DOTS_PER_ROW}
          backgroundColor={color}
        />
      ))}
    </Box>
  )
}
