import type { ClientSurface } from 'claude-code'

import type { Scene } from '../types/index.d.ts'
import { DOTS_PER_COLUMN, DOTS_PER_ROW, STAGE_HEIGHT, STAGE_WIDTH } from './sprites'
import { FramePacer } from './frame-pacer'
import { SceneTimeline } from './scene-timeline'

export type CrabViewProps = { scene: Scene; columns: number; isHidden: boolean }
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

export default function CrabView(props: CrabViewProps, surface: ClientSurface<number>) {
  const { Box } = surface.elements
  const isStill = surface.isMotionReduced
  const crab = instances.get(surface) ?? start(surface)
  instances.set(surface, crab)
  const { timeline, pacer } = crab
  timeline.sync(props.scene, isStill)

  // One timer at most, and none while nobody looks or motion is unwanted.
  const isParked = isStill || props.isHidden || !surface.isWindowFocused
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

  const rects = props.isHidden ? [] : timeline.rects()
  crab.last = JSON.stringify(rects)

  // At rest it makes way for the words of a reply that reach under it.
  const left = props.columns - STAGE_WIDTH / DOTS_PER_COLUMN
  const isInTheWay =
    !props.isHidden &&
    timeline.isResting() &&
    surface.beneath.some(
      shape =>
        shape.kind === 'conversation' &&
        shape.x + shape.columns > left &&
        shape.x < left + 40 / DOTS_PER_COLUMN &&
        shape.y + shape.rows > (STAGE_HEIGHT - 20) / DOTS_PER_ROW,
    )

  return (
    <Box width={props.columns} height={STAGE_HEIGHT / DOTS_PER_ROW}>
      {!isInTheWay &&
        rects.map(([x, y, wide, tall, color]) => (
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
