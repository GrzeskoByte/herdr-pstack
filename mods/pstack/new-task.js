import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex, Textarea, TextareaState } from "gpui-base";
import { checking, closeOverlay, home, pickFolder, props, setShared, shared, spaces } from "herdr";
import { available } from "./agent.js";
import { activeSpace, place, project, startTask } from "./task.js";
import { button, icon } from "./ui.js";

const LAST_AGENT = "pstack.agent";
const EXAMPLE = "Users get two notifications after a retry. Repro first, then fix and verify.";

export class NewTask {
  constructor(cx) {
    this.goal = "";
    this.agents = null;
    this.agent = null;
    this.projects = [];
    this.picked = null;
    this.error = "";
    this.busy = false;
    this.input = TextareaState.new({ placeholder: EXAMPLE, rows: 6 });
    this.input.on("change", (_e, cx) => { this.goal = this.input.value(); this.error = ""; cx.notify(); });
    this.input.on("submit", (e, cx) => { if (e.secondary) this.start(cx); });
    this.input.focus();
    this.handle = cx.focus_handle();
    if (!checking()) cx.timer.after(100, () => this.input.focus());
    cx.spawn(async cx => {
      try {
        this.agents = await available();
        this.agent = this.agents.find(a => a.key === shared(LAST_AGENT)) ?? this.agents[0] ?? null;
      } catch (error) { this.agents = []; this.error = String(error); }
      cx.notify();
    });
    cx.spawn(async cx => {
      const folders = [place(activeSpace()), ...spaces().map(place)].filter(Boolean);
      for (const folder of new Set(folders)) await this.add(folder).catch(() => {});
      this.picked = this.projects[0] ?? null;
      cx.notify();
    });
  }

  async add(folder) {
    const found = await project(folder);
    const known = this.projects.find(p => p.folder === found.folder);
    if (!known) this.projects.push(found);
    return known ?? found;
  }

  choose(cx) {
    cx.spawn(async cx => {
      try {
        const folder = await pickFolder({ prompt: "Use this project" });
        if (folder) this.picked = await this.add(folder);
      } catch (error) { this.error = String(error); }
      cx.notify();
    });
  }

  get ready() { return Boolean(this.goal.trim() && this.picked && this.agent && !this.busy); }

  start(cx) {
    if (!this.ready) return;
    this.busy = true;
    this.error = "";
    cx.notify();
    cx.spawn(async cx => {
      try {
        await startTask(this.picked, this.agent, this.goal.trim());
        setShared(LAST_AGENT, this.agent.key);
        closeOverlay(props().overlay);
      } catch (error) { this.error = String(error); }
      this.busy = false;
      cx.notify();
    });
  }

  key(e, cx) {
    if (e.key !== "escape") return;
    closeOverlay(props().overlay);
    cx.stop_propagation();
  }

  render(t) {
    const label = text => div().pb(7).text_size(11.5).text_color(t.dim).child(text);
    const chip = (id, on, action, ...children) => h_flex().id(id).h(28).px(10).gap(6).items_center().rounded(7).cursor_pointer()
      .border_1().border_color(on ? t.accent : t.input).bg(on ? t.selected : t.background).text_size(12.5)
      .text_color(on ? t.foreground : t.muted).hover(s => s.bg(t.hover)).on_click(action).children(children);
    const name = this.agent?.name ?? "The agent";
    const where = !this.picked ? "Choose the project to work in."
      : this.picked.git ? `${name} works on its own branch and copy of ${this.picked.name}, starting from ${this.picked.base}.`
      : `No git history here, so ${name} works directly in this folder. Review and clean up need git.`;
    return v_flex().id("pstack-new").track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .size_full().p(18).gap(14).bg(t.popover).text_color(t.foreground).text_size(13)
      .child(h_flex().child(div().flex_1().text_size(15).font_semibold().child("New pstack task")).child(div().text_size(11).text_color(t.dim).child("Esc")))
      .child(v_flex().child(label("What do you want, and how will you know it works?"))
        .child(Textarea.new(this.input).h(140).p(10).rounded(9).border_1().border_color(t.input).bg(t.background).text_size(13).text_color(t.foreground)))
      .child(v_flex().child(label("Agent"))
        .child(h_flex().flex_wrap().gap(6)
          .children((this.agents ?? []).map(a => chip(`agent-${a.key}`, a === this.agent, (_e, cx) => { this.agent = a; cx.notify(); },
            a.tint ? svg(a.icon).size(14).flex_none() : image(a.icon).size(14).flex_none(), a.name))))
        .when(this.agents?.length === 0, el => el.child(div().text_size(12).text_color(t.muted).child("No supported coding agent is installed."))))
      .child(v_flex().child(label("Project"))
        .child(h_flex().flex_wrap().gap(6)
          .children(this.projects.map((p, i) => chip(`project-${i}`, p === this.picked, (_e, cx) => { this.picked = p; cx.notify(); }, icon(p.git ? "git-branch" : "folder", 13), p.name).tooltip(p.folder.replace(home(), "~"))))
          .child(chip("project-choose", false, (_e, cx) => this.choose(cx), icon("folder-plus", 13), "Choose folder…")))
        .child(div().pt(8).text_size(12).text_color(t.muted).child(where)))
      .when(Boolean(this.error), el => el.child(div().text_size(12).text_color(t.blocked).child(this.error)))
      .child(div().flex_1())
      .child(h_flex().gap(8).items_center().justify_end()
        .child(div().flex_1().text_size(11).text_color(t.dim).child("Ctrl+Enter starts it"))
        .child(button(t, "pstack-cancel", "Cancel", {}, () => closeOverlay(props().overlay)))
        .child(button(t, "pstack-start", this.busy ? "Starting…" : "Start task", { primary: true, enabled: this.ready }, (_e, cx) => this.start(cx))));
  }
}
