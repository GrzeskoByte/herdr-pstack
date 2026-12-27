# herdr-pstack

Buttons for the [Herdr](https://herdr.dev) desktop app that run your coding agent with [pstack](https://github.com/PickleBoxer/pstack), a way of working where the agent has to reproduce, fix and verify before it says it's done.

![The New task dialog in Herdr, with a finished task in the sidebar](preview.png)

- **New task:** write a goal, pick an agent and a project. The agent works on its own branch in its own copy of the repo, so your checkout stays as it is.
- **Review:** see everything the task changed, and send feedback to the agent.
- **Challenge:** ask the agent to have its work attacked by independent reviewers.
- **Clean up:** close the task and delete its copy. The branch stays.

![Reviewing what a task changed](review.png)

## Watching sub-agents

With Claude Code, the sub-agents a task runs are listed under it, with their state and running time. Click one to read what it was asked, what it did and what it reported.

![Six sub-agents listed under a task, three of them running](subagents.png)

- You get one notification when a group of two or more finishes while you're in another space and Claude is still working. Nothing opens by itself.
- It's read only. To steer a sub-agent, ask the main agent.
- They stay Claude's own sub-agents: no extra sessions and no extra tokens. A small hook notes when each one starts and stops.
- Only tasks started with **New task** are followed, and not after you resume one with `claude --resume`. The other agents don't have this yet.

## Install

You need the Herdr desktop app (opened at least once), git, jq, and at least one supported agent, logged in. Tested on Linux only.

```sh
git clone https://github.com/GrzeskoByte/herdr-pstack.git
./herdr-pstack/install.sh
```

Run `install.sh` again after pulling changes or updating Herdr. It rebuilds the layout and keeps the previous one as `pstack.json.bak`.

## Agents

| Agent | Status |
| --- | --- |
| Claude Code, OpenCode | Ran whole tasks |
| Antigravity (its CLI, `agy`) | Starts with the task; not tested past sign-in |
| Codex, Copilot, Cursor, Gemini, Grok, Pi, oh-my-pi | Set up from their documented options, not tested |

The dialog shows the ones you have installed. Claude Code uses its pstack plugin. The others are told to read the same skills from disk, plus [`harness.md`](mods/pstack/harness.md), which translates pstack's Cursor-specific parts.

Herdr starts Cursor as `agent`. If you only have `cursor-agent`, add this to `~/.config/herdr-app/programs.json`:

```json
{ "programs": { "cursor": { "run": ["cursor-agent"] } } }
```

To add an agent that can open a session with a first prompt, add it to `PROMPT_OPTION` in [`agent.js`](mods/pstack/agent.js).

## What it touches

`install.sh`:

- downloads the pstack skills to `~/.local/share/pstack`, pinned to one commit (`pstack_commit`)
- installs the `pstack@pickleboxer` plugin if Claude Code is there; that one is not pinned
- adds `mods/pstack` and `layouts/pstack.json` to `~/.config/herdr-app`, and switches to that layout

For Claude Code tasks, the hook is passed to that one session with `--settings`, so your own Claude settings stay as they are. It writes to `pstack/agents.jsonl` in the worktree's git folder, which Clean up removes. The sub-agent window reads the logs Claude Code already keeps in `~/.claude/projects`.

The mod runs `git`, `jq` and `hc` (Herdr's command line) and starts the agent you pick. It makes no network requests itself and collects nothing. Your goal goes to that agent, and is saved in the repo's local `.git/config`, which git doesn't push.

Agents run with their own permission settings. The mod never turns on auto-approval.

## Remove

Choose "Herdr" in Settings > Look, then:

```sh
rm -r ~/.config/herdr-app/mods/pstack ~/.config/herdr-app/layouts/pstack.json* ~/.local/share/pstack
claude plugin uninstall pstack@pickleboxer
```

## Credits

pstack is by [poteto](https://x.com/poteto) (Lauren Tan). This uses [PickleBoxer's version](https://github.com/PickleBoxer/pstack) and contains none of its files. Not affiliated with either of them, or with Herdr.

[MIT](LICENSE)
