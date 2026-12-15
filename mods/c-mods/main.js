// c-mods: the mod manager.
// With props { footer: true } it is the sidebar footer (in place of workspace-chrome's):
// Mods, Settings and Add machine. Opened as a dialog (mod.open) it lists the mods you
// added (not Herdr's): running or stopped, errors; stop, start, delete, open the folder.
// It also checks the repo (config.json) for newer copies of your mods: a dot on the Mods
// row, 有更新 on the mod, and 更新 copies the repo's files over yours.
// Each mod shows its version (mod.json's "version", SemVer) and when it was last updated.
// Stopping moves the folder to <appHome>/mods-disabled and hides its layout blocks.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar } from "gpui-base";
import { theme, run, props, closeOverlay, exec, appHome, readTextFile, layout, updates, notify, checking, shared, setShared, window } from "herdr";

const ME = "c-mods";
// The mods with a newer copy in the repo, shared so the footer and the window agree:
// [{ name, from, to }], from and to being your version and the repo's.
const KEY_UPDATES = "c-mods.updates";
const CHECK_MS = 30 * 60 * 1000;
// An older c-mods shared bare names; they still count.
const pending = () => (Array.isArray(shared(KEY_UPDATES)) ? shared(KEY_UPDATES) : []).map((u) => (typeof u === "string" ? { name: u } : u));
const newerOf = (name) => pending().find((u) => u.name === name);
// Not window().platform: window() is null while the app starts, when the footer already checks for updates.
const WINDOWS = !appHome().startsWith("/");
const win = (p) => p.replace(/\//g, "\\");

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Every layout block showing this mod, floating ones too.
function blocks(node, name, out = []) {
  if (!node) return out;
  if (node.content?.mod === name && node.id) out.push(node);
  for (const child of [...(node.children ?? []), ...(node.floating ?? [])]) blocks(child, name, out);
  return out;
}

// The sidebar's rail goes by its width, as in workspace-chrome.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// config.json: { "repo": "D:\\...\\herdr-mods" }, written by install.ps1 or by hand.
async function repoPath() {
  const text = await readTextFile(`${appHome()}/mods/${ME}/config.json`).catch(() => null);
  try {
    return JSON.parse(text ?? "{}").repo || null;
  } catch {
    return null;
  }
}

// The repo's GitHub page, from its origin remote.
async function githubUrl(repo) {
  if (!repo) return null;
  const r = await exec("git", ["remote", "get-url", "origin"], { cwd: repo }).catch(() => null);
  const url = r?.code === 0 ? r.stdout.trim() : "";
  const m = /github\.com[:/]([^/]+)\/(.+?)(\.git)?$/.exec(url);
  return m ? `https://github.com/${m[1]}/${m[2]}` : null;
}

async function script(action, name = "", repo = "") {
  const dir = `${appHome()}/mods/${ME}`;
  const r = WINDOWS
    ? await exec("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", win(`${dir}/mods.ps1`), "-AppHome", win(appHome()), "-Action", action,
      ...(name ? ["-Name", name] : []), ...(repo ? ["-Repo", win(repo)] : [])], { timeout: 60000 })
    : await exec("node", [`${dir}/mods.mjs`, action, appHome(), name, repo], { timeout: 60000 });
  if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split("\n").pop() || "the c-mods helper failed");
  return JSON.parse(r.stdout);
}

// A folder in the file manager, or a page in the browser.
function openOutside(target) {
  const opener = WINDOWS ? "explorer" : window()?.platform === "linux" ? "xdg-open" : "open";
  return exec(opener, [target]).catch(() => null);
}

// Fetches the repo and asks which of your mods differ from its default branch.
async function checkUpdates() {
  const repo = await repoPath();
  if (!repo) return;
  setShared(KEY_UPDATES, await script("check", "", repo));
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

function footer() {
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
    .child(row("mods", "layers", "Mods", false, () => run("mod.open", { name: ME }))
      .when(pending().length > 0, el => el.child(collapsed ? ready.absolute().top(5).right(6) : ready)))
    .child(row("settings", "settings", "Settings", false, () => run("app.settings"))
      .when(Boolean(updates().app.ready), el => el.child(collapsed ? ready.absolute().top(5).right(6) : ready)))
    .child(row("machine", "plus", "Add machine", true, () => run("mod.open", { name: "machine-add" })));
}

export default class Mods extends View {
  init(_props, cx) {
    if (props()?.footer) {
      if (checking()) return;
      const check = (cx) => cx.spawn(async () => { await checkUpdates().catch(() => null); });
      cx.timer.every(CHECK_MS, check);
      check(cx);
      return;
    }
    this.list = null;
    this.error = null;
    this.github = null;
    this.errs = {};
    this.busy = {};
    this.deleting = null; // the mod whose 刪除 was clicked once
    this.handle = cx.focus_handle();
    this.handle.focus();
    // `herdr-app check` runs init for real; a helper started here outlives the check.
    if (checking()) return;
    cx.spawn(async (cx) => {
      this.github = await githubUrl(await repoPath());
      cx.notify();
    });
    this.load(cx);
    this.check(cx);
  }

  load(cx) {
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        this.list = await script("list");
        this.errs = await errors(this.list.map((m) => m.name));
        this.error = null;
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  check(cx) {
    this.checkingUpdates = true;
    cx.notify();
    cx.spawn(async (cx) => {
      await checkUpdates().catch(() => null);
      this.checkingUpdates = false;
      cx.notify();
    });
  }

  // Updates these mods one after another, then checks again.
  // Handlers pass their own cx: a cx kept from render is dead by the time the click comes.
  update(names, cx) {
    // c-mods goes last: copying its own files reloads it and ends this loop.
    names = [...names.filter((n) => n !== ME), ...names.filter((n) => n === ME)];
    for (const n of names) this.busy[n] = true;
    this.deleting = null;
    cx.notify();
    cx.spawn(async (cx) => {
      const repo = await repoPath();
      const done = [];
      for (const n of names) {
        try {
          await script("update", n, repo ?? "");
          done.push(n);
        } catch (e) {
          notify({ title: `${n} 沒有更新`, body: String(e?.message ?? e), level: "error" });
        }
        delete this.busy[n];
      }
      if (done.length) notify({ title: `已更新 ${done.join("、")}`, level: "success" });
      this.load(cx);
      this.check(cx);
    });
  }

  act(m, action, cx) {
    this.busy[m.name] = true;
    this.deleting = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        // Hide its blocks first, so the layout never shows a missing mod.
        if (action !== "start") for (const b of blocks(layout(), m.name)) if (!b.hidden) run("layout.hide", { id: b.id });
        await script(action, m.name);
        if (action === "start") for (const b of blocks(layout(), m.name)) if (b.hidden) run("layout.show", { id: b.id });
        notify({ title: `${m.name} ${action === "stop" ? "已停止" : action === "start" ? "已啟用" : "已刪除"}`, level: "success" });
      } catch (e) {
        notify({ title: `${m.name} 沒有改成`, body: String(e?.message ?? e), level: "error" });
      }
      delete this.busy[m.name];
      this.load(cx);
    });
  }

  close() {
    closeOverlay(props().overlay);
  }

  button(t, id, label, onClick, color) {
    return div().id(id).flex_none().px(10).py(4).rounded(7).border_1().border_color(color ?? t.border).bg(t.raised).cursor_pointer()
      .text_size(12.5).text_color(color ?? t.foreground).hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(onClick).child(label);
  }

  // 使用中 | 停止: the lit half is where the mod is now; click the other half to switch.
  toggle(t, m) {
    const half = (id, label, lit, onClick) => div().id(id).px(10).py(4).text_size(12.5).cursor_pointer()
      .bg(lit ? t.selected : t.raised).text_color(lit ? t.foreground : t.dim)
      .when(!lit, (el) => el.hover((s) => s.bg(t.hover)).on_click(onClick))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .child(label);
    return h_flex().flex_none().rounded(7).border_1().border_color(t.border).overflow_hidden()
      .child(half(`on-${m.name}`, "使用中", m.running, (_e, cx) => this.act(m, "start", cx)))
      .child(div().w(1).h_full().bg(t.border))
      .child(half(`off-${m.name}`, "停止", !m.running, (_e, cx) => this.act(m, "stop", cx)));
  }

  row(t, m) {
    const err = m.running && this.errs[m.name];
    const self = m.name === ME;
    const actions = [];
    const newer = newerOf(m.name);
    // 0.1.0 · 更新於 2026-12-02 19:04, or 0.1.0 → 0.2.0 when the repo has another version.
    const version = newer?.to && newer.to !== m.version ? `${m.version ?? "沒有版號"} → ${newer.to}` : m.version;
    const meta = [version, m.updated && `更新於 ${m.updated}`].filter(Boolean).join(" · ");
    if (this.busy[m.name]) actions.push(svg("mods/c-mods/spinner.svg").size(12).text_color(t.working).spin(900));
    else {
      if (newer) actions.push(this.button(t, `u-${m.name}`, "更新", (_e, cx) => this.update([m.name], cx), t.accent));
      if (!self) {
        actions.push(this.toggle(t, m));
        actions.push(this.deleting === m.name
          ? this.button(t, `d-${m.name}`, "確定刪除？", (_e, cx) => this.act(m, "delete", cx), t.blocked)
          : this.button(t, `d-${m.name}`, "刪除", (_e, cx) => { this.deleting = m.name; cx.notify(); }));
      }
    }
    actions.push(this.button(t, `f-${m.name}`, "開啟路徑", () => openOutside(m.path)));
    // Stopping or deleting c-mods would take away the Mods row that opens this window.
    if (self) actions.push(div().flex_none().px(10).text_size(12.5).text_color(t.dim).child("無法刪除"));
    return h_flex().id(`m-${m.name}`).w_full().gap(14).py(10).items_center().when(!self, (el) => el.border_b(1).border_color(t.border))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().gap(7).items_center()
          .child(div().text_size(14).text_color(m.running ? t.foreground : t.dim).child(m.name))
          .when(Boolean(newer), (el) => el.child(div().flex_none().px(6).rounded(5).border_1().border_color(t.accent).text_size(11).text_color(t.accent).child("有更新")))
          .when(Boolean(err), (el) => el.child(div().flex_none().px(6).rounded(5).border_1().border_color(t.blocked).text_size(11).text_color(t.blocked).child("錯誤"))))
        .when(Boolean(m.title), (el) => el.child(div().text_size(12.5).text_color(t.dim).child(m.title)))
        .when(Boolean(meta), (el) => el.child(div().text_size(12).text_color(t.dim).child(meta)))
        .when(Boolean(err), (el) => el.child(div().text_size(12).text_color(t.blocked).child(err))))
      .child(h_flex().flex_none().gap(6).items_center().children(actions));
  }

  render(cx) {
    if (props()?.footer) return footer();
    const t = theme();
    const list = this.list ?? [];
    const me = list.find((m) => m.name === ME);
    const others = list.filter((m) => m.name !== ME);
    const newer = list.map((m) => m.name).filter((n) => newerOf(n) && !this.busy[n]);
    const body = v_flex().px(26).pt(20).pb(22)
      .child(h_flex().gap(10).items_center()
        .child(div().flex_1().text_size(16).font_semibold().text_color(t.foreground).child("Mods"))
        .when(this.loading || this.checkingUpdates, (el) => el.child(svg("mods/c-mods/spinner.svg").size(12).text_color(t.working).spin(900)))
        .when(newer.length > 1, (el) => el.child(this.button(t, "update-all", `全部更新（${newer.length}）`, (_e, cx) => this.update(newer, cx), t.accent)))
        .child(this.button(t, "reload", "重新整理", (_e, cx) => { this.load(cx); this.check(cx); })))
      .when(Boolean(this.github), (el) => el.child(h_flex().pt(4).child(div().id("github").text_size(12.5).text_color(t.dim).cursor_pointer()
        .hover((s) => s.text_color(t.accent))
        .on_click(() => openOutside(this.github))
        .child(this.github))))
      .when(Boolean(this.error), (el) => el.child(div().pt(10).text_size(12.5).text_color(t.blocked).child(this.error)))
      .child(div().pt(10)
        .when(Boolean(me), (el) => el.child(this.row(t, me)).child(div().h(2).mb(6).rounded(1).bg(t.dim)))
        .children(others.map((m) => this.row(t, m))));
    return div().id("c-mods").track_focus(this.handle).relative().w_full().h(560).min_h(0)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        cx.stop_propagation();
        if (this.deleting) {
          this.deleting = null;
          cx.notify();
        } else this.close();
      })
      .child(div().id("cm-body").size_full().overflow_y_scroll().child(body))
      .child(Scrollbar.vertical("cm-body").mode("always").absolute().inset_0());
  }
}
