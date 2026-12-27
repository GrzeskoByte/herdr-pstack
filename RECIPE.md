# pstack

A section at the top of Herdr's sidebar that hands a goal to your coding agent and keeps the result reviewable. **New task** opens a dialog for the goal, agent and project. The agent works in its own git worktree under [pstack](https://github.com/PickleBoxer/pstack)'s rules, and the section then shows that task with Review, Challenge and Clean up.

![pstack](preview.png)

## What you see

**Sidebar section**, above the space list, 8px side padding:

- A 30px row reading "pstack", 11.5px, `dim`.
- **New task**, full width, 32px high, radius 8, plus icon, `solid` background.
- Only when the active space is a pstack task: the goal's first line (truncated, full text in the tooltip), "1 file changed +1 −1" with the counts in `ansi2` and `ansi1`, and three equal 26px buttons: Review, Challenge, Clean up.

The section is 82px high without a task, 178px with one, and 40px in the folded sidebar (under 160px wide), where only a 28px plus button remains.

**New task dialog**, 560 by 520: a six-row goal field, a chip per installed agent with its icon, a chip per open project plus "Choose folder…", one sentence saying where the work will happen, then Cancel and Start task.

**Review dialog**, 86% by 88% of the window: goal, branch, base and counts on top; a 300px file list; the diff with line numbers, added lines on `ansi2` and removed on `ansi1` at 18 hex alpha; a feedback field and "Send to <agent>" below.

![Review](review.png)

## How it behaves

- **Starting:** Start task, or Ctrl+Enter, creates a branch named after the goal's first five words (`-2`, `-3` if taken) and a worktree under Herdr's worktree folder, then opens a space there running the agent. A folder without git history runs the agent in place.
- **Working or blocked:** Challenge is disabled. **Idle, done or no reported status:** Challenge is enabled if files changed. Review needs changed files; Clean up is always enabled. Herdr's own agent list shows the status itself.
- **Refreshing:** changes are read when you switch space and when the agent's status changes, not on a timer.
- **Review** compares with the commit the task branched from: commits, uncommitted edits and new files. Enter sends the feedback and closes the dialog. Escape closes either dialog.
- **Challenge** asks the same agent to run pstack's `interrogate` skill.
- **Clean up** opens Herdr's own worktree removal dialog. The branch stays.
- The last agent used is picked first next time.
- "New pstack task" is also in the command palette.

## Built from

- **Layout:** Herdr's `main` with one block before `sidebar-lists`: `{ "id": "pstack", "type": "block", "size": { "px": 82 }, "content": { "mod": "pstack", "props": { "view": "panel" } } }`.
- **One mod, `pstack`**, `place: "none"`, with an overlay dialog. `props.view` picks `panel`, `review` or, when absent, the goal dialog.
- **Task state** lives in the repo's git config: `branch.<name>.pstack-base` and `branch.<name>.pstack-goal`.
- **`herdr` functions:** `knownAgents`, `panes`, `spaces`, `layout`, `exec`, `hc`, `run`, `openOverlay`, `closeOverlay`, `pickFolder`, `readTextFile`, `shared`, `setShared`, `settings`, `notify`.
- **Commands:** `space.new`, `mod.open`, `layout.resize`.
- **Programs:** `git`, `hc send`, and the chosen agent.
- **Shipped mods:** `worktree` for Clean up, and icons from `workspace-chrome`.
- **Prompts:** Claude Code gets `/pstack:poteto-mode <goal>`. Other agents are told to read `harness.md`, then the skill file in `~/.local/share/pstack/skills`.

## Watch out

- Agents take a first prompt differently: OpenCode `--prompt`, Copilot `--interactive`, Antigravity and Gemini `--prompt-interactive`, the others a plain argument. Offer only agents that stay open afterwards.
- Pass the goal at launch, not as a message sent later, so it survives trust and login screens.
- Pass the goal and feedback as arguments, never through a shell string, and put `--` before feedback in `hc send`.
- `agents()` leaves out agents that don't report a status. Look them up in `panes()`.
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
- Clean up removes the worktree and keeps the branch.
- Folding the sidebar leaves only the plus button.
