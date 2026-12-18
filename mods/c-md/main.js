// 在窗格裡看 Markdown：排好版顯示，檔案一改就跟著更新。可以切到編輯模式直接改、存檔。
// 檔案路徑由 props().file 給（link.js 開窗格時放進去）；沒給就顯示「選檔案」。
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState, TextView } from "gpui-base";
import { readTextFile, writeTextFile, watchFolder, pickFiles, theme, settings, props, hc } from "herdr";

const base = (p) => p.split(/[\\/]/).pop();
const folder = (p) => p.replace(/[\\/][^\\/]*$/, "") || p;

// 檔案在別台機器或 docker 裡（on 是 herdr 的 machine 名字）：本機讀不到，改用 hc 去那台讀寫。
// 找不到檔案回 null，跟 readTextFile 一樣。
async function readOn(on, file) {
  const r = await hc(["file", "read", "--on", on, file]);
  if (r.code === 0) return r.stdout;
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (/"not_found"/.test(out)) return null;
  throw new Error(out.trim() || `hc 結束代碼 ${r.code}`);
}

// 跟 writeTextFile 一樣：磁碟上不是 expected 就不寫。hc 沒有這種檢查，所以先讀一次比對，
// 再用 edit 把整份舊內容換成新的（舊內容不在了 edit 也會失敗）。
async function writeOn(on, file, value, expected) {
  if ((await readOn(on, file)) !== expected) throw new Error("changed");
  if (expected === "") throw new Error("empty");
  const r = await hc(["file", "edit", "--on", on, "--old", expected, "--new", value, file]);
  if (r.code !== 0) throw new Error("changed");
}

// herdr 0.1.21 在 inline code 裡剛好從開頭空白處折行會當掉（c-issue 同樣的修法）。
// 只改顯示用的那份，檔案本身不動。
function tidy(md) {
  let fence = false;
  return md.split("\n").map((line) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence) return line;
    return line.replace(/(`+)([^`]*?)\1/g, (all, tick, body) => {
      const t = body.trim().replace(/\s{2,}/g, " ");
      return t ? `${tick}${t}${tick}` : all;
    });
  }).join("\n");
}

export default class Markdown extends View {
  init(_props, cx) {
    this.file = props()?.file ?? null;
    this.on = props()?.on ?? null;   // 檔案在哪台機器；null 是這台
    this.text = null;      // 磁碟上最後讀到的內容
    this.base = null;      // 編輯器是從哪一版改起的（存檔時拿來確認沒人動過）
    this.editor = null;
    this.mode = "read";
    this.dirty = false;
    this.error = null;
    this.note = null;      // 標題列右邊的小字：已儲存、外面改過了…
    if (this.file) this.open(cx);
  }

  open(cx) {
    this.reload(cx);
    const file = this.file;
    if (this.on) {
      // 別台機器的資料夾監看不了，每 2 秒讀一次。
      cx.spawn(async (cx) => {
        for (;;) {
          await cx.sleep(2000);
          if (this.closed || this.file !== file) return;
          await this.reload(cx);
        }
      });
      return;
    }
    cx.spawn(async (cx) => {
      for (;;) {
        if (this.file !== file) return;
        let changed;
        try { this.watch = watchFolder(folder(file)); changed = await this.watch; }
        catch { await cx.sleep(2000); changed = null; }   // 監看不了就每 2 秒看一次
        if (this.file !== file) return;
        if (changed && !changed.length) continue;   // 被 cancel 掉
        await cx.sleep(120);   // 存檔常常一次觸發好幾個事件，等它停
        await this.reload(cx);
      }
    });
  }

  async reload(cx) {
    const file = this.file;
    let text;
    try { text = this.on ? await readOn(this.on, file) : await readTextFile(file); }
    catch (e) { this.error = `讀不到檔案：${e}`; cx.notify(); return; }
    if (this.file !== file) return;
    if (text === null) { this.error = "找不到這個檔案（可能被刪掉或改名了）"; cx.notify(); return; }
    this.error = null;
    if (text === this.text) return;
    this.text = text;
    if (this.dirty) this.note = "檔案在外面被改過了，存檔前先「重新載入」";
    else this.base = text;
    if (this.editor && !this.dirty) this.editor.set_value(text);
    cx.notify();
  }

  ensureEditor() {
    if (this.editor) return;
    const t = theme();
    this.editor = EditorState.new({
      language: "markdown", value: this.base ?? "", soft_wrap: true, folding: false,
      syntax: { keyword: t.ansi4, string: t.ansi2, comment: t.dim, function: t.ansi6, heading: t.ansi4, code: t.ansi2, quote: t.dim, link: t.ansi6 },
    });
    this.editor.on("change", (_e, cx) => {
      const dirty = this.editor.value() !== this.base;
      if (dirty !== this.dirty) { this.dirty = dirty; this.note = null; cx.notify(); }
    });
  }

  setMode(mode, cx) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode === "edit") { this.ensureEditor(); this.editor.focus(); }
    else this.editor?.blur();
    cx.notify();
  }

  save(cx) {
    if (!this.editor || !this.dirty) return;
    const value = this.editor.value(), file = this.file, on = this.on;
    cx.spawn(async (cx) => {
      try {
        // expected 是開始改時的內容：外面改過的話磁碟上已經不一樣，herdr 會擋下來，不會蓋掉別人的。
        if (on) await writeOn(on, file, value, this.base);
        else await writeTextFile(file, value, this.base);
        this.text = this.base = value;
        this.dirty = this.editor.value() !== value;
        this.note = "已儲存";
      } catch (e) {
        this.note = on && e?.message === "empty" ? `沒存成：${on} 上的空檔案沒辦法從這裡存`
          : on && e?.message !== "changed" ? `沒存成：${e?.message ?? e}`
          : "沒存成：檔案在外面被改過了，先「重新載入」";
      }
      cx.notify();
    });
  }

  // 丟掉自己改的，換成磁碟上的內容。
  discard(cx) {
    this.base = this.text;
    this.dirty = false;
    this.editor?.set_value(this.text ?? "");
    this.note = null;
    cx.spawn((cx) => this.reload(cx));
    cx.notify();
  }

  pick(cx) {
    cx.spawn(async (cx) => {
      const files = await pickFiles({ prompt: "開啟" }).catch(() => null);
      if (!files?.length) return;
      this.watch?.cancel();
      this.editor?.release();
      this.editor = null; this.text = this.base = null; this.dirty = false; this.note = null; this.mode = "read";
      this.file = files[0];
      this.on = null;
      this.open(cx);
      cx.notify();
    });
  }

  button(id, label, active, onClick, t) {
    return div().id(id).px(10).h(24).flex().items_center().rounded(6).cursor_pointer().text_size(12)
      .when(active, (el) => el.bg(t.hover).text_color(t.foreground))
      .when(!active, (el) => el.text_color(t.muted).hover((s) => s.bg(t.hover)))
      .on_click((_e, cx) => onClick(cx))
      .child(label);
  }

  render() {
    const t = theme(), font = settings();
    const editing = this.mode === "edit" && this.editor;
    const source = this.dirty ? this.editor.value() : (this.text ?? "");
    if (source !== this.shownSource) { this.shownSource = source; this.shown = tidy(source); }
    const shown = this.shown;

    const bar = h_flex().h(36).flex_none().px(10).gap(6).items_center().border_b(1).border_color(t.border)
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).font_medium()
        .child((this.file ? base(this.file) : "Markdown") + (this.on ? ` · ${this.on}` : "") + (this.dirty ? " ●" : "")))
      .when(Boolean(this.note), (el) => el.child(div().text_size(11.5).text_color(t.dim).truncate().child(this.note)))
      .when(Boolean(this.file), (el) => el
        .when(this.dirty, (el) => el
          .child(this.button("c-md-discard", "重新載入", false, (cx) => this.discard(cx), t))
          .child(this.button("c-md-save", "儲存", true, (cx) => this.save(cx), t)))
        .child(h_flex().gap(2).p(2).rounded(8).border_1().border_color(t.border)
          .child(this.button("c-md-read", "閱讀", this.mode === "read", (cx) => this.setMode("read", cx), t))
          .child(this.button("c-md-edit", "編輯", this.mode === "edit", (cx) => this.setMode("edit", cx), t))));

    let body;
    if (!this.file) {
      body = v_flex().flex_1().items_center().justify_center().gap(10).text_color(t.dim)
        .child("還沒有選檔案")
        .child(this.button("c-md-pick", "選一個 .md 檔", true, (cx) => this.pick(cx), t));
    } else if (this.error) {
      body = div().p(14).text_color(t.dim).child(this.error);
    } else if (this.text === null) {
      body = div().p(14).text_color(t.dim).child("讀取中…");
    } else if (editing) {
      body = Editor.new(this.editor).font_family(font.font_family).text_size(font.font_size).flex_1().min_h(0);
    } else {
      body = div().id("c-md-scroll").flex_1().min_h(0).overflow_y_scrollbar().px(20).py(14)
        .child(TextView.markdown("c-md-view", shown).selectable(true));
    }

    return v_flex().id("c-md").size_full().min_h(0).overflow_hidden().bg(t.background).text_color(t.foreground).text_size(14)
      .on_key_down((e, cx) => {
        const k = e.keystroke;
        if (k === "cmd-s" || k === "ctrl-s") { this.save(cx); cx.stop_propagation(); }
      })
      .child(bar)
      .child(body);
  }

  close() {
    this.closed = true;
    this.watch?.cancel();
    this.editor?.release();
  }
}
