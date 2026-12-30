import type { Agent, BeatKind, Mail, Mode, Scene, Screen } from './scene'

import {
  STAGE_HEIGHT,
  agentX,
  bang,
  battery,
  bubble,
  crowd,
  heart,
  hourglass,
  laptop,
  letter,
  monitor,
  move,
  nightcap,
  notes,
  pile,
  plane,
  plugs,
  press,
  rocket,
  smallCrab,
  smoke,
  snore,
  sparks,
  standing,
  star,
  stopSign,
  storm,
  sweat,
  typing,
} from './sprites'
import type { Look, Rect, Sign } from './sprites'

const FRAME_MS = 120
/** Work that goes on this long is drawn at half the rate. */
const LONG_MS = 60000
const LONG_FRAME_MS = 240
const AMBIENT_MS = 1000
const GLANCE_MS = 3000
const SLEEP_MS = 180000
const DONE_MS = 1500
const RISE_MS = 420
const LEAVE_MS = 1100
const FLY_MS = 960
const READ_MS = 1200
const TYPED_MS = 2600
const STORM_MS = 4000
const MUG_MS = 25000
/** A quick tool would flash its screen: the desk stays at least this long. */
const DESK_MS = 1500
const SCREEN_MS = 600
/** More than any scene draws; past it the rest is left out. */
export const MAX_RECTS = 240

const BEAT_MS: Record<BeatKind | 'poke', number> = {
  hello: 1700,
  sent: 720,
  error: 1900,
  fixed: 1500,
  pass: 1500,
  ship: 1800,
  low: 3000,
  stopped: 2000,
  poke: 1100,
}

/** The standing crab, in dots, and how much of it shows when it ducks. */
export const CRAB_HEIGHT = 20
export const PEEK_HEIGHT = 10

type Seat = Agent & { at: number; leftAt: number | null }
type Playing = { kind: BeatKind | 'poke'; at: number }

/** Lowers a drawing, and leaves out what is under the message box's edge. */
const clip = (rects: readonly Rect[], sunk: number): Rect[] =>
  rects.flatMap(([x, y, wide, tall, color]): Rect[] => {
    const bottom = Math.max(0, y - sunk)
    const top = Math.min(STAGE_HEIGHT, y + tall - sunk)

    return top > bottom && wide > 0 ? [[x, bottom, wide, top - bottom, color]] : []
  })

const isScreen = (mode: Mode): mode is Screen => {
  switch (mode) {
    case 'idle':
    case 'think':
    case 'done':
    case 'compact':
    case 'retry':
    case 'fault':
    case 'limit':
      return false
    default:
      return true
  }
}

/** The crab with only its eyes over the message box's edge. */
export const peeking = (): Rect[] => clip(standing('open', 0), CRAB_HEIGHT - PEEK_HEIGHT)

/** The scene over time. It holds no clock: `advance` is told what passed. */
export class SceneTimeline {
  private t = 0
  private shown: Mode = 'idle'
  private shownAt = 0
  private wanted: Mode = 'idle'
  private asked: Mode | null = null
  private deskAt = 0
  private seats: Seat[] = []
  private extra = 0
  private mail: (Mail & { at: number }) | null = null
  private lastMail = 0
  private beat: Playing | null = null
  private lastBeat = 0
  private lastTyped = 0
  private typedAt = -TYPED_MS
  private activeAt = 0
  private isStuck = false
  private isFull = false

  /** Takes the scene as the session tells it; `isStill` skips every motion. */
  sync(scene: Scene, isStill: boolean) {
    const isFirst = this.asked === null
    this.isStuck = scene.isStuck
    this.isFull = scene.isFull
    this.extra = scene.extra

    if (scene.mode !== this.asked) {
      this.asked = scene.mode
      this.wanted = scene.mode === 'done' && (isFirst || isStill) ? 'idle' : scene.mode
      this.activeAt = this.t
    }

    this.seat(scene.agents, isFirst, isStill)

    if (scene.mail !== null && scene.mail.count !== this.lastMail) {
      this.lastMail = scene.mail.count
      this.mail = isFirst || isStill ? null : { ...scene.mail, at: this.t }
    }

    if (scene.beat !== null && scene.beat.count !== this.lastBeat) {
      this.lastBeat = scene.beat.count

      // On coming into view, only the greeting is news.
      if (!isStill && (!isFirst || scene.beat.kind === 'hello')) {
        this.play(scene.beat.kind)
      }
    }

    if (scene.typed !== this.lastTyped) {
      this.lastTyped = scene.typed
      this.typedAt = isFirst || isStill ? -TYPED_MS : this.t
      this.activeAt = this.t
    }

    if (isStill) {
      this.beat = null
      this.typedAt = this.t - TYPED_MS
    }

    if (isFirst || isStill) {
      this.show(this.wanted)
      this.deskAt = this.t - RISE_MS
    }

    this.settle()
  }

  poke() {
    this.play('poke')
  }

  advance(ms: number) {
    this.t += ms

    if (this.isBusy()) {
      this.activeAt = this.t
    }

    this.settle()
  }

  /** Milliseconds between frames: the less goes on, the more. */
  pace() {
    const age = this.t - this.shownAt

    if (this.isBusy()) {
      const isLong =
        age > LONG_MS && this.beat === null && this.mail === null && !this.isTyping()

      return isLong ? LONG_FRAME_MS : FRAME_MS
    }

    return this.shown === 'idle' && !this.isAsleep() ? GLANCE_MS : AMBIENT_MS
  }

  isResting() {
    return this.shown === 'idle' && !this.isBusy()
  }

  /** The drawing; `sunk` dots of it are behind the message box. */
  rects(sunk = 0): Rect[] {
    const seated = this.sitting()

    const drawing = [
      ...seated.flatMap((seat, slot) => this.agent(seat, slot)),
      ...(this.extra > 0 ? crowd(this.extra, agentX(Math.max(0, seated.length - 1)) - 16) : []),
      ...this.main(),
      ...this.flight(seated),
    ]

    return clip(drawing, sunk).slice(0, MAX_RECTS)
  }

  private isBusy() {
    const isSteady =
      this.shown === 'idle' ||
      ((this.shown === 'fault' || this.shown === 'limit') &&
        this.t - this.shownAt >= STORM_MS)

    return (
      !isSteady ||
      this.wanted !== this.shown ||
      this.beat !== null ||
      this.mail !== null ||
      this.isTyping() ||
      this.sitting().length > 0
    )
  }

  private isTyping() {
    return this.t - this.typedAt < TYPED_MS
  }

  private isAsleep() {
    return this.shown === 'idle' && this.t - this.activeAt >= SLEEP_MS
  }

  private play(kind: Playing['kind']) {
    // What was typed has been sent: there is nothing more to take down.
    if (kind === 'sent') {
      this.typedAt = this.t - TYPED_MS
    }

    this.beat = { kind, at: this.t }
    this.activeAt = this.t
  }

  private seat(agents: readonly Agent[], isFirst: boolean, isStill: boolean) {
    const known = new Map(this.seats.map(seat => [seat.id, seat]))

    this.seats = agents.flatMap((agent): Seat[] => {
      const seat = known.get(agent.id)

      if (agent.isDone && (seat === undefined || isStill)) {
        return []
      }

      const isNew = seat === undefined || (seat.leftAt !== null && !agent.isDone)
      const start = isFirst || isStill ? this.t - RISE_MS : this.t

      return [
        {
          ...agent,
          at: isNew ? start : seat.at,
          leftAt: agent.isDone ? (seat?.leftAt ?? this.t) : null,
        },
      ]
    })
  }

  private show(mode: Mode) {
    if (isScreen(mode) && !isScreen(this.shown)) {
      this.deskAt = this.t
    }

    this.shown = mode
    this.shownAt = this.t
  }

  private settle() {
    const age = this.t - this.shownAt

    if (this.shown === 'done' && this.wanted === 'done' && age >= DONE_MS) {
      this.wanted = 'idle'
    }

    if (this.beat !== null && this.t - this.beat.at >= BEAT_MS[this.beat.kind]) {
      this.beat = null
    }

    const hold = !isScreen(this.shown)
      ? 0
      : this.wanted === 'think'
        ? DESK_MS
        : isScreen(this.wanted)
          ? SCREEN_MS
          : 0

    // A cross or a tick on the monitor is seen out before the desk goes.
    const isTelling =
      isScreen(this.shown) &&
      this.wanted === 'think' &&
      ['error', 'pass', 'fixed'].includes(this.beat?.kind ?? '')

    if (this.wanted !== this.shown && age >= hold && !isTelling) {
      this.show(this.wanted)
    }

    if (this.mail !== null && this.t - this.mail.at >= FLY_MS + READ_MS) {
      this.mail = null
    }

  }

  private sitting() {
    return this.seats.filter(
      seat => seat.leftAt === null || this.t - seat.leftAt < LEAVE_MS,
    )
  }

  private main(): Rect[] {
    return isScreen(this.shown) ? this.desk(this.shown) : this.onFoot()
  }

  /** How far the running beat is, 0 to 1. */
  private progress() {
    return this.beat === null ? 0 : (this.t - this.beat.at) / BEAT_MS[this.beat.kind]
  }

  /** A start: a quick shake to both sides. */
  private shake() {
    const age = this.beat?.kind === 'error' ? this.t - this.beat.at : 480

    return age >= 480 ? 0 : Math.floor(age / 120) % 2 === 0 ? 1 : -1
  }

  private desk(screen: Screen): Rect[] {
    const age = this.t - this.shownAt
    const kind = this.beat?.kind
    const p = this.progress()
    const rise = Math.min(1, (this.t - this.deskAt) / RISE_MS)
    const sunk = Math.round((rise - 1) * STAGE_HEIGHT)
    const sign: Sign | null =
      kind === 'error' ? 'cross' : kind === 'pass' || kind === 'fixed' ? 'tick' : null
    const look: Look | null =
      kind === 'error'
        ? 'wide'
        : sign === 'tick' || kind === 'poke' || kind === 'ship'
          ? 'happy'
          : null

    return [
      ...move(monitor(screen, age, sign), 0, sunk),
      ...(this.isStuck ? smoke(this.t) : []),
      ...move(typing(this.t, look, age > MUG_MS && !this.isStuck), this.shake(), 0),
      ...(this.isStuck ? sweat(this.t, 22) : []),
      ...(kind === 'error' ? bang() : []),
      ...(kind === 'fixed' ? star(p) : []),
      ...(kind === 'ship' ? rocket(p, 34) : []),
      ...(kind === 'poke' ? heart(p) : []),
    ]
  }

  private onFoot(): Rect[] {
    const kind = this.beat?.kind
    const p = this.progress()

    switch (kind) {
      case 'error':
        return [...move(standing('wide', 0, [3, 3]), this.shake(), 0), ...bang()]
      case 'hello':
        return standing('happy', 0, [0, Math.floor(p * 7) % 2 === 0 ? 8 : 4])
      case 'sent':
        return [
          ...standing('open', 0, [6, 6]),
          ...move(letter(), 15, Math.round(36 - Math.min(1, p * 1.5) * 16)),
        ]
      case 'stopped':
        return [...standing('wide', 2, [0, 4]), ...stopSign()]
      case 'low':
        return [...standing('open', 2), ...sweat(this.t, 16), ...battery(this.t)]
      case 'fixed':
      case 'pass':
        return [...standing('happy', 0, [6, 6]), ...star(p)]
      case 'ship':
        return [...standing('happy', 2, [0, 6]), ...rocket(p, 42)]
      case 'poke':
        return [
          ...move(standing('happy', 0), 0, Math.round(Math.sin(p * Math.PI) * 5)),
          ...heart(p),
        ]
      default:
        return this.isTyping() && this.shown !== 'compact' ? this.listen() : this.stand()
    }
  }

  private listen(): Rect[] {
    return [
      ...standing(this.t % 3600 > 3400 ? 'shut' : 'open', 3, [0, 2]),
      ...notes(this.t),
    ]
  }

  private stand(): Rect[] {
    const age = this.t - this.shownAt
    const blink = this.t % 3600 > 3400 ? 'shut' : 'open'
    const papers = this.isFull ? pile(0) : []

    switch (this.shown) {
      case 'think':
        return [
          ...papers,
          ...standing(blink, 2),
          ...bubble(age),
          ...(this.isStuck ? sweat(this.t, 16) : []),
        ]
      case 'retry':
        return [...papers, ...standing(blink, 2), ...plugs(age)]
      case 'compact':
        return [...standing('shut', 0, [0, Math.floor(age / 480) % 2 === 1 ? 2 : 8]), ...press(age)]
      case 'fault':
        return [...move(standing('dead', 0), 0, -4), ...storm(age)]
      case 'limit':
        return [...standing(blink, 2), ...hourglass(age)]
      case 'done': {
        const p = Math.min(1, age / DONE_MS)
        const hop = Math.round(Math.abs(Math.sin(p * Math.PI * 2)) * 7)

        return [
          ...papers,
          ...move(standing('happy', 0), 0, hop),
          ...(p < 0.8 ? sparks(p / 0.8) : []),
        ]
      }
      default:
        return this.isAsleep()
          ? [...papers, ...move(standing('shut', 0), 0, -4), ...move(nightcap(), 0, -4), ...snore(this.t)]
          : [...papers, ...standing('open', Math.floor(this.t / GLANCE_MS) % 3 === 2 ? 2 : 0)]
    }
  }

  private agent(seat: Seat, slot: number): Rect[] {
    const x = agentX(slot)
    const gone = seat.leftAt === null ? 0 : this.t - seat.leftAt
    const isLeaving = seat.leftAt !== null
    const rise = Math.min(1, (this.t - seat.at) / RISE_MS)
    const sink = Math.max(0, (gone - 700) / 400)
    const sunk = Math.round((rise - 1 - sink) * 16)
    const isHopping = isLeaving && !seat.isFailed && gone < 700
    const hop = isHopping ? Math.round(Math.sin((gone / 700) * Math.PI) * 4) : 0
    const look = !isLeaving ? 'open' : seat.isFailed ? 'dead' : 'happy'

    return [
      ...move(laptop(seat.screen, isLeaving ? 0 : this.t + slot * 900), x, sunk),
      ...move(smallCrab(seat.hat, this.t + slot * 120, look), x, sunk + hop),
    ]
  }

  private flight(seated: readonly Seat[]): Rect[] {
    const slot = seated.findIndex(seat => seat.id === this.mail?.to)

    if (this.mail === null || slot < 0) {
      return []
    }

    const age = this.t - this.mail.at
    const target = agentX(slot) + 12

    if (age >= FLY_MS) {
      return move(letter(), target, 7)
    }

    const p = age / FLY_MS
    const x = Math.round(6 + (target - 6) * p)
    const y = Math.round(24 + (10 - 24) * p + Math.sin(p * Math.PI) * 14)

    return move(plane(), x, y)
  }
}
