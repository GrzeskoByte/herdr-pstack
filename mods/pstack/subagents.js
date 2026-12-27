// The sub-agents Claude Code runs inside a task. Its hooks append their starts
// and stops to <worktree's git dir>/pstack/agents.jsonl, which goes away with
// the worktree. Nothing extra runs: this only reads what Claude writes anyway.
import { exec, notify, panes, readTextFile, spaces, watchFolder, window, writeTextFile } from "herdr";
import { git, place } from "./task.js";

async function logPath(folder) {
  const r = await git(folder, ["rev-parse", "--absolute-git-dir"]);
  return r.ok ? `${r.out.trim()}/pstack/agents.jsonl` : null;
}

export async function createLog(worktree) {
  const log = await logPath(worktree);
  const made = await exec("mkdir", ["-p", log.slice(0, log.lastIndexOf("/"))]);
  if (made.code !== 0) throw new Error(made.stderr);
  await writeTextFile(log, "", null);
  return log;
}

const names = new Map();

// The hook doesn't say what a sub-agent was called; Claude keeps that beside its log.
async function nameOf(agent) {
  if (!names.has(agent.id)) {
    const meta = await readTextFile(agent.log.replace(/\.jsonl$/, ".meta.json")).catch(() => null);
    const name = meta && JSON.parse(meta).description;
    if (!name) return agent.type || "Sub-agent";
    names.set(agent.id, name);
  }
  return names.get(agent.id);
}

// Running ones first, then the most recently finished. Null once the log is gone.
async function read(log) {
  const text = await readTextFile(log);
  if (text === null) return null;
  const found = new Map();
  for (const line of text.split("\n").filter(Boolean)) {
    const e = JSON.parse(line), known = found.get(e.id);
    if (e.event === "SubagentStart") found.set(e.id, { id: e.id, type: e.type, log: e.log, from: e.at, to: null, said: "" });
    else if (known) { known.to = e.at; known.said = e.said; }
  }
  const agents = [...found.values()];
  for (const agent of agents) agent.name = await nameOf(agent);
  return agents.sort((a, b) => (b.to ?? Infinity) - (a.to ?? Infinity) || a.from - b.from);
}

export async function subagentsAt(folder) {
  const log = await logPath(folder);
  return (log && await read(log)) ?? [];
}

function claudeIn(space) {
  const tabs = new Set(space?.tabs.map(tab => tab.id));
  return panes().find(p => tabs.has(p.tab) && p.program.key === "claude");
}

// Claude is gone from the space, so whatever it was running stopped with it.
export const orphaned = space => !claudeIn(space);

export function took(agent) {
  const seconds = Math.round(((agent.to ?? Date.now()) - agent.from) / 1000);
  if (seconds < 60) return agent.to ? `${seconds}s` : "<1m";
  return seconds < 3600 ? `${Math.floor(seconds / 60)}m` : `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;
}

const SETTLE = 5000;

// Follows every open task, so a group finishing in a space you aren't looking at still tells you.
export class Tracker {
  constructor() {
    this.where = new Map(); // space and folder -> log, null when it has none
    this.logs = new Map();
  }

  key(space) { return `${space.id}\n${place(space)}`; }

  of(space) { return (space && this.logs.get(this.where.get(this.key(space)))?.agents) || []; }

  follow(cx) {
    for (const space of spaces()) {
      const folder = place(space), key = this.key(space);
      if (!folder || this.where.has(key)) continue;
      this.where.set(key, null);
      cx.spawn(async cx => {
        try {
          const log = await logPath(folder);
          if (!log || await readTextFile(log) === null) return;
          this.where.set(key, log);
          if (!this.logs.has(log)) await this.watch(log, cx);
        } catch (error) { console.log("pstack sub-agents:", String(error)); }
        cx.notify();
      });
    }
  }

  async watch(log, cx) {
    const entry = { agents: [], group: new Set() };
    this.logs.set(log, entry);
    try {
      for (;;) {
        const change = watchFolder(log.slice(0, log.lastIndexOf("/")));
        const agents = await read(log);
        if (!agents) { change.cancel(); return; }
        entry.agents = agents;
        cx.notify();
        if (agents.some(a => !names.has(a.id))) cx.timer.after(1500, cx => cx.spawn(cx => this.rename(entry, cx)));
        const running = agents.filter(a => a.to === null);
        for (const agent of running) entry.group.add(agent.id);
        if (!running.length && entry.group.size) cx.timer.after(SETTLE, () => this.finished(log, entry));
        await change;
      }
    } finally { this.logs.delete(log); }
  }

  // Claude writes the name just after the hook reports the start.
  async rename(entry, cx) {
    for (const agent of entry.agents) agent.name = await nameOf(agent);
    cx.notify();
  }

  // Once per group: a later sub-agent may have started meanwhile, and a lone helper isn't news.
  // If Claude itself is done too, Herdr has already said so.
  finished(log, entry) {
    if (!entry.group.size || entry.agents.some(a => a.to === null)) return;
    const count = entry.group.size;
    entry.group.clear();
    const space = spaces().find(s => this.where.get(this.key(s)) === log);
    if (count < 2 || !space || claudeIn(space)?.status !== "working" || (space.active && window()?.active)) return;
    notify({ title: `${count} sub-agents finished`, body: space.name, level: "success", action: { name: "space.select", args: { id: space.id } } });
  }
}

// One line per step. -R with fromjson? skips a line Claude is still writing.
const STEPS = `[inputs | fromjson? | select(.type == "assistant" or .type == "user") | .type as $by | .message.content
  | if type == "string" then (if $by == "assistant" then {kind: "says", text: .} elif startswith("<system-reminder>") then empty else {kind: "task", text: .} end)
    else .[]? | if .type == "text" and $by == "assistant" then {kind: "says", text: .text}
      elif .name == "SubagentHandback" then {kind: "says", text: .input.message}
      elif .type == "tool_use" then {kind: "does", name: .name, text: (.input | .description // .command // .file_path // .pattern // .query // .url // .skill // tojson)}
      elif .type == "tool_result" and .is_error == true then {kind: "failed", text: (.content | if type == "string" then . else ([.[]? | .text? // empty] | join("\\n")) end)}
      else empty end end
  | .text |= (tostring | if length > 4000 then .[0:4000] + "…" else . end)]
  | if length > 300 then .[0:1] + .[-299:] else . end`;

export async function steps(agent) {
  const r = await exec("jq", ["-nRc", STEPS, agent.log], { timeout: 20_000 });
  if (r.code !== 0) throw new Error(r.stderr.trim());
  return JSON.parse(r.stdout);
}
