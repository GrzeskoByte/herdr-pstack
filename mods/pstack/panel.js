import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { hc, layout, notify, openOverlay, run, window } from "herdr";
import { agentIn, challenge } from "./agent.js";
import { activeSpace, changedFiles, place, taskAt } from "./task.js";
import { orphaned, took, Tracker } from "./subagents.js";
import { button, icon, mark } from "./ui.js";

const HEIGHT = { rail: 40, idle: 82, task: 178, heading: 28, row: 24 };
const ROWS = 5;

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export class Panel {
  constructor(cx) {
    this.tracker = new Tracker();
    // Only for the running times.
    cx.timer.every(30_000, cx => { if (window()?.visible && this.tracker.of(activeSpace()).some(a => a.to === null)) cx.notify(); });
    this.key = null;
    this.task = null;
    this.files = [];
  }

  // Git is read when you switch space and whenever its agent changes state, not on a timer.
  sync(space, agent, cx) {
    const folder = place(space);
    const key = JSON.stringify([space?.id, folder, agent?.status]);
    if (key === this.key) return;
    if (space?.id !== this.space) { this.task = null; this.space = space?.id; }
    this.key = key;
    cx.spawn(async cx => {
      let task = null, files = [];
      try {
        task = await taskAt(folder);
        files = task ? await changedFiles(task) : [];
      } catch (error) { console.log("pstack panel:", String(error)); }
      if (this.key !== key) return;
      this.task = task;
      this.files = files;
      cx.notify();
    });
  }

  challenge(agent, cx) {
    cx.spawn(async () => {
      const r = await hc(["send", "--", agent.terminal, challenge(agent)]);
      if (r.code !== 0) notify({ title: "Couldn't ask for a challenge", body: (r.stderr || r.stdout).trim(), level: "error" });
    });
  }

  fit(px) {
    const now = find(layout(), "pstack")?.size?.px;
    if (now !== undefined && now !== px) run("layout.resize", { id: "pstack", px });
  }

  render(t, cx) {
    const root = layout(), narrow = (find(root, "sidebar")?.size?.px ?? 268) < 160;
    const space = activeSpace(), agent = agentIn(space);
    this.sync(space, agent, cx);
    this.tracker.follow(cx);
    const subagents = this.task ? this.tracker.of(space) : [], rows = Math.min(subagents.length, ROWS + 1);
    const extra = rows ? HEIGHT.heading + rows * HEIGHT.row : 0;
    this.fit(narrow ? HEIGHT.rail : this.task ? HEIGHT.task + extra : HEIGHT.idle);
    const create = () => run("mod.open", { name: "pstack" });
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(h_flex().id("pstack-new-rail").size(28).items_center().justify_center().rounded(7).bg(t.solid).text_color(t.solid_foreground)
        .cursor_pointer().tooltip("New pstack task").on_click(create).child(icon("plus", 15)));

    return v_flex().size_full().px(8).text_size(13)
      .child(h_flex().h(30).flex_none().px(8).items_center().text_size(11.5).font_medium().text_color(t.dim).child("pstack"))
      .child(button(t, "pstack-new", "New task", { primary: true, glyph: "plus", tooltip: "Give an agent a goal to work on in poteto-mode" }, create).w_full())
      .when(Boolean(this.task), el => el.child(this.current(t, space, agent)))
      .when(rows > 0, el => el.child(this.subagents(t, space, subagents)));
  }

  subagents(t, space, agents) {
    const lost = orphaned(space), running = lost ? 0 : agents.filter(a => a.to === null).length;
    // One more fits without a "more" row in its place.
    const shown = agents.length > ROWS + 1 ? agents.slice(0, ROWS) : agents;
    const row = (id, agent, ...children) => h_flex().id(id).h(HEIGHT.row).flex_none().px(8).gap(7).items_center().rounded(7).cursor_pointer()
      .text_size(12).text_color(t.muted).hover(s => s.bg(t.hover)).children(children)
      .on_click(() => openOverlay({ mod: "pstack", kind: "dialog", width: 0.8, height: 0.8, props: { view: "watch", space: space.id, agent } }));
    return v_flex()
      .child(h_flex().h(HEIGHT.heading).flex_none().px(8).items_center().text_size(11.5).text_color(t.dim)
        .child(`${agents.length} ${agents.length === 1 ? "sub-agent" : "sub-agents"}${running ? `, ${running} running` : ""}`))
      .children(shown.map(a => row(`sub-${a.id}`, a.id, mark(t, a, lost),
        div().flex_1().min_w(0).truncate().child(a.name),
        div().flex_none().text_size(11).text_color(t.dim).child(a.to === null && lost ? "stopped" : took(a))).tooltip(a.said || a.name)))
      .when(shown.length < agents.length, el => el.child(row("sub-more", null, div().pl(19).child(`${agents.length - shown.length} more`))));
  }

  current(t, space, agent) {
    const { task, files } = this;
    const add = files.reduce((n, f) => n + f.add, 0), del = files.reduce((n, f) => n + f.del, 0);
    // A null status means the agent doesn't report one, not that it is busy.
    const idle = agent !== null && agent.status !== "working" && agent.status !== "blocked";
    const small = (id, label, options, action) => button(t, id, label, { height: 26, ...options }, action).flex_1();
    return v_flex().mt(10).px(8).gap(6)
      .child(div().id("pstack-goal").truncate().text_color(t.foreground).tooltip(task.goal).child(task.goal.split("\n")[0]))
      .child(h_flex().gap(6).text_size(11.5).text_color(t.dim)
        .child(files.length ? `${files.length} ${files.length === 1 ? "file" : "files"} changed` : "No changes yet")
        .when(add > 0, el => el.child(div().text_color(t.ansi2).child(`+${add}`)))
        .when(del > 0, el => el.child(div().text_color(t.ansi1).child(`−${del}`))))
      .child(h_flex().gap(5)
        .child(small("pstack-review", "Review", { enabled: files.length > 0, tooltip: "See everything this task changed" },
          () => openOverlay({ mod: "pstack", kind: "dialog", width: 0.86, height: 0.88, props: { view: "review", space: space.id } })))
        .child(small("pstack-challenge", "Challenge", { enabled: idle && files.length > 0, tooltip: "Have other reviewers try to break it" },
          (_e, cx) => this.challenge(agent, cx)))
        .child(small("pstack-clean", "Clean up", { tooltip: "Close the task and delete its folder. The branch stays." },
          () => openOverlay({ mod: "worktree", kind: "dialog", width: 440, height: 260, props: { space: space.id, action: "remove" } }))));
  }
}
