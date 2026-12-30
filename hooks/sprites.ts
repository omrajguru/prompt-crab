import type { Screen } from '../types/index.d.ts'

/**
 * One filled rectangle: x from the desk's left edge, y up from the message
 * box, both in dots. A dot is 2 CSS pixels; the crab is drawn in pairs of them.
 */
export type Rect = readonly [x: number, y: number, wide: number, tall: number, color: string]

/** The desktop's cell: 13px mono type on a 16px line. */
export const DOTS_PER_COLUMN = 3.9
export const DOTS_PER_ROW = 8
export const STAGE_WIDTH = 78
export const STAGE_HEIGHT = 48
export const AGENT_PITCH = 38
export const agentX = (slot: number) => -54 - AGENT_PITCH * slot

const SKIN = '#d97757'
const SKIN_DARK = '#bf5d3e'
const INK = '#1a1a1a'
const METAL = '#7f9488'
const LIGHT = '#cbd6cf'
const PAPER = '#f4f1ea'
const GREY = '#8f9893'
const BLUE = '#61a5f0'
const GREEN = '#56cc82'
const MINT = '#86cfac'
const YELLOW = '#efb842'
const RED = '#e0606b'
const RED_DARK = '#5c2430'
const NIGHT = '#22303c'
const BLACK = '#0a0a0a'
const GROUND: Record<Screen, string> = {
  code: NIGHT,
  doc: PAPER,
  shell: BLACK,
  read: PAPER,
  web: PAPER,
  test: BLACK,
  list: PAPER,
  git: NIGHT,
  pack: BLACK,
  chat: NIGHT,
  image: '#9fcdf2',
}
const HATS = [YELLOW, '#2f8a62', BLUE, '#b98af0', '#ee7fb0'] as const
export const HAT_COUNT = HATS.length

const at = (list: readonly number[], i: number) => list[i % list.length] ?? 0

export const move = (rects: readonly Rect[], dx: number, dy: number): Rect[] =>
  rects.map(([x, y, wide, tall, color]) => [x + dx, y + dy, wide, tall, color])

export type Look = 'open' | 'shut' | 'happy' | 'wide' | 'dead'

const eyes = (xs: readonly number[], top: number, look: Look): Rect[] =>
  xs.flatMap((x): Rect[] => {
    switch (look) {
      case 'happy':
        return [
          [x - 1, top - 3, 1, 1, INK],
          [x, top - 2, 2, 1, INK],
          [x + 2, top - 3, 1, 1, INK],
        ]
      case 'wide':
        return [
          [x - 1, top - 4, 4, 5, PAPER],
          [x, top - 3, 2, 3, INK],
        ]
      case 'dead':
        return [
          [x - 1, top - 1, 1, 1, INK],
          [x + 1, top - 1, 1, 1, INK],
          [x, top - 2, 1, 1, INK],
          [x - 1, top - 3, 1, 1, INK],
          [x + 1, top - 3, 1, 1, INK],
        ]
      case 'shut':
        return [[x, top - 3, 2, 1, INK]]
      default:
        return [[x, top - 4, 2, 4, INK]]
    }
  })

/** `arms` are how far the left and the right one are raised. */
export const standing = (
  look: Look,
  glance: number,
  arms: readonly [left: number, right: number] = [0, 0],
): Rect[] => [
  [8, 4, 24, 16, SKIN],
  [4, 8 + arms[0], 4, 4, SKIN],
  [32, 8 + arms[1], 4, 4, SKIN],
  [10, 0, 2, 4, SKIN],
  [14, 0, 2, 4, SKIN],
  [24, 0, 2, 4, SKIN],
  [28, 0, 2, 4, SKIN],
  ...eyes([12 + glance, 26 + glance], 17, look),
]

const cloud: readonly Rect[] = [
  [18, 22, 2, 2, LIGHT],
  [20, 25, 3, 3, LIGHT],
  [4, 30, 20, 10, LIGHT],
  [2, 31, 24, 8, LIGHT],
]

/** The thought: one to three dots. A long one has an idea now and then. */
export const bubble = (t: number): Rect[] => {
  if (t > 15000 && t % 6000 < 2400) {
    return [
      ...cloud,
      [12, 34, 5, 4, YELLOW],
      [13, 38, 3, 1, YELLOW],
      [13, 32, 3, 1, GREY],
    ]
  }

  const dots = (Math.floor(t / 400) % 3) + 1

  return [...cloud, ...[7, 12, 17].slice(0, dots).map((x): Rect => [x, 33, 3, 3, INK])]
}

/** The line to the service is down: two plugs that try to meet. */
export const plugs = (t: number): Rect[] => {
  const gap = Math.floor(t / 480) % 2

  return [
    ...cloud,
    [4, 34, 4, 1, INK],
    [8 - gap + 1, 33, 3, 3, INK],
    [15 + gap, 33, 3, 3, INK],
    [18 + gap, 34, 4 - gap, 1, INK],
    ...(gap === 0 ? [[13, 34, 1, 2, RED] as Rect] : []),
  ]
}

/** At the keyboard. With a mug, one hand types and the other sips. */
export const typing = (t: number, look: Look | null, hasMug: boolean): Rect[] => {
  const isLeft = Math.floor(t / 240) % 2 === 0
  const lift = Math.floor(t / 480) % 2
  const blink = t % 3600 > 3400 ? 'shut' : 'open'
  const hand = (x: number, isDown: boolean): Rect => [x, isDown ? 5 : 8, 4, 4, SKIN_DARK]

  return [
    [8, 6, 24, 18 + lift, SKIN],
    [4, 11, 32, 4, SKIN],
    ...eyes([15, 27], 20 + lift, look ?? blink),
    [0, 0, 40, 2, METAL],
    [0, 2, 40, 4, LIGHT],
    ...Array.from({ length: 9 }, (_, i): Rect => [3 + 4 * i, 4, 2, 1, METAL]),
    hand(4, isLeft),
    ...(hasMug
      ? ([
          [32, 9, 6, 6, PAPER],
          [38, 10, 2, 3, PAPER],
          [33, 14, 4, 1, SKIN_DARK],
          [34 + lift, 17, 1, 2, GREY],
          [36 - lift, 19, 1, 2, GREY],
        ] as Rect[])
      : [hand(32, !isLeft)]),
  ]
}

type Run = readonly [color: string, width: number]
const run = (x: number, y: number, tall: number, gap: number, runs: readonly Run[]): Rect[] => {
  let left = x

  return runs.map(([color, w]): Rect => {
    const rect: Rect = [left, y, w, tall, color]
    left += w + gap

    return rect
  })
}

const CODE: readonly (readonly [indent: number, runs: readonly Run[]])[] = [
  [0, [[BLUE, 6], [LIGHT, 10]]],
  [3, [[MINT, 19]]],
  [3, [[MINT, 4], [LIGHT, 7]]],
  [6, [[BLUE, 6], [LIGHT, 9]]],
  [6, [[YELLOW, 7], [LIGHT, 11]]],
  [3, [[MINT, 4], [LIGHT, 9]]],
]
const EDITED = [1, 4, 2, 3]
const EDIT_MS = 2800

/** A line goes red, is taken out, and is typed again; then the next one. */
const code = (t: number): Rect[] => {
  const edited = at(EDITED, Math.floor(t / EDIT_MS))
  const age = t % EDIT_MS

  return CODE.flatMap(([indent, runs], row): Rect[] => {
    const y = 22 - 4 * row
    const x = 2 + indent
    const width = runs.reduce((sum, [, w]) => sum + w + 1, -1)

    if (row !== edited || age > 2200) {
      return run(x, y, 2, 1, runs)
    }

    if (age < 800) {
      return [
        [1, y - 1, 30, 4, RED_DARK],
        [x, y, width, 2, RED],
      ]
    }

    const typed = Math.min(width, Math.floor((age - 800) / 60))

    return [
      ...(typed > 0 ? [[x, y, typed, 2, MINT] as Rect] : []),
      [x + typed + 1, y, 1, 2, PAPER],
    ]
  })
}

const PROSE = [16, 14, 27, 24, 27, 12, 25, 20, 27, 9]
const LINE_MS = 1100

const doc = (t: number): Rect[] => {
  const line = Math.floor(t / LINE_MS) + 3
  const first = Math.max(0, line - 5)

  return Array.from({ length: line - first + 1 }, (_, i): Rect[] => {
    const row = first + i
    const y = 22 - 4 * i
    const width = at(PROSE, row)
    const color = row % PROSE.length === 1 ? SKIN : '#9aa59e'

    if (row < line) {
      return [[2, y, width, 2, color]]
    }

    const typed = Math.max(1, Math.round(width * ((t % LINE_MS) / LINE_MS)))

    return [
      [2, y, typed, 2, color],
      [3 + typed, y, 1, 2, INK],
    ]
  }).flat()
}

const OUTPUT: readonly (readonly Run[])[] = [
  [],
  [[YELLOW, 2], [GREY, 5], [GREY, 9], [GREY, 4]],
  [[GREY, 6], [GREY, 3], [GREY, 5]],
  [[GREY, 3], [GREY, 8], [GREY, 2], [GREY, 7]],
  [[GREEN, 5], [GREY, 4], [GREY, 4], [GREY, 8]],
]

const shell = (t: number): Rect[] => {
  const top = Math.floor(t / 480)

  return Array.from({ length: 6 }, (_, i): Rect[] => {
    const y = 22 - 4 * i
    const runs = OUTPUT[(top + i) % OUTPUT.length] ?? []

    return runs.length > 0
      ? run(2, y, 2, 1, runs)
      : [
          [2, y + 2, 1, 1, GREEN],
          [3, y + 1, 1, 1, GREEN],
          [2, y, 1, 1, GREEN],
          ...run(6, y, 2, 1, [[PAPER, 3], [PAPER, 4], [PAPER, 6]]),
        ]
  }).flat()
}

const INK_LINE = '#9aa59e'

/** A page, and the marker that goes down it line by line. */
const reading = (t: number): Rect[] => {
  const page = Math.floor(t / 3600)
  const row = Math.floor((t % 3600) / 600)

  return [
    [1, 21 - 4 * row, 30, 4, '#f3d98a'],
    ...Array.from(
      { length: 6 },
      (_, i): Rect => [2, 22 - 4 * i, at(PROSE, page * 3 + i), 2, INK_LINE],
    ),
  ]
}

/** A page that loads under the browser's bar, then scrolls. */
const web = (t: number): Rect[] => {
  const age = t % 4200
  const scroll = age < 1500 ? 0 : Math.floor((age - 1500) / 450)
  const blocks: readonly Rect[] = [
    [2, 11, 11, 7, BLUE],
    [15, 16, 14, 2, INK_LINE],
    [15, 12, 10, 2, INK_LINE],
    [2, 7, 27, 2, INK_LINE],
    [2, 3, 22, 2, INK_LINE],
    [2, -1, 25, 2, SKIN],
    [2, -5, 18, 2, INK_LINE],
  ]

  return [
    ...(age < 700
      ? []
      : move(blocks, 0, scroll).filter(([, y, , tall]) => y >= 0 && y + tall <= 20)),
    [0, 21, 32, 5, METAL],
    [2, 23, 1, 1, RED],
    [4, 23, 1, 1, YELLOW],
    [6, 23, 1, 1, GREEN],
    [10, 22, 20, 3, LIGHT],
    ...(age < 1500 ? [[0, 20, Math.ceil((age / 1500) * 32), 1, GREEN] as Rect] : []),
  ]
}

/** Rows whose boxes are ticked one after the other. */
const ticks =
  (line: string, wait: string) =>
  (t: number): Rect[] => {
    const done = Math.floor(t / 520) % 8

    return [15, 21, 12, 18, 9].flatMap((w, i): Rect[] => {
      const y = 21 - 5 * i
      const color = i < done ? GREEN : i === done ? YELLOW : wait

      return [
        [2, y, 3, 3, color],
        [7, y + 1, w, 1, i < done ? line : wait],
      ]
    })
  }

/** Commits that climb a branch and the one it leaves. */
const git = (t: number): Rect[] => {
  const up = Math.floor(t / 600) % 4

  return [
    [7, 0, 1, 26, GREY],
    [15, 6, 1, 14, MINT],
    [8, 5, 7, 1, MINT],
    [8, 20, 7, 1, MINT],
    [6, 1, 3, 3, BLUE],
    [6, 21, 3, 3, BLUE],
    [14, 7 + up * 3, 3, 3, GREEN],
    ...[2, 9, 16, 22].map((y, i): Rect => [20, y, at([9, 7, 10, 6], i), 1, LIGHT]),
  ]
}

/** A bar that fills while parcels drop in. */
const pack = (t: number): Rect[] => {
  const p = (t % 3200) / 3200
  const fall = Math.floor((t % 800) / 160)

  return [
    [3, 4, 26, 4, '#333333'],
    [3, 4, Math.max(1, Math.floor(p * 26)), 4, GREEN],
    [11, 20 - fall * 2, 9, 6, '#c08a4a'],
    [15, 20 - fall * 2, 1, 6, YELLOW],
  ]
}

const chat = (t: number): Rect[] => {
  const said = (Math.floor(t / 700) % 5) + 1

  return (
    [
      [2, 19, 17, 4, LIGHT],
      [13, 13, 17, 4, SKIN],
      [2, 7, 13, 4, LIGHT],
      [17, 1, 13, 4, SKIN],
    ] as Rect[]
  ).slice(0, said)
}

/** A landscape, painted from left to right. */
const image = (t: number): Rect[] => {
  const edge = Math.min(32, Math.floor((t % 5000) / 90))
  const scene: readonly Rect[] = [
    [23, 17, 5, 5, YELLOW],
    [0, 0, 32, 6, '#3f8f5f'],
    [3, 6, 14, 4, '#3f8f5f'],
    [6, 10, 8, 4, '#3f8f5f'],
    [18, 6, 12, 3, '#57ab74'],
  ]

  return [
    ...scene.flatMap(([x, y, wide, tall, color]): Rect[] =>
      edge > x ? [[x, y, Math.min(wide, edge - x), tall, color]] : [],
    ),
    ...(edge < 32 ? [[edge, 0, 1, 26, PAPER] as Rect] : []),
  ]
}

const SCREENS: Record<Screen, (t: number) => Rect[]> = {
  code,
  doc,
  shell,
  read: reading,
  web,
  test: ticks(GREY, '#3a3a3a'),
  list: ticks(INK_LINE, '#d5cfc2'),
  git,
  pack,
  chat,
  image,
}

/** What the monitor shows for a moment in place of its screen. */
export type Sign = 'cross' | 'tick'
const SIGNS: Record<Sign, readonly Rect[]> = {
  cross: [
    [0, 0, 32, 26, RED_DARK],
    ...[0, 1, 2, 3, 4].flatMap((i): Rect[] => [
      [8 + i * 3, 5 + i * 3, 4, 4, RED],
      [20 - i * 3, 5 + i * 3, 4, 4, RED],
    ]),
  ],
  tick: [
    [0, 0, 32, 26, '#1d3b2a'],
    ...[0, 1].map((i): Rect => [8 + i * 3, 11 - i * 3, 4, 4, GREEN]),
    ...[0, 1, 2, 3].map((i): Rect => [14 + i * 3, 5 + i * 3, 4, 4, GREEN]),
  ],
}

export const monitor = (screen: Screen, t: number, sign: Sign | null): Rect[] => [
  [49, 0, 22, 4, LIGHT],
  [57, 4, 6, 10, METAL],
  [42, 14, 36, 30, METAL],
  [44, 16, 32, 26, GROUND[screen]],
  ...move(sign === null ? SCREENS[screen](t) : SIGNS[sign], 44, 16),
]

const NIGHT_LINES = [BLUE, MINT, LIGHT, YELLOW]
const PAPER_LINES = [INK_LINE, INK_LINE, SKIN, INK_LINE]
const linesOn = (ground: string) =>
  ground === BLACK ? [GREEN] : ground === NIGHT ? NIGHT_LINES : PAPER_LINES
const SMALL_WIDTHS = [11, 4, 8, 10, 6, 9]

export const laptop = (screen: Screen, t: number): Rect[] => {
  const step = Math.floor(t / 600)

  return [
    [14, 0, 20, 1, METAL],
    [14, 1, 20, 2, LIGHT],
    [17, 3, 16, 13, METAL],
    [18, 4, 14, 11, GROUND[screen]],
    ...[12, 9, 7, 5].map((y, i): Rect => {
      const lines = linesOn(GROUND[screen])
      const color = lines[(step + i) % lines.length] ?? LIGHT

      return [19, y, at(SMALL_WIDTHS, step + i), 1, color]
    }),
  ]
}

export const smallCrab = (hat: number, t: number, look: 'open' | 'happy' | 'dead'): Rect[] => {
  const color = HATS[hat % HATS.length] ?? YELLOW
  const reach = Math.floor(t / 240) % 2
  const face = (): Rect[] => {
    if (look === 'open') {
      return [
        [4, 7, 1, 2, INK],
        [10, 7, 1, 2, INK],
        [13, 4 + reach, 2, 2, SKIN_DARK],
      ]
    }

    const [mid, side] = look === 'happy' ? [8, 7] : [7, 8]

    return [3, 9].flatMap((x): Rect[] => [
      [x, side, 1, 1, INK],
      [x + 1, mid, 1, 1, INK],
      [x + 2, side, 1, 1, INK],
    ])
  }

  return [
    [1, 2, 12, 9, SKIN],
    [0, 5, 14, 2, SKIN],
    ...[2, 4, 9, 11].map((x): Rect => [x, 0, 1, 2, SKIN]),
    [3, 11, 8, 2, color],
    [5, 13, 4, 2, color],
    ...face(),
  ]
}

export const plane = (): Rect[] => [
  [8, 5, 3, 1, PAPER],
  [5, 4, 6, 1, PAPER],
  [2, 3, 9, 1, PAPER],
  [0, 2, 10, 1, PAPER],
  [5, 1, 4, 1, GREY],
  [7, 0, 2, 1, GREY],
]

export const letter = (): Rect[] => [
  [0, 0, 11, 12, GREY],
  [1, 1, 9, 10, PAPER],
  [2, 8, 5, 1, GREY],
  [2, 6, 6, 1, GREY],
  [2, 3, 4, 1, GREY],
]

/** Five sparks that fly out and up over `p`, 0 to 1. */
export const sparks = (p: number): Rect[] =>
  [
    [-20, 6, YELLOW],
    [-11, 13, GREEN],
    [0, 16, PAPER],
    [11, 13, BLUE],
    [20, 6, YELLOW],
  ].map(([dx, dy, color]) => [
    20 + Math.round(Number(dx) * p),
    24 + Math.round(Number(dy) * p),
    1,
    1,
    String(color),
  ])

/** Red mark over the head. */
export const bang = (): Rect[] => [
  [19, 34, 3, 8, RED],
  [19, 30, 3, 3, RED],
]

/** A drop that runs down the side of the head. */
export const sweat = (t: number, top: number): Rect[] => {
  const fall = Math.floor((t % 1200) / 240)

  return [
    [33, top - fall, 2, 2, BLUE],
    [33, top + 2 - fall, 1, 1, BLUE],
  ]
}

/** Puffs that rise off a machine in trouble. */
export const smoke = (t: number): Rect[] =>
  [0, 1, 2].map((i): Rect => {
    const p = Math.floor(((t + i * 500) % 1500) / 250)

    return [50 + i * 8 + (p % 2), 37 + p * 2, 5 - Math.floor(p / 2), 3, i === 1 ? GREY : '#6b736f']
  })

/** A thunder cloud for a turn that failed. */
export const storm = (t: number): Rect[] => [
  [9, 40, 16, 4, GREY],
  [4, 34, 27, 6, GREY],
  ...(t % 1800 < 360 || t > 4000
    ? ([
        [17, 30, 4, 4, YELLOW],
        [15, 27, 4, 3, YELLOW],
        [15, 23, 2, 4, YELLOW],
      ] as Rect[])
    : []),
]

/** Sand that runs while a limit or a busy service is waited out. */
export const hourglass = (t: number): Rect[] => {
  const sand = Math.floor(t / 1000) % 6

  return [
    [42, 18, 14, 2, METAL],
    [42, 0, 14, 2, METAL],
    [44, 12, 10, 6, LIGHT],
    [47, 8, 4, 4, LIGHT],
    [44, 2, 10, 6, LIGHT],
    [45, 12, 8, 5 - Math.min(4, sand), YELLOW],
    [48, 3, 2, 9, YELLOW],
    [45, 2, 8, 1 + Math.min(4, sand), YELLOW],
  ]
}

export const stopSign = (): Rect[] => [
  [43, 0, 2, 12, METAL],
  [39, 14, 10, 6, RED],
  [41, 12, 6, 10, RED],
  [41, 16, 6, 2, PAPER],
]

/** A note pad beside the crab: it takes down that something is being typed. */
export const notes = (t: number): Rect[] => {
  const step = Math.floor(t / 180) % 24
  const row = Math.floor(step / 8)

  return [
    [37, 3, 14, 17, GREY],
    [38, 4, 12, 15, PAPER],
    ...Array.from(
      { length: row + 1 },
      (_, i): Rect => [40, 15 - 4 * i, i < row ? 8 : (step % 8) + 1, 1, INK_LINE],
    ),
    [40 + (step % 8), 16 - 4 * row, 2, 2, YELLOW],
    [41 + (step % 8), 18 - 4 * row, 2, 3, YELLOW],
  ]
}

/** Paper piled up: the conversation is nearly out of room. */
export const pile = (squeeze: number): Rect[] =>
  Array.from({ length: 7 }, (_, i): Rect => {
    const tall = squeeze > 0 ? 1 : 2

    return [40 + ((i * 3) % 4), i * (tall + 1), 14, tall, i % 3 === 1 ? LIGHT : PAPER]
  })

/** The press that flattens the pile while the conversation is compacted. */
export const press = (t: number): Rect[] => {
  const isDown = Math.floor(t / 480) % 2 === 1
  const y = isDown ? 14 : 24

  return [...pile(isDown ? 1 : 0), [38, y, 20, 3, METAL], [46, y + 3, 4, 8, METAL]]
}

export const battery = (t: number): Rect[] => [
  [40, 4, 16, 9, METAL],
  [56, 6, 2, 5, METAL],
  [41, 5, 14, 7, BLACK],
  ...(t % 600 < 360 ? [[42, 6, 3, 5, RED] as Rect] : []),
]

export const heart = (p: number): Rect[] => {
  const y = 26 + Math.round(p * 10)

  return [
    [15, y + 4, 4, 3, RED],
    [21, y + 4, 4, 3, RED],
    [15, y + 2, 10, 3, RED],
    [17, y, 6, 2, RED],
    [19, y - 1, 2, 1, RED],
  ]
}

export const star = (p: number): Rect[] => {
  const r = p < 0.5 ? 4 : 3

  return [
    [19, 34 - r, 2, 2 * r, YELLOW],
    [20 - r, 33, 2 * r, 2, YELLOW],
    [18, 32, 4, 4, PAPER],
  ]
}

/** Work that was pushed goes up. */
export const rocket = (p: number, x: number): Rect[] => {
  const y = Math.round(p * p * 56)

  return move(
    [
      [2, 6, 6, 9, PAPER],
      [3, 15, 4, 2, RED],
      [4, 17, 2, 1, RED],
      [4, 10, 2, 2, BLUE],
      [0, 5, 2, 4, RED],
      [8, 5, 2, 4, RED],
      [3, 3 - (Math.floor(p * 20) % 2), 4, 3, YELLOW],
      [4, 1, 2, 2, SKIN],
    ],
    x,
    y,
  )
}

/** Asleep: a night cap, and letters that drift off. */
export const nightcap = (): Rect[] => [
  [7, 19, 26, 3, PAPER],
  [10, 22, 18, 3, BLUE],
  [16, 25, 13, 3, BLUE],
  [28, 22, 3, 3, PAPER],
]

export const snore = (t: number): Rect[] => {
  const p = Math.floor(t / 1000) % 3
  const x = 38 + p * 3
  const y = 20 + p * 6

  return [
    [x, y + 4, 5, 1, LIGHT],
    [x + 3, y + 3, 1, 1, LIGHT],
    [x + 2, y + 2, 1, 1, LIGHT],
    [x + 1, y + 1, 1, 1, LIGHT],
    [x, y, 5, 1, LIGHT],
  ]
}

/** Three dots wide, five high, each row's bits from the top. */
const DIGITS = [
  [7, 5, 5, 5, 7],
  [2, 6, 2, 2, 7],
  [7, 1, 7, 4, 7],
  [7, 1, 7, 1, 7],
  [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7],
  [7, 4, 7, 5, 7],
  [7, 1, 1, 1, 1],
  [7, 5, 7, 5, 7],
  [7, 5, 7, 1, 7],
]

/** `+12`: agents at work that have no seat. */
export const crowd = (count: number, x: number): Rect[] => [
  [x, 6, 3, 1, LIGHT],
  [x + 1, 5, 1, 3, LIGHT],
  ...[...String(Math.min(99, count))].flatMap((digit, i) =>
    (DIGITS[Number(digit)] ?? []).flatMap((bits, row): Rect[] =>
      [4, 2, 1].flatMap((bit, col): Rect[] =>
        (bits & bit) === 0 ? [] : [[x + 5 + i * 4 + col, 8 - row, 1, 1, LIGHT]],
      ),
    ),
  ),
]
