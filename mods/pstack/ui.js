import { svg } from "gpui-kit";
import { h_flex } from "gpui-base";

export const icon = (name, size = 14) => svg(`mods/workspace-chrome/${name}.svg`).size(size).flex_none();

export function button(t, id, label, { primary = false, enabled = true, glyph, tooltip, height = 32 } = {}, action) {
  return h_flex().id(id).h(height).px(height < 30 ? 9 : 14).gap(6).items_center().justify_center().flex_none().rounded(8)
    .border_1().border_color(primary && enabled ? t.solid : t.input).bg(primary && enabled ? t.solid : t.raised)
    .text_color(!enabled ? t.dim : primary ? t.solid_foreground : t.foreground)
    .text_size(height < 30 ? 12 : 12.5).font_medium()
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .when(Boolean(tooltip), el => el.tooltip(tooltip))
    .when(enabled, el => el.cursor_pointer().hover(s => s.opacity(0.88)).on_click(action))
    .when(Boolean(glyph), el => el.child(icon(glyph, 13)))
    .child(label);
}

// A sub-agent's state: running, finished, or cut off with its parent.
export function mark(t, agent, orphaned) {
  if (agent.to !== null) return icon("check", 12).text_color(t.dim);
  return orphaned ? icon("minus", 12).text_color(t.dim) : icon("spinner", 12).text_color(t.working);
}
