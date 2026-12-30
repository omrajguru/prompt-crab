import type { Screen } from '../types/index.d.ts'

const PROSE_FILE = /\.(md|mdx|txt|rst|docx?|html?)\b/i
const EDITS = new Set(['Edit', 'Write', 'NotebookEdit'])
const READS = new Set(['Read', 'Grep', 'Glob', 'LSP', 'Skill', 'ToolSearch', 'ReadMcpResourceTool'])
const WEB = /^Web(Fetch|Search)$|browser|chrome|web_|navigate/i
const LIST = /^(TodoWrite|Task(Create|Update|List|Get))$|update_plan/
const IMAGE = /image|figma|canva|paper|design|screenshot|widget|artifact/i
const COMMANDS: readonly (readonly [RegExp, Screen])[] = [
  [/\b(npm|pnpm|yarn|bun|pip3?|uv|cargo|brew|winget|apt(-get)?|docker)\s+(i|install|add|ci|sync|update|build|pull)\b|\bbuild\b/, 'pack'],
  [/\b(test|tests|vitest|jest|pytest|tsc|lint|eslint|biome|typecheck|validate|playwright)\b/, 'test'],
  [/(^|[;&|]\s*)(git|gh)\s/, 'git'],
  [/(^|[;&|]\s*)(curl|wget)\s/, 'web'],
  [/^\s*(cat|ls|head|tail|less|rg|grep|find|sed -n|Get-Content|Get-ChildItem|Select-String)\b/, 'read'],
]

export const editScreen = (file: string): Screen => (PROSE_FILE.test(file) ? 'doc' : 'code')

/** What a call is about, by its tool and the head of its command. */
export const screenOf = (tool: string, input: Record<string, unknown>): Screen => {
  if (EDITS.has(tool)) {
    return editScreen(String(input.file_path ?? input.notebook_path ?? ''))
  }

  if (tool === 'Bash' || tool === 'PowerShell') {
    const command = String(input.command ?? '').slice(0, 400)

    return COMMANDS.find(([pattern]) => pattern.test(command))?.[1] ?? 'shell'
  }

  if (READS.has(tool)) {
    return 'read'
  }

  if (LIST.test(tool)) {
    return 'list'
  }

  if (WEB.test(tool)) {
    return 'web'
  }

  return IMAGE.test(tool) ? 'image' : tool.startsWith('mcp__') ? 'chat' : 'shell'
}

export const isPush = (input: Record<string, unknown>) =>
  /\bgit\s+push\b|\bgh\s+pr\s+create\b/.test(String(input.command ?? '').slice(0, 400))

/** An error that is the person's own no is no trouble. */
export const isDeclined = (text: string) =>
  /user (doesn't|does not|didn't) want|rejected|interrupted|cancelled/i.test(text.slice(0, 300))
