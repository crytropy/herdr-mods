// 右側的筆記本面板：列出筆記，點開就能寫，停手一下就自動存檔。
// 每則筆記是一個 .md 檔，預設放在 ~/.config/herdr-app/c-note/；
// config.json 的 folder 可以換到別的資料夾。刪掉的筆記搬到那個資料夾的 .trash/。
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState } from "gpui-base";
import { readTextFile, writeTextFile, watchFolder, appHome, theme, settings, checking } from "herdr";
import { mkdir, readdir, unlink } from "fs/promises";

const CONFIG = "mods/c-note/config.json";
const SAVE_MS = 600;
const EMPTY = "（空白筆記）";

const pad = (n) => String(n).padStart(2, "0");
const base = (p) => p.split(/[\\/]/).pop();

function stamp(d = new Date()) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

// 檔名是建立時間（20261212-143015.md），列表上顯示成 2026-12-12 14:30。
function when(name) {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(name);
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : "";
}

// 第一行有字的就是標題，前面的 # 拿掉。
function titleOf(text) {
  const line = (text ?? "").split("\n").map((s) => s.replace(/^\s*#+\s*/, "").trim()).find(Boolean);
  return line || EMPTY;
}

async function folder() {
  const text = await readTextFile(`${appHome()}/${CONFIG}`).catch(() => null);
  if (text) {
    try {
      const f = String(JSON.parse(text.replace(/^﻿/, ""))?.folder ?? "").trim();
      if (f) return f.replace(/[\\/]+$/, "");
    } catch {
      throw new Error(`${CONFIG} 不是正確的 JSON`);
    }
  }
  return `${appHome()}/c-note`;
}

export default class Notes extends View {
  init(_props, cx) {
    this.dir = null;
    this.notes = [];          // [{ name, title }]，新的在上面
    this.titles = new Map();  // 檔名 → 標題，免得每次都重讀全部的檔
    this.error = null;
    this.current = null;      // 正在寫的筆記檔名；null 是在列表
    this.base = null;         // 磁碟上的內容（存檔時拿來確認沒人動過）
    this.editor = null;
    this.dirty = false;
    this.saving = false;
    this.conflict = false;    // 外面改過了，自動存檔先停
    this.status = null;       // 標題列右邊的小字
    this.confirm = null;      // 按過一次「刪除」的那則
    this.leaving = false;     // 按過一次「返回」，但還有沒存的
    this.saveTask = null;
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        this.dir = await folder();
        await mkdir(this.dir, { recursive: true });
      } catch (e) {
        this.error = `開不了筆記資料夾：${e?.message ?? e}`;
        cx.notify();
        return;
      }
      await this.refresh(cx, null);
      for (;;) {
        let changed;
        try { this.watch = watchFolder(this.dir); changed = await this.watch; }
        catch { await cx.sleep(3000); changed = null; }   // 監看不了就每 3 秒看一次
        if (this.closed) return;
        if (changed && !changed.length) continue;
        await cx.sleep(150);   // 存檔常常一次觸發好幾個事件，等它停
        await this.refresh(cx, changed);
        await this.syncOpen(cx);
      }
    });
  }

  path(name) { return `${this.dir}/${name}`; }

  // 重讀列表。changed 是有變動的路徑；null 代表全部重讀。
  async refresh(cx, changed) {
    let names;
    try { names = (await readdir(this.dir)).filter((n) => /\.md$/i.test(n)); }
    catch (e) { this.error = `讀不到筆記資料夾：${e?.message ?? e}`; cx.notify(); return; }
    if (changed === null) this.titles.clear();
    else for (const p of changed) this.titles.delete(base(p));
    names.sort().reverse();
    const notes = [];
    for (const name of names) {
      if (!this.titles.has(name)) {
        const text = await readTextFile(this.path(name)).catch(() => null);
        if (text === null) continue;
        this.titles.set(name, titleOf(text));
      }
      notes.push({ name, title: this.titles.get(name) });
    }
    this.notes = notes;
    this.error = null;
    cx.notify();
  }

  // 正在寫的那則在外面被改了：還沒改過就直接換成新的；改過了就等存檔時擋下來。
  async syncOpen(cx) {
    const name = this.current;
    if (!name || this.dirty || this.saving) return;
    const text = await readTextFile(this.path(name)).catch(() => null);
    if (this.current !== name || this.dirty) return;
    if (text === null) { this.status = "這則筆記在外面被刪掉了"; cx.notify(); return; }
    if (text === this.base) return;
    this.base = text;
    this.editor.set_value(text);
    this.status = "外面改過了，已更新";
    cx.notify();
  }

  ensureEditor() {
    if (this.editor) return;
    const t = theme();
    this.editor = EditorState.new({
      language: "markdown", value: "", soft_wrap: true, folding: false, line_numbers: false,
      syntax: { keyword: t.ansi4, string: t.ansi2, comment: t.dim, function: t.ansi6, heading: t.ansi4, code: t.ansi2, quote: t.dim, link: t.ansi6 },
    });
    this.editor.on("change", (_e, cx) => {
      if (this.current === null) return;
      const dirty = this.editor.value() !== this.base;
      if (dirty !== this.dirty) { this.dirty = dirty; this.leaving = false; cx.notify(); }
      if (dirty) this.schedule(cx);
    });
  }

  // 停手 SAVE_MS 後才存，不是每打一個字就存。
  schedule(cx) {
    if (this.conflict) return;
    this.saveTask?.cancel();
    this.saveTask = cx.timer.after(SAVE_MS, (cx) => { this.save(cx); });
  }

  async save(cx) {
    this.saveTask?.cancel();
    this.saveTask = null;
    const name = this.current;
    if (name === null || !this.dirty || this.saving || this.conflict) return;
    const value = this.editor.value();
    this.saving = true;
    this.status = "儲存中…";
    cx.notify();
    try {
      // base 是開始改時的內容：外面改過的話 herdr 會擋下來，不會蓋掉別人的。
      await writeTextFile(this.path(name), value, this.base);
      if (this.current === name) {
        this.base = value;
        this.titles.set(name, titleOf(value));
        this.dirty = this.editor.value() !== value;
        this.status = "已儲存";
      }
    } catch {
      if (this.current === name) { this.conflict = true; this.status = "外面改過了，沒存"; }
    }
    this.saving = false;
    if (this.current === name && this.dirty) this.schedule(cx);
    cx.notify();
  }

  async openNote(name, cx) {
    const text = await readTextFile(this.path(name)).catch(() => null);
    if (text === null) { this.error = "讀不到這則筆記"; cx.notify(); return; }
    this.ensureEditor();
    this.current = name;
    this.base = text;
    this.dirty = this.conflict = this.leaving = false;
    this.status = null;
    this.confirm = null;
    this.editor.set_value(text);
    this.editor.focus();
    cx.notify();
  }

  create(cx) {
    cx.spawn(async (cx) => {
      let name = `${stamp()}.md`;
      for (let i = 2; this.notes.some((n) => n.name === name); i++) name = `${stamp()}-${i}.md`;
      try { await writeTextFile(this.path(name), "", null); }
      catch (e) { this.error = `建不了新筆記：${e?.message ?? e}`; cx.notify(); return; }
      this.titles.set(name, EMPTY);
      await this.refresh(cx, []);
      await this.openNote(name, cx);
    });
  }

  // 回到列表：先把還沒存的存起來；整則是空的就順手刪掉。
  back(cx) {
    if (this.conflict && this.dirty && !this.leaving) {
      this.leaving = true;
      this.status = "還有沒存的，再按一次返回會丟掉";
      cx.notify();
      return;
    }
    cx.spawn(async (cx) => {
      while (this.saving) await cx.sleep(50);
      await this.save(cx);
      const name = this.current;
      if (name && !this.conflict && this.editor.value().trim() === "") {
        await unlink(this.path(name)).catch(() => {});
      }
      this.current = null;
      this.base = null;
      this.dirty = this.conflict = this.leaving = false;
      this.status = null;
      this.editor?.blur();
      await this.refresh(cx, name ? [name] : []);
    });
  }

  // 丟掉自己改的，換成磁碟上的內容。
  reload(cx) {
    const name = this.current;
    cx.spawn(async (cx) => {
      const text = await readTextFile(this.path(name)).catch(() => null);
      if (this.current !== name) return;
      if (text === null) { this.status = "這則筆記在外面被刪掉了"; cx.notify(); return; }
      this.base = text;
      this.dirty = this.conflict = this.leaving = false;
      this.editor.set_value(text);
      this.status = null;
      cx.notify();
    });
  }

  // 第一次按變成「確定？」，再按一次才刪。刪掉的搬到 .trash/，不是真的不見。
  remove(name, cx) {
    if (this.confirm !== name) { this.confirm = name; cx.notify(); return; }
    this.confirm = null;
    cx.spawn(async (cx) => {
      try {
        const text = await readTextFile(this.path(name));
        if (text !== null) {
          const trash = `${this.dir}/.trash`;
          await mkdir(trash, { recursive: true });
          let to = `${trash}/${name}`;
          if (await readTextFile(to).catch(() => null) !== null) to = `${trash}/${stamp()}-${name}`;
          await writeTextFile(to, text, null);
          await unlink(this.path(name));
        }
      } catch (e) {
        this.error = `刪不掉：${e?.message ?? e}`;
      }
      await this.refresh(cx, [name]);
    });
  }

  button(id, label, onClick, t, strong = false) {
    return div().id(id).px(10).h(24).flex().flex_none().items_center().rounded(6).cursor_pointer().text_size(12)
      .text_color(strong ? t.foreground : t.muted)
      .when(strong, (el) => el.bg(t.hover))
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => onClick(cx))
      .child(label);
  }

  renderList(t) {
    const bar = h_flex().h(36).flex_none().px(10).gap(6).items_center().border_b(1).border_color(t.border)
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).font_medium().child("筆記"))
      .child(this.button("c-note-new", "＋ 新筆記", (cx) => this.create(cx), t, true));

    let body;
    if (this.dir === null && !this.error) {
      body = div().p(14).text_color(t.dim).child("讀取中…");
    } else if (this.notes.length === 0) {
      body = v_flex().flex_1().items_center().justify_center().gap(10).text_color(t.dim)
        .child("還沒有筆記")
        .child(this.button("c-note-first", "寫第一則", (cx) => this.create(cx), t, true));
    } else {
      body = v_flex().id("c-note-list").flex_1().min_h(0).overflow_y_scrollbar().py(4)
        .children(this.notes.map((n) => {
          const sure = this.confirm === n.name;
          return h_flex().id(`c-note-${n.name}`).px(12).py(7).gap(8).items_center().cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { this.confirm = null; cx.spawn((cx) => this.openNote(n.name, cx)); })
            .child(v_flex().flex_1().min_w(0)
              .child(div().truncate().text_size(13).text_color(n.title === EMPTY ? t.dim : t.foreground).child(n.title))
              .child(div().truncate().text_size(11).text_color(t.dim).child(when(n.name) || n.name)))
            .child(div().id(`c-note-del-${n.name}`).px(8).h(22).flex().flex_none().items_center().rounded(6).text_size(11.5)
              .text_color(sure ? t.ansi1 : t.dim)
              .hover((s) => s.bg(t.background))
              .on_click((_e, cx) => { cx.stop_propagation(); this.remove(n.name, cx); })
              .child(sure ? "確定刪除？" : "刪除"));
        }));
    }
    return [bar, body];
  }

  renderNote(t) {
    const font = settings();
    const bar = h_flex().h(36).flex_none().px(6).gap(6).items_center().border_b(1).border_color(t.border)
      .child(this.button("c-note-back", "← 返回", (cx) => this.back(cx), t))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).font_medium()
        .child(titleOf(this.editor.value()) + (this.dirty ? " ●" : "")))
      .when(Boolean(this.status), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(this.status)))
      .when(this.conflict, (el) => el.child(this.button("c-note-reload", "重新載入", (cx) => this.reload(cx), t, true)));
    const body = Editor.new(this.editor).font_family(font.font_family).text_size(font.font_size).flex_1().min_h(0);
    return [bar, body];
  }

  render() {
    const t = theme();
    const [bar, body] = this.current !== null && this.editor ? this.renderNote(t) : this.renderList(t);
    return v_flex().id("c-note").size_full().min_h(0).overflow_hidden().bg(t.background).text_color(t.foreground).text_size(14)
      .on_key_down((e, cx) => {
        const k = e.keystroke;
        if ((k === "cmd-s" || k === "ctrl-s") && this.current !== null) {
          cx.spawn((cx) => this.save(cx));
          cx.stop_propagation();
        }
      })
      .child(bar)
      .when(Boolean(this.error), (el) => el.child(div().flex_none().px(12).py(6).text_size(12).text_color(t.ansi1).child(this.error)))
      .child(body);
  }

  close() {
    this.closed = true;
    this.watch?.cancel();
    this.saveTask?.cancel();
    this.editor?.release();
  }
}
