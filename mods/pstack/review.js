import { div } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, Scrollbar, v_virtual_list } from "gpui-base";
import { closeOverlay, hc, props, settings, spaces } from "herdr";
import { agentIn } from "./agent.js";
import { changedFiles, git, place, taskAt } from "./task.js";
import { button } from "./ui.js";

const MAX_LINES = 5000;

function diffRows(text) {
  const lines = text.replace(/\n$/, "").split("\n"), first = lines.findIndex(l => l.startsWith("@@"));
  if (first < 0) return [{ kind: "", text: text ? "Binary or mode-only change" : "Empty file" }];
  let old = 0, next = 0;
  const rows = lines.slice(first, first + MAX_LINES).map(line => {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (hunk) { old = +hunk[1]; next = +hunk[2]; return { kind: "@", text: line }; }
    const kind = line[0], body = line.slice(1).replace(/\t/g, "    ") || " ";
    if (kind === "-") return { kind, number: old++, text: body };
    if (kind === "\\") return { kind: "", text: line };
    if (kind === " ") old++;
    return { kind, number: next++, text: body };
  });
  if (lines.length - first > MAX_LINES) rows.push({ kind: "", text: `Showing the first ${MAX_LINES} lines` });
  return rows;
}

export class Review {
  constructor(cx) {
    this.files = null;
    this.rows = [];
    this.open = null;
    this.commits = 0;
    this.error = "";
    this.text = "";
    this.input = InputState.new({ placeholder: "Ask for a change…" });
    this.input.on("change", (_e, cx) => { this.text = this.input.value(); this.error = ""; cx.notify(); });
    this.input.on("submit", (_e, cx) => this.send(cx));
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async cx => {
      try {
        this.task = await taskAt(place(this.space));
        if (!this.task) throw new Error("This space isn't a pstack task.");
        this.files = await changedFiles(this.task);
        const count = await git(this.task.top, ["rev-list", "--count", `${this.task.fork}..HEAD`]);
        this.commits = Number(count.out) || 0;
        if (this.files.length) await this.pick(this.files[0], cx);
      } catch (error) { this.error = String(error); }
      cx.notify();
    });
  }

  get space() { return spaces().find(s => s.id === props()?.space) ?? null; }

  async pick(file, cx) {
    this.open = file;
    const r = file.fresh
      ? await git(this.task.top, ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-index", "--", "/dev/null", file.path], [0, 1])
      : await git(this.task.top, ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", this.task.fork, "--", file.path]);
    if (this.open !== file) return;
    this.rows = r.ok ? diffRows(r.out) : [{ kind: "", text: r.err }];
    cx.notify();
  }

  send(cx) {
    const agent = agentIn(this.space), text = this.text.trim();
    if (!agent || !text) return;
    cx.spawn(async cx => {
      const r = await hc(["send", "--", agent.terminal, text]);
      if (r.code === 0) return closeOverlay(props().overlay);
      this.error = (r.stderr || r.stdout).trim();
      cx.notify();
    });
  }

  render(t) {
    const agent = agentIn(this.space), files = this.files ?? [], size = settings().font_size, height = Math.ceil(size * 1.6);
    const longest = this.rows.reduce((n, r) => Math.max(n, r.text.length), 0);
    const row = ({ kind, number, text }) => h_flex().w_full().h(height).flex_none().gap(12)
      .when(kind === "@", el => el.bg(t.raised).text_color(t.dim)).when(kind === "", el => el.text_color(t.dim))
      .when(kind === "+", el => el.bg(t.ansi2 + "18")).when(kind === "-", el => el.bg(t.ansi1 + "18"))
      .child(div().w(size * 3.4).flex_none().text_right().text_color(t.dim).child(number === undefined ? "" : String(number)))
      .child(div().w(12).flex_none().text_color(t.dim).child(kind === "+" ? "+" : kind === "-" ? "−" : ""))
      .child(div().flex_none().whitespace_nowrap().child(text));
    const summary = this.task ? `${this.task.branch}, compared with ${this.task.base}. ${files.length} ${files.length === 1 ? "file" : "files"}, ${this.commits} ${this.commits === 1 ? "commit" : "commits"}.` : "";

    return v_flex().id("pstack-review").track_focus(this.handle).size_full().bg(t.popover).text_color(t.foreground).text_size(13)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(props().overlay); cx.stop_propagation(); } })
      .child(h_flex().flex_none().px(18).py(12).gap(12).items_center().border_b(1).border_color(t.border)
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().truncate().text_size(15).font_semibold().child(this.task?.goal.split("\n")[0] ?? "Review"))
          .child(div().text_size(12).text_color(t.muted).child(summary)))
        .child(button(t, "review-close", "Close", {}, () => closeOverlay(props().overlay))))
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(v_flex().id("review-files").w(300).h_full().flex_none().p(8).border_r(1).border_color(t.border).overflow_y_scroll()
          .children(files.map((f, i) => h_flex().id(`file-${i}`).h(28).flex_none().px(8).gap(8).items_center().rounded(7).cursor_pointer()
            .when(f === this.open, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).tooltip(f.path)
            .on_click((_e, cx) => cx.spawn(async cx => this.pick(f, cx)))
            .child(div().flex_1().min_w(0).truncate().child(f.path))
            .when(f.fresh, el => el.child(div().text_size(11).text_color(t.ansi2).child("new")))
            .when(f.add > 0, el => el.child(div().text_size(11).text_color(t.ansi2).child(`+${f.add}`)))
            .when(f.del > 0, el => el.child(div().text_size(11).text_color(t.ansi1).child(`−${f.del}`)))))
          .when(this.files === null && !this.error, el => el.child(div().p(8).text_color(t.dim).child("Loading…"))))
        .child(div().flex_1().min_w(0).h_full().relative().bg(t.background).font_family(settings().font_family ?? "JetBrains Mono").text_size(size)
          .child(div().id("review-x").size_full().overflow_x_scrollbar()
            .child(div().w_full().min_w(longest * size * 0.64 + size * 3.4 + 60).h_full()
              .child(v_virtual_list("review-diff", this.rows.length, height, i => String(i), range => this.rows.slice(range.start, range.end).map(row)).size_full())))
          .child(Scrollbar.vertical("review-diff").viewport_from_layout().absolute().inset_0())))
      .when(Boolean(this.error), el => el.child(div().flex_none().px(18).pt(10).text_size(12).text_color(t.blocked).child(this.error)))
      .child(h_flex().flex_none().px(18).py(12).gap(8).border_t(1).border_color(t.border)
        .child(div().flex_1().min_w(0).child(Input.new(this.input).h(32).px(10).rounded(8).border_1().border_color(t.input).bg(t.background).text_size(13).text_color(t.foreground)))
        .child(button(t, "review-send", agent ? `Send to ${agent.name}` : "Send", { primary: true, enabled: Boolean(agent && this.text.trim()), tooltip: agent ? undefined : "No agent is running in this space" }, (_e, cx) => this.send(cx))));
  }
}
