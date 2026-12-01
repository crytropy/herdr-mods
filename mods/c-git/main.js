import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar } from "gpui-base";
import { spaces, panes, focused, exec, theme, window } from "herdr";

// Same as the changes mod: the focused pane's folder, on its machine.
function location() {
  const space = spaces().find((s) => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on };
}
const key = () => JSON.stringify(location());

// Reads write nothing under .git, so they never wake a folder watch.
const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false"];
const slash = (p) => (p ?? "").replace(/\\/g, "/").replace(/\/$/, "").toLowerCase();
const base = (p) => (p ?? "").replace(/[\\/]+$/, "").split(/[\\/]/).pop();

// "ahead 2, behind 1" / "gone" → { ahead, behind, gone }
function track(text) {
  return {
    ahead: Number(/ahead (\d+)/.exec(text)?.[1] ?? 0),
    behind: Number(/behind (\d+)/.exec(text)?.[1] ?? 0),
    gone: text === "gone",
  };
}

async function readRepo(cwd, on) {
  const git = (args, at = cwd) => exec("git", [...READ, ...args], { cwd: at, on, timeout: 15000 });
  const top = await git(["rev-parse", "--show-toplevel"]);
  if (top.code !== 0) return null;
  const root = top.stdout.trim();
  const [refs, remotes, trees, status, stash, head] = await Promise.all([
    git(["for-each-ref", "--sort=-committerdate", "--format=%(HEAD)%09%(refname:short)%09%(upstream:short)%09%(upstream:track,nobracket)%09%(committerdate:relative)", "refs/heads"], root),
    git(["for-each-ref", "--format=%(refname:short)", "refs/remotes"], root),
    git(["worktree", "list", "--porcelain"], root),
    git(["status", "--porcelain=v1", "-z", "--untracked-files=normal"], root),
    git(["stash", "list"], root),
    git(["rev-parse", "--short", "HEAD"], root),
  ]);
  const branches = refs.stdout.split("\n").filter(Boolean).map(line => {
    const [mark, name, upstream, tr, when] = line.split("\t");
    return { name, current: mark === "*", upstream, when, ...track(tr ?? "") };
  });
  const worktrees = [];
  for (const block of trees.stdout.split(/\n\n+/)) {
    const w = {};
    for (const line of block.split("\n")) {
      const [k, ...rest] = line.split(" "), v = rest.join(" ");
      if (k === "worktree") w.path = v;
      else if (k === "branch") w.branch = v.replace(/^refs\/heads\//, "");
      else if (k === "HEAD") w.head = v.slice(0, 7);
      else if (k === "detached") w.detached = true;
      else if (k === "bare") w.bare = true;
      else if (k === "locked") w.locked = true;
      else if (k === "prunable") w.prunable = true;
    }
    if (w.path) worktrees.push({ ...w, here: slash(w.path) === slash(root) });
  }
  const entries = status.stdout.split("\0").filter(Boolean);
  const current = branches.find(b => b.current);
  return {
    root,
    branch: current?.name ?? null,
    head: head.stdout.trim(),
    upstream: current?.upstream ?? "",
    ahead: current?.ahead ?? 0,
    behind: current?.behind ?? 0,
    branches,
    remotes: remotes.stdout.split("\n").filter(r => r && !r.endsWith("/HEAD")).length,
    worktrees,
    changed: entries.filter(e => !e.startsWith("??")).length,
    untracked: entries.filter(e => e.startsWith("??")).length,
    stashes: stash.stdout.split("\n").filter(Boolean).length,
  };
}

export default class Git extends View {
  init(_props, cx) {
    this.repo = null; this.error = null; this.loading = false; this.at = 0;
    this.refresh(cx);
    cx.timer.every(1000, cx => {
      if (window()?.active === false || this.loading) return;
      if (key() !== this.key || Date.now() - this.at > 10000) this.refresh(cx);
    });
  }

  refresh(cx) {
    const { cwd, on } = location(), k = key();
    if (k !== this.key) { this.repo = null; this.error = null; }
    this.key = k; this.at = Date.now();
    if (!cwd) { this.error = "沒有資料夾"; cx.notify(); return; }
    this.loading = true;
    cx.spawn(async cx => {
      try {
        const repo = await readRepo(cwd, on);
        if (this.key !== k) return;
        this.repo = repo; this.error = repo ? null : "這裡不是 git repo";
      } catch (e) {
        if (this.key === k) this.error = String(e);
      } finally {
        this.loading = false; this.at = Date.now();
        cx.notify();
      }
    });
    cx.notify();
  }

  render(cx) {
    if (key() !== this.key && !this.loading) this.refresh(cx);
    const t = theme(), r = this.repo;
    const badge = (text, color) => div().px(5).py(1).rounded(4).border_1().border_color(t.border).text_size(10).text_color(color ?? t.muted).child(text);
    const section = (title, n) => h_flex().h(28).px(14).mt(6).gap(6).items_center().text_size(11).text_color(t.dim).child(title).when(n !== undefined, el => el.child(badge(String(n))));
    const sync = (b) => [
      b.ahead ? div().text_size(11).text_color(t.ansi2).child(`↑${b.ahead}`) : null,
      b.behind ? div().text_size(11).text_color(t.ansi1).child(`↓${b.behind}`) : null,
      b.gone ? div().text_size(11).text_color(t.dim).child("遠端已刪") : null,
    ].filter(Boolean);
    const row = (id, here) => h_flex().id(id).min_h(28).flex_none().mx(6).px(8).gap(8).items_center().rounded(7).when(here, e => e.bg(t.selected));

    const body = !r ? div().p(14).text_color(t.dim).child(this.error ?? (this.loading ? "讀取中…" : ""))
      : v_flex().pb(10)
        .child(v_flex().px(14).py(10).gap(4).border_b(1).border_color(t.border)
          .child(h_flex().gap(6).items_center()
            .child(svg("mods/c-git/branch.svg").size(14).text_color(t.muted))
            .child(div().font_semibold().truncate().child(r.branch ?? `(detached ${r.head})`))
            .children(sync(r)))
          .child(div().text_size(11).text_color(t.dim).truncate().child(r.upstream ? `追蹤 ${r.upstream}` : "沒有追蹤遠端分支"))
          .child(h_flex().gap(10).text_size(11).text_color(t.muted)
            .child(div().text_color(r.changed ? t.blocked : t.muted).child(`改了 ${r.changed}`))
            .child(div().text_color(r.untracked ? t.blocked : t.muted).child(`新檔 ${r.untracked}`))
            .child(div().text_color(r.stashes ? t.blocked : t.muted).child(`stash ${r.stashes}`))))
        .child(section("分支", r.branches.length))
        .children(r.branches.map(b => row(`b-${b.name}`, b.current)
          .child(div().flex_1().min_w(0).truncate().text_color(b.current ? t.foreground : t.muted).child(b.name))
          .children(sync(b))
          .child(div().flex_none().text_size(10).text_color(t.dim).child(b.when ?? ""))))
        .child(section("Worktree", r.worktrees.length))
        .children(r.worktrees.map((w, i) => row(`w-${i}`, w.here)
          .child(v_flex().flex_1().min_w(0).py(4)
            .child(div().truncate().text_color(w.here ? t.foreground : t.muted).child(base(w.path)))
            .child(div().truncate().text_size(10).text_color(t.dim).child(w.path)))
          .child(div().flex_none().max_w(140).truncate().text_size(11).text_color(t.dim)
            .child(w.bare ? "bare" : w.detached ? `(detached ${w.head})` : w.branch ?? ""))
          .when(Boolean(w.locked), e => e.child(badge("locked")))
          .when(Boolean(w.prunable), e => e.child(badge("prunable", t.ansi1)))))
        .child(section(`遠端分支 ${r.remotes}`));

    return v_flex().id("c-git").size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(13)
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().font_semibold().child("Git"))
        .when(Boolean(r), e => e.child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(base(r.root))))
        .when(!r, e => e.child(div().flex_1()))
        .child(div().id("c-git-refresh").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer().hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => this.refresh(cx)).child(this.loading ? "讀取中…" : "重新整理")))
      .child(div().flex_1().min_h(0).relative()
        .child(div().id("c-git-list").absolute().inset_0().overflow_y_scroll().child(body))
        .child(Scrollbar.vertical("c-git-list").absolute().inset_0()));
  }
}
