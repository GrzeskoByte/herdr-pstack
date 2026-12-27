// pstack in the window: a sidebar section (view "panel"), the goal dialog
// (no view, so `mod.open pstack` works) and the review dialog (view "review").
import { View } from "gpui-kit";
import { props, theme } from "herdr";
import { NewTask } from "./new-task.js";
import { Panel } from "./panel.js";
import { Review } from "./review.js";

const VIEWS = { panel: Panel, review: Review, new: NewTask };

export default class Pstack extends View {
  init(_props, cx) {
    this.view = new VIEWS[props()?.view ?? "new"](cx);
  }

  render(cx) {
    return this.view.render(theme(), cx);
  }
}
