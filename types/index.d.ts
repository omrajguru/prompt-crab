/** What is on the crab's monitor. */
export type Screen =
  | 'code'
  | 'doc'
  | 'shell'
  | 'read'
  | 'web'
  | 'test'
  | 'list'
  | 'git'
  | 'pack'
  | 'chat'
  | 'image'
/** What it is doing until told otherwise. */
export type Mode =
  | 'idle'
  | 'think'
  | 'done'
  | 'compact'
  | 'retry'
  | 'fault'
  | 'limit'
  | Screen
/** A short reaction played over the mode. */
export type BeatKind =
  | 'hello'
  | 'sent'
  | 'fixed'
  | 'pass'
  | 'ship'
  | 'low'
  | 'stopped'
  | 'error'
export type Beat = { kind: BeatKind; count: number }
export type Agent = {
  id: string
  name: string
  hat: number
  screen: Screen
  isDone: boolean
  isFailed: boolean
}
/** `count` grows with each message, so two to one agent are two flights. */
export type Mail = { to: string; count: number }
export type Scene = {
  mode: Mode
  agents: Agent[]
  /** Agents at work that have no seat. */
  extra: number
  mail: Mail | null
  beat: Beat | null
  /** Grows while the person types; never what they type. */
  typed: number
  isStuck: boolean
  isFull: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'prompt-crab': { scene: Shaped<Scene> }
  }
}
