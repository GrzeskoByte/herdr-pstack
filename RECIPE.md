# pstack

A section at the top of Herdr's sidebar that hands a goal to your coding agent and keeps the result reviewable. **New task** opens a dialog for the goal, agent and project. The agent works in its own git worktree under [pstack](https://github.com/PickleBoxer/pstack)'s rules, and the section then shows that task with Review, Challenge and Clean up.

![pstack](preview.png)

## What you see

**Sidebar section**, above the space list, 8px side padding:

- A 30px row reading "pstack", 11.5px, `dim`.
- **New task**, full width, 32px high, radius 8, plus icon, `solid` background.
- Only when the active space is a pstack task: the goal's first line (truncated, full text in the tooltip), "1 file changed +1 −1" with the counts in `ansi2` and `ansi1`, and three equal 26px buttons: Review, Challenge, Clean up.

The section is 82px high without a task, 178px with one plus the sub-agent rows, and 40px in the folded sidebar (under 160px wide), where only a 28px plus button remains.

**Sub-agents**, under the buttons, once a Claude Code task has run any: a 28px line "6 sub-agents, 3 running", then 24px rows with a spinner, check or minus, the name, and the time. Running ones come first, then the latest finished. Past six, five rows and "4 more".

![Sub-agents](subagents.png)

**New task dialog**, 560 by 520: a six-row goal field, a chip per installed agent with its icon, a chip per open project plus "Choose folder…", one sentence saying where the work will happen, then Cancel and Start task.

**Review dialog**, 86% by 88% of the window: goal, branch, base and counts on top; a 300px file list; the diff with line numbers, added lines on `ansi2` and removed on `ansi1` at 18 hex alpha; a feedback field and "Send to <agent>" below.

![Review](review.png)

**Sub-agent window**, 80% by 80%: a 260px list of the sub-agents, and the picked one's task, tool calls (one line each) and messages.

## How it behaves

- **Starting:** Start task, or Ctrl+Enter, creates a branch named after the goal's first five words (`-2`, `-3` if taken) and a worktree under Herdr's worktree folder, then opens a space there running the agent. A folder without git history runs the agent in place.
- **Working or blocked:** Challenge is disabled. **Idle, done or no reported status:** Challenge is enabled if files changed. Review needs changed files; Clean up is always enabled. Herdr's own agent list shows the status itself.
- **Refreshing:** changes are read when you switch space and when the agent's status changes, not on a timer.
- **Review** compares with the commit the task branched from: commits, uncommitted edits and new files. Enter sends the feedback and closes the dialog. Escape closes either dialog.
- **Sub-agents:** rows update when one starts or stops, and running times every 30 seconds. Clicking a row opens its window, which rereads the log every 2 seconds while any is running. If Claude is gone from the space, unfinished ones read "stopped".
- **Group alert:** five seconds after the last of two or more finishes, one notification that goes to the space when clicked. Not when you're looking at that space, or when Claude itself has finished, since Herdr announces that.
- **Challenge** asks the same agent to run pstack's `interrogate` skill.
- **Clean up** opens Herdr's own worktree removal dialog. The branch stays.
- The last agent used is picked first next time.
- "New pstack task" is also in the command palette.

## Built from

- **Layout:** Herdr's `main` with one block before `sidebar-lists`: `{ "id": "pstack", "type": "block", "size": { "px": 82 }, "content": { "mod": "pstack", "props": { "view": "panel" } } }`.
- **One mod, `pstack`**, `place: "none"`, with an overlay dialog. `props.view` picks `panel`, `review`, `watch` or, when absent, the goal dialog.
- **Task state** lives in the repo's git config: `branch.<name>.pstack-base` and `branch.<name>.pstack-goal`.
- **Sub-agent events:** Claude Code's `SubagentStart` and `SubagentStop` hooks, passed with `--settings`, run `record-subagent.sh`, which appends a line to `<git dir>/pstack/agents.jsonl`.
- **`herdr` functions:** `knownAgents`, `panes`, `spaces`, `layout`, `exec`, `hc`, `run`, `openOverlay`, `closeOverlay`, `pickFolder`, `readTextFile`, `shared`, `setShared`, `settings`, `notify`, `watchFolder`, `writeTextFile`, `window`.
- **Commands:** `space.new`, `mod.open`, `layout.resize`, `space.select`.
- **Programs:** `git`, `jq`, `mkdir`, `hc send`, and the chosen agent.
- **Shipped mods:** `worktree` for Clean up, and icons from `workspace-chrome`.
- **Prompts:** Claude Code gets `/pstack:poteto-mode <goal>`. Other agents are told to read `harness.md`, then the skill file in `~/.local/share/pstack/skills`.

## Watch out

- Agents take a first prompt differently: OpenCode `--prompt`, Copilot `--interactive`, Antigravity and Gemini `--prompt-interactive`, the others a plain argument. Offer only agents that stay open afterwards.
- Pass the goal at launch, not as a message sent later, so it survives trust and login screens.
- Pass the goal and feedback as arguments, never through a shell string, and put `--` before feedback in `hc send`.
- `agents()` leaves out agents that don't report a status. Look them up in `panes()`.
- The start event has no name for the sub-agent. It's in `agent-<id>.meta.json` beside the log, written a moment later, so look again after 1.5 seconds.
- Claude also reports stops for internal agents it never announced. Ignore a stop without a start.
- A sub-agent's final report can be a `SubagentHandback` tool call instead of a message.
- Agent logs can pass `readTextFile`'s 1 MiB limit. Filter them with `jq` and keep the last 300 steps.
- The textarea consumes Enter. Handle Ctrl+Enter in its `submit` event through `secondary`.
- Base new worktrees on the main checkout, or a task started inside a task stacks on it.
- The diff shows the first 5000 lines of a file. Spaces on other machines aren't supported.
- Assumes git, and the pstack skills on disk; `install.sh` fetches them.

## Done when

- `herdr-app check` passes on the mod.
- Starting a task on a repo creates the branch, the worktree and a space with the agent already working on the goal.
- A goal containing `$(touch x)` reaches the agent as text and creates no file.
- After the agent edits a file, the section shows the count and Review shows that diff.
- Feedback starting with `--` reaches the agent.
- Three parallel Claude sub-agents show up by name while running, turn into checks with their times, and raise one alert in another space if Claude is still working.
- Quitting Claude while one runs shows it as stopped.
- Clean up removes the worktree and keeps the branch.
- Folding the sidebar leaves only the plus button.
