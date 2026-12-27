# Using pstack outside Cursor

pstack was written for Cursor. You may be a different agent, so translate its instructions as you follow them.

- **Another skill** ("the how skill", "/interrogate", "principle-..."): read `~/.local/share/pstack/skills/<name>/SKILL.md` and follow it. Read only the ones you need.
- **`Task` tool, subagents, swarms:** use your own subagent tool. If you have none, do each role yourself, one after another, and say so in your report.
- **Model names** (Grok, Opus) and `pstack-models.mdc`: ignore them and use the model you are running on. For a review panel, use different models only if you can choose them.
- **`AskQuestion`:** ask the user in your reply.
- **`environment: "cloud"`:** use a separate git worktree.
- **Not available:** the cursor-team-kit skills (`deslop`, `control-ui`, `control-cli`), `create-skill` and `setup-pstack`. Use the project's own tools and say what you skipped.
- The user's own instructions (AGENTS.md and similar) win over pstack's Autonomy guidance.
