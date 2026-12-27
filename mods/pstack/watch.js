// The read-only window on a task's sub-agents: who ran, and what each one did.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, props, settings, spaces, window } from "herdr";
import { orphaned, steps, subagentsAt, took } from "./subagents.js";
import { place } from "./task.js";
import { button, mark } from "./ui.js";

export class Watch {
  constructor(cx) {
    this.agents = null;
    this.open = props()?.agent ?? null;
    this.steps = null;
    this.error = "";
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(cx => this.load(cx));
    cx.timer.every(2000, cx => {
      if (window()?.visible && this.agents?.some(a => a.to === null)) cx.spawn(cx => this.load(cx));
    });
  }

  get space() { return spaces().find(s => s.id === props()?.space) ?? null; }

  async load(cx) {
    try {
      const folder = place(this.space);
      this.agents = folder ? await subagentsAt(folder) : [];
      const agent = this.agents.find(a => a.id === this.open) ?? this.agents[0];
      if (agent) {
        const found = await steps(agent);
        // A click may have picked another one while this was read.
        if (!this.open || this.open === agent.id) { this.open = agent.id; this.steps = found; }
      }
      this.error = "";
    } catch (error) { this.error = String(error); }
    cx.notify();
  }

  pick(agent, cx) {
    this.open = agent.id;
    this.steps = null;
    cx.notify();
    cx.spawn(cx => this.load(cx));
  }

  step(t, { kind, name, text }) {
    if (kind === "does") return h_flex().w_full().gap(8).items_start().text_size(12).text_color(t.dim)
      .child(div().flex_none().font_medium().text_color(t.muted).child(name))
      .child(div().flex_1().min_w(0).truncate().font_family(settings().font_family ?? "JetBrains Mono").child(text.split("\n")[0]));
    const body = div().w_full().child(text);
    if (kind === "task") return v_flex().w_full().gap(4).p(12).rounded(9).bg(t.raised)
      .child(div().text_size(11.5).text_color(t.dim).child("What it was asked")).child(body);
    return kind === "failed" ? body.text_size(12).text_color(t.blocked) : body;
  }

  render(t) {
    const agents = this.agents ?? [], open = agents.find(a => a.id === this.open), lost = orphaned(this.space);
    const close = () => closeOverlay(props().overlay);
    return v_flex().id("pstack-watch").track_focus(this.handle).size_full().bg(t.popover).text_color(t.foreground).text_size(13)
      .on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().flex_none().px(18).py(12).gap(12).items_center().border_b(1).border_color(t.border)
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().truncate().text_size(15).font_semibold().child(open?.name ?? "Sub-agents"))
          .child(div().text_size(12).text_color(t.muted).child("Read only. To steer it, ask the main agent.")))
        .child(button(t, "watch-close", "Close", {}, close)))
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(v_flex().id("watch-agents").w(260).h_full().flex_none().p(8).border_r(1).border_color(t.border).overflow_y_scroll()
          .children(agents.map(a => h_flex().id(`watch-${a.id}`).h(28).flex_none().px(8).gap(8).items_center().rounded(7).cursor_pointer()
            .when(a === open, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).tooltip(a.name)
            .on_click((_e, cx) => this.pick(a, cx))
            .child(mark(t, a, lost))
            .child(div().flex_1().min_w(0).truncate().child(a.name))
            .child(div().text_size(11).text_color(t.dim).child(a.to === null && lost ? "stopped" : took(a))))))
        .child(v_flex().id("watch-steps").flex_1().min_w(0).h_full().p(18).gap(10).bg(t.background).overflow_y_scroll()
          .children((this.steps ?? []).map(s => this.step(t, s)))
          .when(this.steps === null && !this.error, el => el.child(div().text_color(t.dim).child(this.agents?.length === 0 ? "No sub-agents yet." : "Loading…")))
          .when(Boolean(this.error), el => el.child(div().text_color(t.blocked).child(this.error)))));
  }
}
