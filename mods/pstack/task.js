// A pstack task is a git worktree whose branch config remembers the base it
// started from and the goal: branch.<name>.pstack-base / .pstack-goal.
import { appHome, exec, home, panes, readTextFile, run, spaces } from "herdr";
import { launch } from "./agent.js";
import { createLog } from "./subagents.js";

export async function git(cwd, args, ok = [0]) {
  const r = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args], { cwd, timeout: 120_000 });
  return { ok: ok.includes(r.code), out: r.stdout ?? "", err: (r.stderr || r.stdout || "").trim() };
}

const line = async (cwd, args) => {
  const r = await git(cwd, args);
  return r.ok ? r.out.trim() : null;
};

// Where a space is now: its first terminal's live folder, else where it was made.
export function place(space) {
  if (!space || space.machine) return null;
  const tabs = new Set(space.tabs.map(tab => tab.id));
  return panes().find(p => tabs.has(p.tab) && p.cwd)?.cwd || space.folder || home();
}

// Worktrees need a commit to start from, so a repo without one counts as a plain folder.
export async function project(folder) {
  const common = await line(folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const head = common && await line(folder, ["rev-parse", "--verify", "-q", "HEAD"]);
  if (!head) return { folder, name: folder.split("/").pop() || folder, git: false };
  // The main checkout, so a task started from inside another task doesn't stack on it.
  const main = common.endsWith("/.git") ? common.slice(0, -5) : common;
  const base = await line(main, ["symbolic-ref", "--short", "-q", "HEAD"]) ?? await line(main, ["rev-parse", "HEAD"]);
  return { folder: main, name: main.split("/").pop(), git: true, base };
}

export async function taskAt(folder) {
  const branch = folder && await line(folder, ["branch", "--show-current"]);
  if (!branch) return null;
  const base = await line(folder, ["config", "--get", `branch.${branch}.pstack-base`]);
  const fork = base && await line(folder, ["merge-base", base, "HEAD"]);
  if (!fork) return null;
  const goal = await line(folder, ["config", "--get", `branch.${branch}.pstack-goal`]);
  const top = await line(folder, ["rev-parse", "--show-toplevel"]);
  return { branch, base, fork, goal: goal || branch, top };
}

// Everything since the fork: commits, uncommitted edits and new files.
export async function changedFiles({ top, fork }) {
  const [stat, fresh] = await Promise.all([
    git(top, ["diff", "--no-ext-diff", "--no-textconv", "--numstat", "-z", "--no-renames", fork]),
    git(top, ["ls-files", "--others", "--exclude-standard", "-z"]),
  ]);
  if (!stat.ok) throw new Error(stat.err);
  if (!fresh.ok) throw new Error(fresh.err);
  const tracked = stat.out.split("\0").filter(Boolean).map(entry => {
    const [add, del, ...path] = entry.split("\t");
    return { path: path.join("\t"), add: Number(add) || 0, del: Number(del) || 0, fresh: false };
  });
  return [...tracked, ...fresh.out.split("\0").filter(Boolean).map(path => ({ path, add: 0, del: 0, fresh: true }))];
}

export const activeSpace = () => spaces().find(s => s.active) ?? null;

async function worktreeRoot() {
  const raw = await readTextFile(`${appHome()}/settings.json`);
  const dir = (raw ? JSON.parse(raw) : {}).worktrees?.directory ?? "~/.herdr/worktrees";
  return dir.replace(/^~(?=\/|$)/, home()).replace(/\/+$/, "");
}

const slug = goal => goal.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .split(/[^a-z0-9]+/).filter(Boolean).slice(0, 5).join("-").slice(0, 40).replace(/-+$/, "") || "task";

export async function startTask(target, agent, goal) {
  if (!target.git) {
    run("space.new", { name: slug(goal), folder: target.folder, argv: launch(agent, goal) });
    return;
  }

  const root = await worktreeRoot(), name = slug(goal);
  let branch = name;
  for (let n = 2; (await git(target.folder, ["show-ref", "--verify", "-q", `refs/heads/${branch}`])).ok; n++) branch = `${name}-${n}`;
  const path = `${root}/${target.name}/${branch}`;
  const added = await git(target.folder, ["worktree", "add", "-b", branch, path, target.base]);
  if (!added.ok) throw new Error(added.err);
  for (const [key, value] of [["base", target.base], ["goal", goal]]) {
    const saved = await git(target.folder, ["config", "--", `branch.${branch}.pstack-${key}`, value]);
    if (!saved.ok) throw new Error(saved.err);
  }
  // Unnamed: the space follows the checkout and nests under its repo in the sidebar.
  run("space.new", { folder: path, argv: launch(agent, goal, await createLog(path)) });
}
