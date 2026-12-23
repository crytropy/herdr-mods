import { View, div, svg, image } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, run, openOverlay, theme, window, shared, layout, settings, focused, exec, nextCommand } from "herdr";
import { postUsageToasts } from "./usage.js";

// Same as the changes mod: the focused pane's folder, on its machine.
function location() {
  const space = spaces().find((s) => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on };
}

// What the Git button shows: branch, how many branches and worktrees, uncommitted files.
async function gitSummary({ cwd, on }) {
  if (!cwd) return null;
  const git = (args) => exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args], { cwd, on, timeout: 15000 });
  const [head, refs, trees, status] = await Promise.all([
    git(["rev-parse", "--abbrev-ref", "HEAD"]),
    git(["for-each-ref", "--format=x", "refs/heads"]),
    git(["worktree", "list", "--porcelain"]),
    git(["status", "--porcelain=v1", "-z", "--untracked-files=normal"]),
  ]);
  if (head.code !== 0) return null;
  return {
    branch: head.stdout.trim(),
    branches: refs.stdout.split("\n").filter(Boolean).length,
    worktrees: trees.stdout.split("\n").filter(l => l.startsWith("worktree ")).length,
    dirty: status.stdout.split("\0").filter(Boolean).length,
  };
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The first block showing this mod (its id is random, given when herdr placed it).
function findMod(node, mod) {
  if (node?.content?.mod === mod) return node;
  for (const child of node?.children ?? []) {
    const found = findMod(child, mod);
    if (found) return found;
  }
  return null;
}

// The Agent Usage panel, when the side panel holds one (the agent-usage mod is installed apart).
const usageBlock = (root) => find(root, "panel-body")?.children?.find(n => n.content?.mod === "agent-usage") ?? null;

// Show one child of the side panel's stack (the panel itself may be hidden).
const showPanel = (child) => { run("layout.select", { stack: "panel-body", child }); run("layout.show", { id: "panel" }); };

// The biggest nodes holding nothing but these mods: a column with only c-pr and c-issue
// is one node, so hiding it gives back its whole width.
function nodesOf(node, mods) {
  const only = (n) => n?.children?.length ? n.children.every(only) : mods.includes(n?.content?.mod);
  return only(node) ? [node] : (node?.children ?? []).flatMap(child => nodesOf(child, mods));
}

// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

export default class Tabs extends View {
  init(_props, cx) {
    this.git = null; this.gitAt = 0; this.gitBusy = false;
    cx.timer.every(1000, cx => this.pollGit(cx));
    // A usage toast runs c-tabs.open-usage when clicked.
    cx.spawn(async () => {
      for (;;) {
        if (await nextCommand() !== "open-usage") continue;
        const usage = usageBlock(layout());
        if (usage) showPanel(usage.id);
      }
    });
    this.usageAt = 0; this.usageBusy = false;
    cx.timer.every(15000, cx => this.pollUsage(cx));
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    try { this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}"); } catch { this.panels = {}; }
    if (!this.panels || typeof this.panels !== "object" || Array.isArray(this.panels)) this.panels = {};
    this.swipe = { acc: 0, steps: 0, at: 0, last: 0 };
  }

  // Every 10 s, or at once when the focused folder changes. Only with a c-git block in the layout.
  pollGit(cx) {
    if (this.gitBusy || !find(layout(), "c-git")) return;
    const where = location(), key = JSON.stringify(where);
    // In the background only a new folder is read; the 10 s refresh waits for the window.
    if (key === this.gitKey && (window()?.active === false || Date.now() - this.gitAt < 10000)) return;
    if (key !== this.gitKey) this.git = null;
    this.gitKey = key; this.gitBusy = true;
    cx.spawn(async cx => {
      try { const git = await gitSummary(where); if (this.gitKey === key) this.git = git; }
      catch { if (this.gitKey === key) this.git = null; }
      finally { this.gitBusy = false; this.gitAt = Date.now(); cx.notify(); }
    });
  }

  // Every 15 s, or every 60 s while the window is in the background. Only with a usage block in the layout.
  pollUsage(cx) {
    if (this.usageBusy || !usageBlock(layout())) return;
    const now = Date.now();
    if (window()?.active === false && now - this.usageAt < 60000) return;
    this.usageBusy = true; this.usageAt = now;
    cx.spawn(async () => {
      try { await postUsageToasts("c-tabs.open-usage"); }
      catch { /* the next tick tries again */ }
      finally { this.usageBusy = false; }
    });
  }

  // One tab per wheel notch. A touchpad or smooth-scrolling mouse sends many
  // small events per gesture: a short swipe or one smoothed notch (about
  // 25 px) switches one tab, a longer swipe keeps going a tab per 60 px, at
  // most one every 100 ms so each shows.
  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe, now = Date.now();
    // Phases often arrive only as moves (a macOS touchpad included): a pause
    // or a turn starts a new gesture.
    if (e.touch_phase === "started" || now - s.at > 250 || e.delta.y * s.acc < 0) Object.assign(s, { acc: 0, steps: 0 });
    s.at = now;
    s.acc += e.delta.y;
    const need = s.steps ? 60 : 20;
    if (Math.abs(s.acc) < need || now - s.last < 100) return;
    s.acc -= Math.sign(s.acc) * need;
    s.steps++;
    s.last = now;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) showPanel(want);
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    const t = theme();
    const space = spaces().find(p => p.active);
    // Settled tabs show as a dot on their space in c-spaces instead.
    const shown = (space?.tabs ?? []).filter(tab => !tab.settled);
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const item = (c, i) => {
      const lead = panes().find(p => p.tab === c.id && p.program?.agent) ?? panes().find(p => p.tab === c.id);
      const program = lead?.program;
      const name = label(c, lead);
      return h_flex().id(`tab-${c.id}`).h(29).px(10).gap(7).rounded(7).items_center().flex_none().text_size(12.8)
        // A rename or status dot on this or an earlier tab can push the active one out.
        .when(i <= active, el => el.on_size_change((_size, cx) => { this.scroll.scroll_to_item(active); cx.notify(); }))
        .border(1).border_color(c.active ? t.border : t.chrome).bg(c.active ? t.raised : t.chrome).text_color(c.active ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14)))
        .child(div().max_w(170).truncate().child(c.zoomed ? `${name} Z` : name))
        .when(c.status === "working", el => el.child(svg("mods/c-tabs/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
        .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(6).rounded(3).bg(t[c.status])))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).text_color(t.dim).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.settle", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
    };
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const hasGit = Boolean(find(root, "c-git"));
    const usage = usageBlock(root);
    const enabled = [...(shared("workspace.panels") ?? ["files", "changes"]), ...(hasGit ? ["c-git"] : []), ...(usage ? [usage.id] : [])];
    this.syncPanel(space, panel, body, enabled);
    const g = this.git;
    const gitLabel = h_flex().gap(5).items_center().min_w(0)
      .child(div().max_w(120).truncate().child(g?.branch ?? "Git"))
      .when(Boolean(g), el => el.child(div().text_color(t.dim).child(`${g.branches} br · ${g.worktrees} wt`))
        .when(g.dirty > 0, el => el.child(div().text_color(t.blocked).child(`●${g.dirty}`))));
    const panelButton = (id, label, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(26).px(8).gap(5).flex_none().items_center().rounded(6)
        .text_size(12).bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click(() => {
          if (on) run("layout.hide", { id: "panel" });
          else showPanel(id);
        }).child(svg(icon).size(14)).child(label);
    };
    // c-note sits in its own column, not in the side panel: the button only shows or hides it.
    const note = findMod(root, "c-note");
    const noteButton = () => h_flex().id("panel-c-note").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
      .text_size(12).bg(note.hidden ? t.chrome : t.selected).text_color(note.hidden ? t.muted : t.foreground)
      .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
      .on_click(() => run("layout.toggle", { id: note.id }))
      .child(svg("mods/c-note/note.svg").size(14)).child("筆記");
    // c-pr and c-issue share one button, wherever the layout puts them.
    const github = nodesOf(root, ["c-pr", "c-issue"]), githubOn = github.some(n => !n.hidden);
    const githubButton = () => h_flex().id("panel-github").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
      .text_size(12).bg(githubOn ? t.selected : t.chrome).text_color(githubOn ? t.foreground : t.muted)
      .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
      .on_click(() => { for (const n of github) run(githubOn ? "layout.hide" : "layout.show", { id: n.id }); })
      .child(svg("mods/c-tabs/pull-request.svg").size(14)).child("GitHub");
    return h_flex().size_full().min_w(0).px(10).pl(lightsPadding).gap(3).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel(e => this.wheel(e))
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_center().gap(3).overflow_x_scrollbar().track_scroll(this.scroll)
        .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } })
        .children(shown.map(item)))
      .child(button("tab-new", "+", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })))
      .when(Boolean(note), el => el.child(noteButton()))
      .when(hasGit, el => el.child(panelButton("c-git", gitLabel, "mods/c-git/branch.svg")))
      .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
      .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
      .when(Boolean(usage), el => el.child(panelButton(usage.id, "用量", "mods/agent-usage/usage.svg")))
      .when(github.length > 0, el => el.child(githubButton()))
      .when(w?.buttons, el => el.child(button("minimize", w.platform === "windows" ? svg("mods/c-tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/c-tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/c-tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}
