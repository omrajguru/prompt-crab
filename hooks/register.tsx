import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Agent, BeatKind, Mode, Scene } from '../types'
import {
  AGENT_PITCH,
  DOTS_PER_COLUMN,
  DOTS_PER_ROW,
  HAT_COUNT,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  agentX,
} from './sprites'
import { editScreen, isDeclined, isPush, screenOf } from './tool-classifier'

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
const scene = atom({ plugin: 'prompt-crab', key: 'scene' } as const, EMPTY, {
  shape: 'scene-2',
})

const ROWS = STAGE_HEIGHT / DOTS_PER_ROW
const RIGHT = 3
/** The least time between two writes: what happens in between is one. */
const WRITE_MS = 120
const TYPED_MS = 1200
const LEAVE_MS = 2000
const MAX_AGENTS = 12
const MAX_FAILURES = 5
/** Where a prompt of the person's own comes from, not a task's or a peer's. */
const PERSON = new Set<string>(['composer', 'bridge', 'sdk'])
const EDIT_WORDS = /^(edit|writ|creat|updat)/i
const RETRY_WORDS = /retry|overload|reconnect|offline/i
/** Modes that outlast the turn. */
const AFTER_TURN = new Set<Mode>(['done', 'fault', 'limit', 'compact'])
/** Of two beats in one write, the later here is the one played. */
const BEATS: readonly BeatKind[] = ['hello', 'sent', 'pass', 'fixed', 'low', 'ship', 'stopped', 'error']

type Dollar = Parameters<typeof update>[0] & {
  clock: { after: (ms: number, fn: () => void) => unknown }
}

// The scene is kept here and copied out, so an event costs a few assignments
// however many come at once.
let now: Scene = EMPTY
let written: Scene = EMPTY
let writtenAt = 0
let isQueued = false
let isWriting = false
let failures = 0

const running = new Set<string>()
/** Agents at work past the ones that are drawn. */
const waiting = new Set<string>()
let isTurn = false
let isSweeping = false
let typedAt = 0
let streak = 0
let failedTool = ''
let wasLow = false

function write($: Dollar) {
  const next = now

  if (isWriting || next === written || failures >= MAX_FAILURES) {
    return
  }

  isWriting = true
  written = next
  writtenAt = Date.now()
  // Unawaited: no tool call, key or turn waits for a drawing.
  void update($, scene, () => next)
    .then(
      () => {
        failures = 0
      },
      () => {
        failures += 1
      },
    )
    .then(() => {
      isWriting = false

      if (now !== written) {
        push($, 1)
      }
    })
}

/** Has the scene written: at once, or with what else comes in the next moment. */
function push($: Dollar, least: number) {
  if (isQueued) {
    return
  }

  const wait = Math.max(least, writtenAt + WRITE_MS - Date.now())

  if (wait <= 0 && !isWriting) {
    write($)

    return
  }

  isQueued = true
  $.clock.after(Math.max(1, wait), () => {
    isQueued = false
    write($)
  })
}

function set($: Dollar, part: Partial<Scene>, least = 0) {
  now = { ...now, ...part }
  push($, least)
}

function show($: Dollar, mode: Mode, least = 0) {
  if (mode !== now.mode) {
    set($, { mode }, least)
  }
}

function play($: Dollar, kind: BeatKind) {
  const pending = now.beat !== written.beat ? now.beat : null

  if (pending === null || BEATS.indexOf(kind) >= BEATS.indexOf(pending.kind)) {
    set($, { beat: { kind, count: (now.beat?.count ?? 0) + 1 } })
  }
}

function typed($: Dollar) {
  const at = Date.now()

  if (at - typedAt >= TYPED_MS) {
    typedAt = at
    set($, { typed: now.typed + 1 })
  }
}

function setAgent($: Dollar, id: string, part: Partial<Agent>) {
  const agent = now.agents.find(one => one.id === id)
  const isSame =
    agent === undefined ||
    Object.entries(part).every(([key, value]) => agent[key as keyof Agent] === value)

  if (!isSame) {
    set($, { agents: now.agents.map(one => (one.id === id ? { ...one, ...part } : one)) })
  }
}

function addAgent($: Dollar, id: string, name: string) {
  const others = now.agents.filter(one => one.id !== id)

  if (others.length >= MAX_AGENTS) {
    waiting.add(id)
    set($, { extra: waiting.size })

    return
  }

  waiting.delete(id)
  const worn = new Set(others.filter(one => !one.isDone).map(one => one.hat))
  const hats = Array.from({ length: HAT_COUNT }, (_, i) => i)
  const agent: Agent = {
    id,
    name,
    hat: hats.find(one => !worn.has(one)) ?? others.length % HAT_COUNT,
    screen: 'shell',
    isDone: false,
    isFailed: false,
  }
  set($, { agents: [...others, agent], extra: waiting.size })
}

function endAgent($: Dollar, id: string, isFailed: boolean) {
  if (waiting.delete(id)) {
    set($, { extra: waiting.size })

    return
  }

  setAgent($, id, { isDone: true, isFailed })

  if (isSweeping) {
    return
  }

  // One timer clears every seat whose agent has hopped and left.
  isSweeping = true
  $.clock.after(LEAVE_MS, () => {
    isSweeping = false
    set($, { agents: now.agents.filter(one => !one.isDone) })

    for (const next of [...waiting].slice(0, MAX_AGENTS - now.agents.length)) {
      waiting.delete(next)
      addAgent($, next, '')
    }
  })
}

type Ran = { deny?: string | undefined; isError?: boolean | undefined; text?: string | undefined }

/** What a finished call was: trouble, trouble got over, or good news. */
function judge($: Dollar, tool: string, input: Record<string, unknown>, ran: Ran) {
  if (ran.deny !== undefined || (ran.isError === true && isDeclined(ran.text ?? ''))) {
    return
  }

  if (ran.isError === true) {
    streak += 1
    failedTool = tool
    play($, 'error')

    if (streak >= 3 && !now.isStuck) {
      set($, { isStuck: true })
    }

    return
  }

  if (streak > 0 && tool === failedTool) {
    calm($)
    play($, 'fixed')
  } else if (isPush(input)) {
    play($, 'ship')
  } else if (now.mode === 'test') {
    play($, 'pass')
  }
}

function calm($: Dollar) {
  streak = 0

  if (now.isStuck) {
    set($, { isStuck: false })
  }
}

function widthFor(agents: number, extra: number) {
  const dots = agents === 0 ? 0 : -agentX(agents - 1)

  return Math.ceil((STAGE_WIDTH + dots + (extra > 0 ? 18 : 0)) / DOTS_PER_COLUMN)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // A terminal draws none of this, so nothing there waits on a hook.
    if (e.surface === 'terminal') {
      return next(e)
    }

    now = await read($, scene)
    written = now

    // The text is neither read nor kept: only that there was an edit.
    on('prompt.edit', ($, e, next) => {
      typed($)

      return next(e)
    })

    on('prompt.submit', ($, e, next) => {
      if (e.isMeta !== true && PERSON.has(e.origin.kind)) {
        typedAt = 0
        play($, 'sent')
      }

      return next(e)
    })

    on('turn.start', ($, e, next) => {
      if (e.agentId !== undefined) {
        setAgent($, e.agentId, { isDone: false, isFailed: false })
      } else {
        isTurn = true
        failures = 0
        running.clear()
        calm($)
        show($, 'think')
      }

      return next(e)
    })

    on('turn.complete', ($, e, next) => {
      const isFailed = e.reason === 'error' || e.reason === 'refusal'

      if (e.agentId !== undefined) {
        endAgent($, e.agentId, isFailed)
      } else {
        isTurn = false
        running.clear()
        calm($)

        // `limit` says more than `fault`, and may have come first.
        if (!isFailed || now.mode !== 'limit') {
          show($, isFailed ? 'fault' : e.reason === 'answer' ? 'done' : 'idle')
        }
      }

      return next(e)
    })

    on('classic.StopFailure', ($, e, next) => {
      const isLimit = ['rate_limit', 'overloaded', 'billing_error'].includes(e.error)
      show($, isLimit ? 'limit' : 'fault')

      return next(e)
    })

    on('session.stop', ($, e, next) => {
      if (e.isTurnRunning) {
        play($, 'stopped')
      }

      return next(e)
    })

    on('session.compact', async ($, e, next) => {
      if (e.trigger === 'precompute' || e.agentId !== undefined) {
        return next(e)
      }

      show($, 'compact')

      try {
        return await next(e)
      } finally {
        if (now.mode === 'compact') {
          show($, isTurn ? 'think' : 'done')
        }
      }
    })

    on('session.measure', ($, e, next) => {
      const isFull = (e.context.percent ?? 0) >= 85
      const isLow = e.rateLimits.some(limit => limit.percentUsed >= 90)

      if (isFull !== now.isFull) {
        set($, { isFull })
      }

      if (isLow && !wasLow) {
        play($, 'low')
      }

      wasLow = isLow

      return next(e)
    })

    on('agent.spawn', async ($, e, next) => {
      const started = await next(e)

      if (started.agentId !== undefined) {
        addAgent($, started.agentId, e.name ?? '')
      }

      return started
    })

    on('tool.call', async ($, e, next) => {
      const input: Record<string, unknown> = { ...e }
      const screen = screenOf(e.tool, input)

      if (e.agentId !== undefined) {
        setAgent($, e.agentId, { screen })

        return next(e)
      }

      if (e.tool === 'SendMessage') {
        const working = now.agents.filter(one => !one.isDone)
        const to =
          working.find(
            one => one.id === input.to || (one.name !== '' && one.name === input.to),
          ) ?? working[0]

        if (to !== undefined) {
          set($, { mail: { to: to.id, count: (now.mail?.count ?? 0) + 1 } })
        }
      }

      running.add(e.tool_use_id)
      show($, screen)

      try {
        const ran = await next(e)
        judge($, e.tool, input, ran)

        return ran
      } finally {
        // Gone already when the turn ended first: then its end has the say.
        if (running.delete(e.tool_use_id) && running.size === 0) {
          show($, isTurn ? 'think' : 'idle')
        }
      }
    })

    if (now.beat === null) {
      play($, 'hello')
    }

    return next(e)
  })

  // The line that says what Claude is doing. It is asked again when that
  // changes, not as words stream, so this costs nothing while a reply runs.
  on('ui.render', { component: 'Spinner', surface: 'desktop' }, ($, e, next) => {
    const { mode: step, word, message } = e.props
    const heard: Mode | null = RETRY_WORDS.test(message ?? '')
      ? 'retry'
      : step === 'responding'
        ? 'doc'
        : step === 'thinking'
          ? 'think'
          : step === 'tool-use' && EDIT_WORDS.test(word)
            ? editScreen(word)
            : null

    if (heard !== null && isTurn && running.size === 0) {
      // A drawing may not write state: a timer does, once this one is done.
      show($, heard, 1)
    }

    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt', surface: 'desktop' }, async ($, e, next) => {
    const { floatColumns, floatRows, isWorking, view } = e.props
    const room = floatColumns - RIGHT

    if (room < widthFor(0, 0) || floatRows < ROWS) {
      return next(e)
    }

    const stored = await read($, scene)
    const spare = (room * DOTS_PER_COLUMN - STAGE_WIDTH - 54) / AGENT_PITCH + 1
    const seats = Math.max(0, Math.min(HAT_COUNT, Math.floor(spare)))
    const agents = stored.agents.slice(0, seats)
    const extra =
      seats === 0 ? 0 : stored.extra + stored.agents.slice(seats).filter(one => !one.isDone).length
    const columns = Math.min(room, widthFor(agents.length, extra))
    const mode = isWorking || AFTER_TURN.has(stored.mode) ? stored.mode : 'idle'
    const shown: Scene = { ...stored, agents, extra, mode }
    const { Box, Client } = $.ui.resolve(e)

    return (
      <Box width={0} height={0}>
        <Box position="absolute" anchor="above" right={RIGHT} width={columns} height={ROWS}>
          <Client
            key="crab"
            module="./crab-view.tsx"
            props={{ scene: shown, columns, isHidden: view.isScrolledBack === true }}
            width={columns}
            height={ROWS}
          />
        </Box>
      </Box>
    )
  })
}
