# prompt-crab

I have been working on prompt-crab, a small mod for the Code tab of the Claude desktop app. It places a pixel crab on the edge of the message box and has it act out whatever Claude is doing at that moment, whether that is thinking, editing a file, running tests or waiting out a usage limit. The idea and the original look come from a post by Sk Akram.[^1]

![A grid of every animation in the mod, each with a caption that says when it plays](media/reactions.gif)

## Why it exists

Claude can work for several minutes at a time, and the interface describes that work in a short line of text. The text is accurate, but it has to be read. A figure at the edge of your vision can be understood without reading, so you can tell that a command has failed, or that the tests have passed, while your attention stays on something else.

## What it reacts to

At a desk, the monitor shows the kind of work under way. There are separate screens for code, prose, commands, reading, browsing, tests, to-do lists, git, installs, connectors and images. The other reactions belong to particular moments:

| When | What the crab does |
| --- | --- |
| You type | It takes notes on a pad. |
| You send a message | It catches the letter. |
| You click it | It hops, and a heart appears. |
| A tool fails | It jumps, and the monitor shows a red cross. |
| Three tools fail in a row | It sweats while the monitor smokes. |
| The tool that failed works again | It is pleased, and the monitor shows a tick. |
| Tests pass, or code is pushed | The monitor shows a tick, or a rocket goes up. |
| A job runs for longer than 25 seconds | It drinks a coffee with one hand and types with the other. |
| Agents are running | Each of the first five has a hat and a laptop, and a number stands for the rest. |
| Claude messages an agent | A paper plane carries the message across. |
| The connection drops, or a turn fails | It thinks about two loose plugs, or sits beneath a storm cloud. |
| A usage limit is close, or has been reached | It holds a low battery, or waits beside an hourglass. |
| The conversation is nearly full | Paper piles up, and a press flattens it when the conversation is compacted. |
| A reply reaches down to it, or you scroll back | It ducks behind the message box until only its eyes show. |
| Nothing happens for three minutes | It falls asleep. |

## Installing it

The easiest way is to let Claude do it. Paste this into a Claude Code session:

```text
Install the prompt-crab plugin from https://github.com/omrajguru/prompt-crab

1. Read the README and the files in hooks/. Tell me in a few lines what the plugin can see and do, then wait for my yes.
2. Run `claude --version` and `claude plugin list`. If Claude Code is older than 2.1.358, or prompt-crab is already installed, tell me and stop.
3. Run `claude plugin install prompt-crab --marketplace omrajguru/prompt-crab --scope user`
4. Run `claude plugin list` again and confirm that prompt-crab is enabled.

Keep to these commands. Leave my settings, permissions, other plugins, project files, open sessions and running tasks exactly as they are. If a step fails, show me the error and stop.

When it is done, remind me to restart my open sessions myself, once their work is finished, so the crab can appear. Also tell me that `claude plugin disable prompt-crab` switches it off.
```

If you would rather do it yourself, run this from a shell:

```sh
claude plugin install prompt-crab --marketplace omrajguru/prompt-crab
```

At the prompt of a terminal session:

```text
/plugin install prompt-crab --marketplace omrajguru/prompt-crab
```

Claude Code asks whether to add the marketplace, which you answer with `y`, and then asks for a scope. The user scope makes the crab available in every session.

In the desktop app, click **+** next to the message box, choose **Plugins**, add a marketplace with `omrajguru/prompt-crab`, and then add the plugin. Sessions that are already open need to be restarted before the crab appears.

There is nothing to configure. The mod was written against Claude Code 2.1.358, and it draws only in the desktop app, because a terminal has no way to place part of a character cell.

## How it stays light

There are three parts to how this works. The first listens to the session and reduces what it hears to a small description of the scene. The second turns that description and the passage of time into a list of coloured rectangles. The third draws the rectangles beside the message box. There are no images, videos or dependencies involved.

A busy session can produce hundreds of events in a second, and drawing each of them would be wasteful. The mod keeps the scene in memory and asks for a redraw at most about eight times a second, so a burst of events becomes one update. In the stress test, 1,500 tool calls and 200 agents all complete while the crab is updated only a few times.

The animation runs at about eight frames a second during work, and once every three seconds at rest. It stops entirely when the window loses focus or when reduced motion is switched on. If frames begin to arrive late, the mod takes that as a sign that the app is struggling and draws up to ten times less often until things recover.

No tool call waits for a drawing. The mod asks Claude Code to redraw and carries on, so if a redraw never comes, the crab stands still and Claude is not affected.

## What it can see and do

Claude Code warns that a mod like this one may approve or rewrite tool calls, because any mod that observes them is able to. This one does neither. Each hook looks at an event, passes it on unchanged and returns whatever comes back, so a tool, a prompt or a permission behaves exactly as it would without the mod.

| Hook | What it does |
| --- | --- |
| `session.start` | Greets you, and starts the hooks below it, up to `tool.call`, unless the session is in a terminal. |
| `prompt.edit` | Notes that you typed. The text is neither read nor kept, and your edit is returned unchanged. |
| `turn.start` | Shows the thinking pose, or seats an agent whose run has begun. |
| `turn.complete`, `classic.StopFailure` | Show whether the turn finished, failed or reached a limit. The answer is not read. |
| `session.stop` | Shows the stop sign. |
| `session.compact` | Shows the press while a conversation is compacted. |
| `session.measure` | Reads how full the conversation is and how much of your usage limit is left. |
| `tool.call` | Chooses the screen, and shows whether the call failed. |
| `ui.render` on `Spinner` | Reads the line that says what Claude is doing, and leaves that line as it is. |
| `ui.render` on `BesidePrompt` | Draws the crab. |

For a tool call, the mod looks at the name of the tool, the file name or the first 400 characters of a command, the agent it belongs to, and who a message to an agent is addressed to. When a call fails, it also looks at the first 300 characters of the error, so that a call you declined yourself is not treated as a fault. It does not replace any tool, and it does not matter whether a call comes from Claude, an agent or another plugin.

The mod runs no tools or commands of its own. It adds nothing to your prompts, starts no agents and gives them nothing, changes no permissions or settings, and sends nothing anywhere. The only calls it makes to Claude Code are `$.ui.invalidate`, which asks for the crab to be redrawn, `$.clock.after`, which waits between redraws, and `$.ui.resolve`, which supplies the elements it draws with. None of them carries any information out of the session.

## Working on it

| File | Responsibility |
| --- | --- |
| `hooks/register.tsx` | Listens to the session and keeps the scene. |
| `hooks/tool-classifier.ts` | Decides which screen a tool call belongs to. |
| `hooks/scene-timeline.ts` | Works out what the scene looks like at a given time. |
| `hooks/sprites.ts` | Holds the drawings. |
| `hooks/frame-pacer.ts` | Slows the animation down when the app falls behind. |
| `hooks/crab-view.tsx` | Draws the current frame. |
| `hooks/scene.ts` | Describes the scene that the other files share. |

A new reaction usually needs a drawing in `sprites.ts`, a place in `scene-timeline.ts` and an event in `register.tsx`. The tests are kept on the `development` branch, so that an installed copy contains only the mod.

The mod is available under the [MIT licence](LICENSE).

[^1]: The idea and the original animation were shared by [Sk Akram (@akramcodez) on X](https://x.com/akramcodez/status/2137809592952189124). The crab, its desk and the agents beside it follow the video in that post.
