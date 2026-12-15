// 「換圖示」: the dialog that gives a space's square its own text and color.
// Saved in shared "space.marks" as { [space id]: { text?, color? } }; c-spaces draws it.
// "space.colors" is not enough: spaces and picker drop a space from it while its machine is away.

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { props, closeOverlay, theme, spaces, shared, setShared } from "herdr";

// The same colors c-spaces draws.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };
// More to pick from, far from those and from each other: red, yellow, brown, navy, dark green, gray.
const MORE = ["#d62f2f", "#c9a200", "#85532f", "#2b3a9c", "#1f5c38", "#737a86"];

// A whole leading emoji (the rule c-spaces uses for names).
const EMOJI = /^(?:[#*0-9]️?⃣|\p{Regional_Indicator}{2}|(?:\p{Emoji_Presentation}|(?=[\u{1F000}-\u{1FFFF}])\p{Extended_Pictographic}|\p{Extended_Pictographic}(?=️)|\p{Emoji_Modifier_Base}(?=\p{Emoji_Modifier}))️?[\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:‍\p{Extended_Pictographic}️?\p{Emoji_Modifier}?)*)(?![\p{Grapheme_Extend}\p{Emoji_Modifier}‍])/u;

// What fits in the square: one emoji, or two characters.
function short(text) {
  const s = text.trim();
  return EMOJI.exec(s)?.[0] ?? [...s].slice(0, 2).join("");
}

export class IconForm {
  constructor(cx) {
    this.id = props()?.target?.id;
    const mark = shared("space.marks")?.[this.id] ?? {};
    this.text = mark.text ?? "";
    this.color = mark.color ?? null; // null: the color Herdr gave it
    this.handle = cx.focus_handle();
    this.input = InputState.new({ value: this.text });
    if (this.text) this.input.set_selected_range({ start: 0, end: this.text.length });
    this.input.on("change", (_e, cx) => { this.text = this.input.value(); cx.notify(); });
    this.input.on("submit", () => this.save());
    this.input.focus();
  }

  save() {
    const text = short(this.text);
    const marks = { ...(shared("space.marks") ?? {}) };
    if (text || this.color) marks[this.id] = { ...(text ? { text } : {}), ...(this.color ? { color: this.color } : {}) };
    else delete marks[this.id];
    setShared("space.marks", marks);
    closeOverlay(props().overlay);
  }

  release() {
    this.input.release();
  }

  render() {
    const t = theme();
    const name = spaces().find((s) => s.id === this.id)?.name ?? "";
    const color = this.color ?? shared("space.colors")?.[this.id] ?? "ansi6";
    const fill = (c) => (c.startsWith("#") ? c : (MARK[c] ?? t[c]));
    const shown = short(this.text) || short(name).replace(/^(\w).*$/, "$1").toUpperCase();
    const label = (text) => div().pt(14).pb(7).text_size(11.5).text_color(t.dim).child(text);
    const button = (id, text, primary, action) => h_flex().id(id).h(32).px(14).items_center().rounded(8)
      .border_1().border_color(primary ? t.solid : t.input).bg(primary ? t.solid : t.raised)
      .text_color(primary ? t.solid_foreground : t.foreground).text_size(12.5).cursor_pointer()
      .hover((s) => s.opacity(0.88)).on_click(action).child(text);
    return v_flex().id("icon-form").track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(props().overlay); cx.stop_propagation(); } })
      .w_full().min_h(0).p(18).bg(t.popover).text_color(t.foreground)
      .child(h_flex().gap(10).items_center()
        .child(h_flex().size(28).flex_none().rounded(7).bg(fill(color)).items_center().justify_center()
          .text_size(13).font_bold().text_color("#ffffff").child(shown))
        .child(div().flex_1().min_w(0).truncate().text_size(15).font_semibold().child(`換圖示：${name}`)))
      .child(label("1～2 個字，或一個 emoji。清空就用回原本的"))
      .child(Input.new(this.input).h(36).px(10).rounded(9).border_1().border_color(t.accent).bg(t.background).text_size(12.8).text_color(t.foreground))
      .child(label("顏色"))
      .child(v_flex().gap(8).children([Object.keys(MARK), MORE].map((row) => h_flex().gap(10).children(row.map((c) =>
        div().id(`icon-color-${c}`).size(26).rounded(7).border_2().border_color(c === color ? t.foreground : t.popover)
          .bg(fill(c)).cursor_pointer().on_click((_e, cx) => { this.color = c; this.input.focus(); cx.notify(); }))))))
      .child(h_flex().pt(20).gap(8).justify_end()
        .child(button("icon-cancel", "取消", false, () => closeOverlay(props().overlay)))
        .child(button("icon-save", "儲存", true, () => this.save())));
  }
}
