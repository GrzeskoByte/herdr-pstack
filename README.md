# herdr-pstack

Adds [pstack](https://github.com/PickleBoxer/pstack) to the Herdr desktop app: a **New task** button that starts the coding agent you pick in poteto-mode on its own branch and worktree, with Review, Challenge and Clean up for each task.

## Install

You need the Herdr desktop app (opened at least once), git, jq, and at least one coding agent, logged in.

```sh
./install.sh
```

It downloads the pstack skills to `~/.local/share/pstack`, installs the pstack plugin if Claude Code is there, copies `mods/pstack` into `~/.config/herdr-app`, and creates the "Herdr + pstack" layout from that machine's own default layout.

Run it again after pulling changes here or updating Herdr. It rebuilds the layout and keeps the previous one as `pstack.json.bak`.

## Agents

The dialog offers the installed ones among Claude Code, Codex, Cursor, Antigravity (its CLI, `agy`), Gemini, OpenCode, Copilot, Grok, Pi and oh-my-pi. Claude Code uses its pstack plugin. The others are told to read the same skills from disk, plus `mods/pstack/harness.md`, which translates pstack's Cursor-specific parts.

Herdr starts Cursor as `agent`. Where only `cursor-agent` exists (Omarchy), add this to `~/.config/herdr-app/programs.json`: `{ "programs": { "cursor": { "run": ["cursor-agent"] } } }`.

To add one that can open a session with a first prompt, add it to `PROMPT_OPTION` in `mods/pstack/agent.js`.

`install.sh` pins the pstack version in `pstack_commit`. Change it there to update the skills.

## Change it

Edit the files in `mods/pstack` here, then run `./install.sh`. Herdr reloads by itself.

## Remove

Choose "Herdr" in Settings > Look, then delete `mods/pstack` and `layouts/pstack.json` from `~/.config/herdr-app`, delete `~/.local/share/pstack`, and run `claude plugin uninstall pstack@pickleboxer`.
