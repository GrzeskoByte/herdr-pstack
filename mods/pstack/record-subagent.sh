#!/bin/bash
# Claude Code hook: notes a sub-agent's start or stop in the file given as $1.
# Always succeeds, so a problem here never gets in the agent's way.
jq -c '{
  at: (now * 1000 | floor),
  event: .hook_event_name,
  id: .agent_id,
  type: .agent_type,
  log: ((.transcript_path | rtrimstr(".jsonl")) + "/subagents/agent-" + .agent_id + ".jsonl"),
  said: ((.last_assistant_message // "")[0:200])
}' >>"$1" 2>/dev/null
exit 0
