// c-mods: the mod manager.
// With props { footer: true } it is the sidebar footer (in place of workspace-chrome's):
// Mods, Settings and Add machine. Opened as a dialog (mod.open) it lists every mod:
// mine or Herdr's, shown in the layout or not, errors, and what the repo has that's newer.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar } from "gpui-base";
import { theme, run, props, closeOverlay, exec, appHome, readTextFile, shared, layout, updates, notify } from "herdr";

const ME = "c-mods";
const win = (p) => p.replace(/\//g, "\\");

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, as in workspace-chrome.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// config.json: { "repo": "D:\\...\\herdr-mods" }, written by install.ps1.
async function repoPath() {
  const text = await readTextFile(`${appHome()}/mods/${ME}/config.json`).catch(() => null);
  try {
    return JSON.parse(text ?? "{}").repo || null;
  } catch {
    return null;
  }
}

async function script(args) {
  const r = await exec("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", win(`${appHome()}/mods/${ME}/mods.ps1`), ...args], { timeout: 60000 });
  if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split("\n").pop() || "mods.ps1 failed");
  return JSON.parse(r.stdout);
}

// Errors `herdr-app status` reports, by mod name.
async function errors(names) {
  const r = await exec("herdr-app", ["status"]).catch(() => null);
  let list = [];
  try {
    list = JSON.parse(r?.stdout ?? "{}").errors ?? [];
  } catch {}
  const out = {};
  for (const e of list) {
    const text = typeof e === "string" ? e : JSON.stringify(e);
    const n = names.find((n) => text.includes(`mods/${n}`) || text.includes(`mods\\${n}`) || text.includes(`"${n}"`));
    if (n) out[n] = (out[n] ? out[n] + "\n" : "") + (typeof e === "string" ? e : e.message ?? text);
  }
  return out;
}

class Footer {
  static render() {
    const t = theme();
    const collapsed = narrow();
    const row = (id, icon, label, dim, action) => h_flex().id(id).h(28).px(8).gap(9).items_center().rounded(8)
      .when(collapsed, el => el.relative().w(32).px(0).justify_center().tooltip(label))
      .text_color(dim ? t.dim : t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
      .on_click(action).child(svg(`mods/workspace-chrome/${icon}.svg`).size(14))
      .when(!collapsed, el => el.child(label));
    const ready = div().size(6).rounded_full().bg(t.accent);
    return v_flex().size_full().bg(t.chrome).border_t(1).border_color(t.border).px(8).pt(4).pb(8).text_size(13)
      .when(collapsed, el => el.px(0).items_center())
      .child(row("mods", "layers", "Mods", false, () => run("mod.open", { name: ME })))
      .child(row("settings", "settings", "Settings", false, () => run("app.settings"))
        .when(Boolean(updates().app.ready), el => el.child(collapsed ? ready.absolute().top(5).right(6) : ready)))
      .child(row("machine", "plus", "Add machine", true, () => run("mod.open", { name: "machine-add" })));
  }
}

export default class Mods extends View {
  init(_props, cx) {
    if (props()?.footer) return;
    this.list = null;
    this.error = null;
    this.repo = null;
    this.errs = {};
    this.busy = {};
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.load(cx);
  }

  load(cx) {
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        this.repo = await repoPath();
        this.list = await script(["-Action", "list", "-AppHome", win(appHome()), "-Repo", this.repo ? win(this.repo) : "", "-Layout", String(shared("layout") ?? "")]);
        this.errs = await errors(this.list.map((m) => m.name));
        this.error = null;
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  update(m, cx) {
    this.busy[m.name] = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await script(["-Action", "update", "-AppHome", win(appHome()), "-Repo", win(this.repo), "-Name", m.name]);
        notify({ title: `${m.name} 已${m.installed ? "更新" : "安裝"}`, level: "success" });
      } catch (e) {
        notify({ title: `${m.name} 沒裝好`, body: String(e?.message ?? e), level: "error" });
      }
      delete this.busy[m.name];
      this.load(cx);
    });
  }

  close() {
    closeOverlay(props().overlay);
  }

  button(t, id, label, onClick, accent) {
    return div().id(id).flex_none().px(10).py(4).rounded(7).border_1().border_color(accent ? t.accent : t.border).bg(t.raised).cursor_pointer()
      .text_size(12.5).text_color(accent ? t.accent : t.foreground).hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(onClick).child(label);
  }

  badge(t, text, color) {
    return div().flex_none().px(6).rounded(5).border_1().border_color(color).text_size(11).text_color(color).child(text);
  }

  heading(t, text) {
    return div().pt(18).pb(6).text_size(12).font_semibold().text_color(t.dim).child(text);
  }

  row(t, m, cx) {
    const err = this.errs[m.name];
    const folder = m.installed ? `${appHome()}/mods/${m.name}` : this.repo && `${this.repo}/mods/${m.name}`;
    const actions = [];
    if (this.busy[m.name]) actions.push(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900));
    else if (m.repo === "changed") actions.push(this.button(t, `u-${m.name}`, "更新", () => this.update(m, cx), true));
    else if (m.repo === "missing" && !m.installer) actions.push(this.button(t, `i-${m.name}`, "安裝", () => this.update(m, cx), true));
    if (folder) actions.push(this.button(t, `f-${m.name}`, "資料夾", () => exec("explorer", [win(folder)]).catch(() => null)));
    const about = m.repo === "missing" && m.installer
      ? `還沒裝。用 install.ps1 裝：powershell -ExecutionPolicy Bypass -File mods\\${m.name}\\install.ps1`
      : m.title;
    return h_flex().id(`m-${m.name}`).w_full().gap(14).py(10).items_center().border_b(1).border_color(t.border)
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().gap(7).items_center()
          .child(div().text_size(14).text_color(m.installed ? t.foreground : t.muted).child(m.name))
          .when(m.inLayout, (el) => el.child(this.badge(t, "版面中", t.dim)))
          .when(m.repo === "changed", (el) => el.child(this.badge(t, "有新版", t.accent)))
          .when(m.repo === "missing", (el) => el.child(this.badge(t, "未安裝", t.dim)))
          .when(Boolean(err), (el) => el.child(this.badge(t, "錯誤", t.blocked))))
        .when(Boolean(about), (el) => el.child(div().text_size(12.5).text_color(t.dim).child(about)))
        .when(Boolean(err), (el) => el.child(div().text_size(12).text_color(t.blocked).child(err))))
      .child(h_flex().flex_none().gap(6).items_center().children(actions));
  }

  render(cx) {
    if (props()?.footer) return Footer.render();
    const t = theme();
    const list = this.list ?? [];
    const mine = list.filter((m) => !m.shipped);
    const herdr = list.filter((m) => m.shipped);
    const newer = mine.filter((m) => m.repo === "changed").length;
    const body = v_flex().px(26).pt(20).pb(22)
      .child(h_flex().gap(10).items_center()
        .child(div().flex_1().text_size(16).font_semibold().text_color(t.foreground).child("Mods"))
        .when(this.loading, (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900)))
        .child(this.button(t, "reload", "重新整理", () => this.load(cx))))
      .child(div().pt(4).text_size(12.5).text_color(t.dim).child(
        this.repo ? `repo：${this.repo}${newer ? `（${newer} 個有新版）` : ""}` : "還沒設定 repo（mods/c-mods/config.json），只列出已裝的 mod。"))
      .when(Boolean(this.error), (el) => el.child(div().pt(10).text_size(12.5).text_color(t.blocked).child(this.error)))
      .when(mine.length > 0, (el) => el.child(this.heading(t, "我的 MOD")).children(mine.map((m) => this.row(t, m, cx))))
      .when(herdr.length > 0, (el) => el.child(this.heading(t, "HERDR 內建")).children(herdr.map((m) => this.row(t, m, cx))));
    return div().id("c-mods").track_focus(this.handle).relative().w_full().h(560).min_h(0)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        cx.stop_propagation();
        this.close();
      })
      .child(div().id("cm-body").size_full().overflow_y_scroll().child(body))
      .child(Scrollbar.vertical("cm-body").mode("always").absolute().inset_0());
  }
}
