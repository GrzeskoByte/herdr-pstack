// Which coding agent runs a task, and how each one is told to use pstack.
// Claude Code has the pstack plugin and its commands. Every other agent reads
// the same skill files from disk, so nothing is installed per agent.
import { appHome, home, knownAgents, panes } from "herdr";

const SKILLS = `${home()}/.local/share/pstack/skills`;

function prompt(key, skill, text) {
  if (key === "claude") return `/pstack:${skill} ${text}`;
  return `Read ${appHome()}/mods/pstack/harness.md, then read ${SKILLS}/${skill}/SKILL.md in full and follow it for this:\n\n${text}`;
}

// How each agent opens a session with a first prompt: the option it needs, or
// null for a plain argument. The prompt goes in at launch, so it survives trust
// and login screens. Agents missing here (Amp, Crush, Goose, Kimi...) either
// can't do this or quit after one answer, so they aren't offered.
const PROMPT_OPTION = {
  antigravity: "--prompt-interactive",
  claude: null,
  codex: null,
  copilot: "--interactive",
  cursor: null,
  gemini: "--prompt-interactive",
  grok: null,
  omp: null,
  opencode: "--prompt",
  pi: null,
};

export const available = async () => (await knownAgents()).filter(a => a.installed && a.key in PROMPT_OPTION);

export function launch(agent, goal) {
  const option = PROMPT_OPTION[agent.key];
  return [...agent.run, ...(option ? [option] : []), prompt(agent.key, "poteto-mode", goal)];
}

export const challenge = agent => prompt(agent.key, "interrogate",
  "Review everything this branch changed since it started. Report what you find before changing anything.");

// From panes, not agents(): that one leaves out agents that don't report a status.
export function agentIn(space) {
  const tabs = new Set(space?.tabs.map(tab => tab.id));
  const pane = panes().find(p => tabs.has(p.tab) && p.terminal && p.program.agent);
  return pane ? { key: pane.program.key, name: pane.program.name, terminal: pane.terminal, status: pane.status } : null;
}
