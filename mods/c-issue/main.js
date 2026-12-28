import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, TextView, InputState, Input, Switch } from "gpui-base";
import { exec, theme, window, checking, appHome, readTextFile, writeTextFile, props, openOverlay, closeOverlay, layout, run } from "herdr";

const EVERY_MS = 30 * 1000;
const CONFIG = "mods/c-issue/config.json";
const STEP = 5;
const MIN = 5;
const MAX = 100;
const KEY_REPO = "c-issue.repo";
const KEY_COUNT = "c-issue.count";
const KEY_FOLDED = "c-issue.folded";
const KEY_ORDER = "c-issue.order";
const KEY_MARKS = "c-issue.marks";
const KEY_SAVED = "c-issue.saved";
const INDENT = 14;
// 記號是數字 1～10：左鍵 +1，右鍵歸零。每個數字一個固定的紅色，1 最深，10 最淺。
const SHADES = ["#5C0A12", "#8A121C", "#B81D24", "#DC2626", "#EF4444", "#F87171", "#FCA5A5", "#FECACA", "#FCD0D0", "#F9D9D9"];
const MARK_MAX = SHADES.length;
const DRAG = 4;
const SLOTS = 3;
const REPO = /^[^/\s]+\/[^/\s]+$/;
// 第二塊面板：版面裡 props 是 { slot: 2 } 的 c-issue。它有自己的三個 repo，存在設定的 repos2、off2。
const SECOND = "c-issue-2";

function slotOf(p) {
  return p?.slot === 2 ? 2 : 1;
}

// 在版面樹裡找第一塊或第二塊面板；順便帶回它的上一層和排第幾個。
function findPanel(node, slot, parent = null, at = 0) {
  if (node?.content?.mod === "c-issue" && slotOf(node.content.props) === slot) return { node, parent, at };
  for (const [i, child] of (node?.children ?? []).entries()) {
    const found = findPanel(child, slot, node, i);
    if (found) return found;
  }
  return null;
}

// 打開或收起第二塊。版面裡還沒有的話，加在第一塊的正下方。
function toggleSecond() {
  const root = layout();
  const second = findPanel(root, 2)?.node;
  if (second) return run("layout.toggle", { id: second.id });
  const tree = JSON.parse(JSON.stringify(root));
  const first = findPanel(tree, 1);
  if (!first?.parent) return;
  const { node, parent, at } = first;
  const block = { id: SECOND, type: "block", content: { mod: "c-issue", props: { slot: 2 } }, size: { weight: 1 }, min: 120 };
  if (node.background) block.background = node.background;
  if (parent.type === "column") {
    if (node.size?.weight) block.size = { weight: node.size.weight };
    parent.children.splice(at + 1, 0, block);
  } else {
    const column = { id: "c-issue-column", type: "column", children: [node, block] };
    for (const key of ["size", "min", "max"]) {
      if (node[key] !== undefined) column[key] = node[key];
      delete node[key];
    }
    node.size = { weight: 1 };
    node.min = 120;
    parent.children[at] = column;
  }
  run("layout.set", { layout: tree });
}

function rgb(hex) {
  const h = String(hex ?? "").replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
}

function light(hex) {
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

async function config(slot) {
  const text = await readTextFile(`${appHome()}/${CONFIG}`).catch(() => null);
  if (!text) return { all: [], repos: [], font: null };
  let c;
  try {
    c = JSON.parse(text.replace(/^﻿/, "")) ?? {};
  } catch {
    throw new Error(`${CONFIG} 不是正確的 JSON`);
  }
  const list = Array.isArray(c[slot === 2 ? "repos2" : "repos"]) ? c[slot === 2 ? "repos2" : "repos"] : [];
  const all = list.map((r) => String(r ?? "").trim()).filter((r) => REPO.test(r)).slice(0, SLOTS);
  // off：開關關掉的 repo。還留在設定裡，但面板不追蹤。
  const closed = slot === 2 ? c.off2 : c.off;
  const off = new Set(Array.isArray(closed) ? closed.map((r) => String(r ?? "").trim()) : []);
  return {
    all,
    repos: all.filter((r) => !off.has(r)),
    off,
    font: String(c.font ?? "").trim() || null,
  };
}

function load(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { }
}

const QUERY = `query($owner: String!, $name: String!, $n: Int!) {
  repository(owner: $owner, name: $name) {
    issues(first: $n, states: OPEN, orderBy: { field: CREATED_AT, direction: DESC }) {
      totalCount
      nodes {
        number title url
        blockedBy(first: 10) { nodes { number state repository { nameWithOwner } } }
        subIssuesSummary { total completed }
        parent {
          number title url state
          repository { nameWithOwner }
          subIssuesSummary { total completed }
        }
      }
    }
  }
}`;

// 把子票掛到母票下面。母票不在清單裡（已關、在別的 repo、或超過筆數）時，
// 用子票帶回來的母票資料補一列。
// 一整組排在組裡最新那張票的位置，所以新開的子票會把整組帶到上面。
// 使用者可以把同一層的票拖成自己要的順序；order 是「母票網址（最上層是空字串）→ 那一層的網址順序」。
function tree(issues, order) {
  const nodes = new Map(issues.map((issue) => [issue.url, { issue, kids: [], above: null, outside: false }]));
  for (const issue of issues) {
    const parent = issue.parent;
    if (!parent?.url) continue;
    let above = nodes.get(parent.url);
    if (!above) {
      above = { issue: parent, kids: [], above: null, outside: true };
      nodes.set(parent.url, above);
    }
    const node = nodes.get(issue.url);
    node.above = above;
    above.kids.push(node);
  }
  // 子票照開票順序排：先開的在上面。同一個 repo 裡，編號小的就是先開的。
  for (const node of nodes.values()) {
    node.kids.sort((a, b) => a.issue.number - b.issue.number);
    node.kids = arrange(node.kids, order[node.issue.url]);
  }
  const top = new Set();
  for (const issue of issues) {
    let node = nodes.get(issue.url);
    while (node.above) node = node.above;
    top.add(node);
  }
  const list = arrange([...top], order[""]);
  for (const node of nodes.values()) node.sibs = node.above ? node.above.kids : list;
  return list;
}

// 照拖過的順序排。沒排過的票（新開的）留在最上面，彼此維持原本的順序。
function arrange(list, saved) {
  if (!Array.isArray(saved) || saved.length === 0) return list;
  const rank = new Map(saved.map((url, i) => [url, i]));
  const at = (node) => rank.get(node.issue.url) ?? -1;
  return [...list].sort((a, b) => at(a) - at(b));
}

function groupOf(node) {
  return node.above?.issue.url ?? "";
}

function loadOrders() {
  return loadObject(KEY_ORDER);
}

function loadObject(key) {
  try {
    const all = JSON.parse(load(key) ?? "{}");
    return all && typeof all === "object" && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

// 跳框裡看一張票用的：內文和留言。
const DETAIL = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      title body state createdAt
      author { login }
      labels(first: 10) { nodes { name } }
      assignees(first: 5) { nodes { login } }
      comments(first: 30) { totalCount nodes { body createdAt author { login } } }
    }
  }
}`;

function day(iso) {
  return String(iso ?? "").slice(0, 10);
}

// herdr 0.1.21 的 bug：換行剛好斷在行內程式碼開頭的空格上（`  已補上…`），整個 app 會閃退。
// 行內程式碼頭尾的空格拿掉、中間連續空格縮成一個；``` 區塊不動。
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

// 內文和留言接成一份 Markdown，留言之間用橫線隔開。
function page(issue) {
  const parts = [issue.body?.trim() || "（沒有內文）"];
  const comments = issue.comments?.nodes ?? [];
  for (const c of comments) {
    parts.push(`---\n\n**${c?.author?.login ?? "ghost"}** · ${day(c?.createdAt)}\n\n${c?.body ?? ""}`);
  }
  const more = (issue.comments?.totalCount ?? 0) - comments.length;
  if (more > 0) parts.push(`---\n\n還有 ${more} 則留言，請到瀏覽器看。`);
  return tidy(parts.join("\n\n"));
}

function loadFolded() {
  try {
    const list = JSON.parse(load(KEY_FOLDED) ?? "[]");
    return new Set(Array.isArray(list) ? list : []);
  } catch {
    return new Set();
  }
}

function openUrl(url) {
  const p = window()?.platform;
  const [cmd, args] = p === "windows" ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
    : p === "macos" ? ["open", [url]] : ["xdg-open", [url]];
  exec(cmd, args).catch(() => null);
}

export default class GhIssues extends View {
  init(_props, cx) {
    // 同一個 mod 有兩種樣子：平常是面板；被自己用跳框打開時（props 帶著一張票），只顯示那張票。
    // 第三種：從指令面板用 mod.open 打開（有 overlay、沒有票），是改 repo 的框。
    this.view = props()?.issue ?? null;
    this.slot = slotOf(props());
    this.edit = !this.view && Boolean(props()?.overlay);
    if (this.edit) {
      this.error = null;
      this.font = null;
      this.raw = null;
      this.saving = false;
      this.fields = Array.from({ length: SLOTS }, () => InputState.new({ placeholder: "owner/name" }));
      this.on = Array.from({ length: SLOTS }, () => true);
      for (const f of this.fields) f.on("submit", (_e, cx) => this.store(cx));
      if (!checking()) this.fill(cx);
      return;
    }
    if (this.view) {
      this.detail = null;
      this.error = null;
      this.font = null;
      if (!checking()) this.read(cx);
      return;
    }
    this.repos = [];
    this.repo = load(this.key(KEY_REPO));
    const n = Number(load(this.key(KEY_COUNT)));
    this.count = Number.isInteger(n) && n >= MIN && n <= MAX ? n : 10;
    this.issues = [];
    this.recall();
    this.drag = null;
    this.skipClick = false;
    this.total = 0;
    this.error = null;
    this.loading = false;
    this.again = false;
    this.updated = null;
    if (checking()) return;
    this.away = false;
    this.saved = load(KEY_SAVED);
    cx.timer.every(1000, (cx) => this.tick(cx));
    this.refresh(cx);
  }

  // 每塊面板各記各的：選了哪個 repo、顯示幾筆。
  key(name) {
    return this.slot === 2 ? `${name}2` : name;
  }

  // 收起的母票、順序、記號兩塊面板共用。要改之前先重讀，才不會蓋掉另一塊剛存的。
  recall() {
    this.folded = loadFolded();
    this.orders = loadOrders();
    this.marks = loadObject(KEY_MARKS);
  }

  // 30 秒更新一次；剛改完 repo、或第二塊剛打開時馬上更新。第二塊收著時不去問 GitHub。
  tick(cx) {
    if (window()?.visible === false) return;
    if (this.slot === 2 && findPanel(layout(), 2)?.node.hidden) {
      this.away = true;
      return;
    }
    const saved = load(KEY_SAVED);
    if (!this.away && saved === this.saved && Date.now() - this.asked < EVERY_MS) return;
    this.away = false;
    this.saved = saved;
    this.refresh(cx);
  }

  refresh(cx) {
    if (this.loading) {
      this.again = true;
      return;
    }
    this.loading = true;
    this.again = false;
    this.asked = Date.now();
    this.recall();
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const c = await config(this.slot);
        this.repos = c.repos;
        this.font = c.font;
        if (!this.repos.includes(this.repo)) this.repo = this.repos[0] ?? null;
        if (!this.repo) {
          this.issues = [];
          this.total = 0;
          throw new Error(c.all.length > 0 ? "repo 的開關都關了。按右上角的齒輪打開一個。"
            : "還沒設定 repo。按右上角的齒輪填。");
        }
        const repo = this.repo;
        const [owner, name] = repo.split("/");
        const r = await exec("gh", ["api", "graphql",
          "-f", `query=${QUERY}`,
          "-f", `owner=${owner}`,
          "-f", `name=${name}`,
          "-F", `n=${this.count}`,
        ], { timeout: 60000 });
        if (r.code !== 0) throw new Error(r.stderr.trim() || `gh 結束碼 ${r.code}`);
        const issues = JSON.parse(r.stdout).data?.repository?.issues;
        if (!issues) throw new Error(`找不到 ${repo}`);
        if (repo === this.repo) {
          this.issues = issues.nodes.filter((n) => n?.url);
          this.total = issues.totalCount;
          this.error = null;
          this.updated = new Date();
        }
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.loading = false;
      cx.notify();
      if (this.again) this.refresh(cx);
    });
  }

  show(issue) {
    openOverlay({
      mod: "c-issue",
      kind: "dialog",
      width: 760,
      height: 0.8,
      props: { issue: { url: issue.url, number: issue.number, title: issue.title } },
    });
  }

  read(cx) {
    cx.spawn(async (cx) => {
      try {
        this.font = (await config().catch(() => null))?.font ?? null;
        const m = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/.exec(this.view.url);
        if (!m) throw new Error(`看不懂這個網址：${this.view.url}`);
        const r = await exec("gh", ["api", "graphql",
          "-f", `query=${DETAIL}`,
          "-f", `owner=${m[1]}`,
          "-f", `name=${m[2]}`,
          "-F", `number=${m[3]}`,
        ], { timeout: 60000 });
        if (r.code !== 0) throw new Error(r.stderr.trim() || `gh 結束碼 ${r.code}`);
        const issue = JSON.parse(r.stdout).data?.repository?.issue;
        if (!issue) throw new Error("找不到這張票");
        this.detail = issue;
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      cx.notify();
    });
  }

  fill(cx) {
    cx.spawn(async (cx) => {
      try {
        this.raw = await readTextFile(`${appHome()}/${CONFIG}`).catch(() => null);
        const c = await config(this.slot);
        this.font = c.font;
        c.all.forEach((repo, i) => {
          this.fields[i].set_value(repo);
          this.on[i] = !c.off.has(repo);
        });
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.fields[0].focus();
      cx.notify();
    });
  }

  // 只換這塊面板的 repos 和 off，config.json 裡其他設定（font、另一塊的 repo）照舊。
  store(cx) {
    if (this.saving) return;
    const slots = this.fields.map((f, i) => ({ repo: f.value().trim(), on: this.on[i] })).filter((s) => s.repo);
    const bad = slots.find((s) => !REPO.test(s.repo))?.repo;
    const repos = [...new Set(slots.map((s) => s.repo))];
    // 同一個 repo 填兩格：有一格開著就算開。
    const off = repos.filter((r) => !slots.some((s) => s.repo === r && s.on));
    this.error = bad ? `格式不對：${bad}。要像 owner/name。`
      : repos.length === 0 ? "至少要一個 repo。"
      : off.length === repos.length ? "至少要開一個 repo。" : null;
    if (this.error) return cx.notify();
    this.saving = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        let c = {};
        try { c = JSON.parse((this.raw ?? "{}").replace(/^﻿/, "")); } catch { }
        if (!c || typeof c !== "object" || Array.isArray(c)) c = {};
        const [reposKey, offKey] = this.slot === 2 ? ["repos2", "off2"] : ["repos", "off"];
        const next = { ...c, [reposKey]: repos };
        if (off.length > 0) next[offKey] = off;
        else delete next[offKey];
        await writeTextFile(`${appHome()}/${CONFIG}`, JSON.stringify(next, null, 2), this.raw);
        save(KEY_SAVED, Date.now());
        closeOverlay(props()?.overlay);
      } catch (e) {
        this.error = `存不進去：${String(e?.message ?? e)}`;
        this.saving = false;
        cx.notify();
      }
    });
  }

  pick(repo, cx) {
    if (repo === this.repo) return;
    this.repo = repo;
    this.issues = [];
    this.total = 0;
    save(this.key(KEY_REPO), repo);
    this.refresh(cx);
  }

  resize(delta, cx) {
    const n = Math.min(MAX, Math.max(MIN, this.count + delta));
    if (n === this.count) return;
    this.count = n;
    save(this.key(KEY_COUNT), n);
    this.refresh(cx);
  }

  button(id, label, enabled, onClick, t) {
    return div().id(id).px(8).rounded(4).border(1).border_color(t.border).text_size(12)
      .text_color(enabled ? t.foreground : t.dim)
      .when(enabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => onClick(cx)))
      .child(label);
  }

  // 標題列的小圖示按鈕。圖示檔和 main.js 放在一起。
  icon(name, tip, onClick, t, { spinning = false, on = false } = {}) {
    const mark = svg(`mods/c-issue/${name}.svg`).size(13);
    return div().id(name).p(4).rounded(4).text_color(on ? t.foreground : t.muted).cursor_pointer()
      .when(on, (el) => el.bg(t.selected))
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(tip)
      .on_click((_e, cx) => onClick(cx))
      .child(spinning ? mark.spin(900) : mark);
  }

  tabs(t) {
    return h_flex().px(8).py(6).gap(4).border_b(1).border_color(t.border)
      .children(this.repos.map((repo) => {
        const on = repo === this.repo;
        return div().id(`tab-${repo}`).flex_1().min_w(0).px(6).py(2).rounded(4).text_size(11.5).truncate()
          .text_color(on ? t.foreground : t.muted)
          .when(on, (el) => el.bg(t.hover).font_semibold())
          .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => this.pick(repo, cx))
          .child(repo.split("/")[1]);
      }));
  }

  blockers(issue) {
    return (issue.blockedBy?.nodes ?? [])
      .filter((b) => b?.state === "OPEN")
      .map((b) => b.repository?.nameWithOwner === this.repo ? `#${b.number}` : `${b.repository?.nameWithOwner}#${b.number}`);
  }

  fold(url, cx) {
    this.recall();
    if (!this.folded.delete(url)) this.folded.add(url);
    save(KEY_FOLDED, JSON.stringify([...this.folded]));
    cx.notify();
  }

  // 記號存的是數字；歸零就不存。
  paint(url, delta, cx) {
    this.recall();
    const next = delta === 0 ? 0 : Math.min(MARK_MAX, (Number(this.marks[url]) || 0) + delta);
    if (next <= 0) delete this.marks[url];
    else this.marks[url] = next;
    save(KEY_MARKS, JSON.stringify(this.marks));
    cx.notify();
  }

  badge(n, t) {
    if (!n) return div().w(8).h(8).rounded(4).border(1).border_color(t.dim);
    n = Math.min(n, MARK_MAX);
    const bg = SHADES[n - 1];
    return div().min_w(14).h(14).px(3).rounded(7).flex().items_center().justify_center()
      .bg(bg).text_size(9.5).font_semibold().text_color(light(bg) ? "#000000" : "#ffffff")
      .child(String(n));
  }

  press(node, e) {
    this.skipClick = false;
    this.drag = { url: node.issue.url, group: groupOf(node), y: e.position.y, active: false, slot: null, urls: null };
  }

  // 按住後移動超過一點點才算拖曳，不然只是點一下。
  track(e, cx) {
    const d = this.drag;
    if (!d) return;
    if (e.pressed_button !== "left") {
      this.drag = null;
      cx.notify();
    } else if (!d.active && Math.abs(e.position.y - d.y) >= DRAG) {
      d.active = true;
      this.skipClick = true;
      cx.notify();
    }
  }

  // 滑鼠在某一列上面：算出放開的話會插進同層的第幾格。
  // 只能在同一層裡換位置；滑到別人的子票上，就當成滑到同層的那張祖先票後面。
  over(node, e, cx) {
    const d = this.drag;
    if (!d?.active) return;
    let n = node;
    while (n && groupOf(n) !== d.group) n = n.above;
    let slot = null;
    let urls = null;
    if (n) {
      urls = n.sibs.map((s) => s.issue.url);
      const after = n !== node || e.local_position.y > e.bounds.height / 2;
      slot = n.sibs.indexOf(n) + (after ? 1 : 0);
      const from = urls.indexOf(d.url);
      if (slot === from || slot === from + 1) slot = null;
    }
    d.urls = urls;
    if (slot !== d.slot) {
      d.slot = slot;
      cx.notify();
    }
  }

  drop(cx) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (d.active && d.slot != null && d.urls && this.repo) {
      const from = d.urls.indexOf(d.url);
      const urls = d.urls.filter((url) => url !== d.url);
      urls.splice(d.slot - (from >= 0 && from < d.slot ? 1 : 0), 0, d.url);
      this.recall();
      this.orders[this.repo] = { ...this.orders[this.repo], [d.group]: urls };
      save(KEY_ORDER, JSON.stringify(this.orders));
    }
    cx.notify();
  }

  // 一個節點和它下面沒收起來的子票，攤平成一列一列。
  flat(node, depth) {
    const open = !this.folded.has(node.issue.url);
    return [{ node, depth, open, line: null }, ...(open ? node.kids.flatMap((kid) => this.flat(kid, depth + 1)) : [])];
  }

  // 拖曳中：標出放開後會落在哪兩列之間。落在一層的最後面時，線畫在最後那張票整組的底下。
  mark(rows) {
    const d = this.drag;
    if (!d?.active || d.slot == null) return;
    for (let i = 0; i < rows.length; i++) {
      const { node, depth } = rows[i];
      if (groupOf(node) !== d.group) continue;
      const at = node.sibs.indexOf(node);
      if (at === d.slot) rows[i].line = { side: "top", depth };
      if (at === node.sibs.length - 1 && d.slot === at + 1) {
        let last = i;
        while (rows[last + 1] && rows[last + 1].depth > depth) last++;
        rows[last].line = { side: "bottom", depth };
      }
    }
  }

  row({ node, depth, open, line }, t) {
    const issue = node.issue;
    const blockers = this.blockers(issue);
    const hasKids = node.kids.length > 0;
    const sum = issue.subIssuesSummary;
    const there = issue.repository?.nameWithOwner;
    const number = node.outside && there && there !== this.repo ? `${there}#${issue.number}` : `#${issue.number}`;
    const closed = node.outside && issue.state === "CLOSED";
    const mark = Number(this.marks[issue.url]) || 0;
    const dragging = this.drag?.active && this.drag.url === issue.url;
    return h_flex().id(`row-${issue.url}`).relative().items_start().pl(2 + depth * INDENT)
      .hover((s) => s.bg(t.hover))
      .when(dragging, (el) => el.opacity(0.4))
      .on_mouse_down("left", (e) => this.press(node, e))
      .on_mouse_move((e, cx) => this.over(node, e, cx))
      .when(Boolean(line), (el) => el.child(
        div().absolute().left(2 + line.depth * INDENT).right(0).h(2).bg(t.accent)
          .when(line.side === "top", (l) => l.top(0))
          .when(line.side === "bottom", (l) => l.bottom(0))))
      .child(div().id(`fold-${issue.url}`).flex_none().w(14).py(5).text_size(11).text_color(t.muted)
        .when(hasKids, (el) => el.cursor_pointer().hover((s) => s.text_color(t.foreground))
          .on_click((_e, cx) => { if (!this.skipClick) this.fold(issue.url, cx); }))
        .child(hasKids ? (open ? "▾" : "▸") : ""))
      .child(h_flex().id(`mark-${issue.url}`).flex_none().w(22).h(26).items_center().justify_center().cursor_pointer()
        .on_click((_e, cx) => { if (!this.skipClick) this.paint(issue.url, 1, cx); })
        .on_mouse_down("right", (_e, cx) => this.paint(issue.url, 0, cx))
        .child(this.badge(mark, t)))
      .child(v_flex().id(`issue-${issue.url}`).flex_1().min_w(0).pr(12).py(5).gap(2).cursor_pointer()
        .on_click(() => { if (!this.skipClick) this.show(issue); })
        .child(h_flex().gap(6)
          .child(div().flex_none().text_size(11.5).text_color(t.dim).child(number))
          .child(div().flex_1().min_w(0).text_size(12.5).truncate()
            .text_color(node.outside ? t.muted : t.foreground)
            .child(closed ? `${issue.title}（已關）` : issue.title))
          .when(sum?.total > 0, (el) => el.child(
            div().flex_none().text_size(11).text_color(t.dim).child(`${sum.completed}/${sum.total}`))))
        .when(blockers.length > 0, (el) => el.child(
          div().text_size(11).text_color(t.ansi1).truncate().child(`被 ${blockers.join("、")} 擋住`))));
  }

  card(t) {
    const v = this.view;
    const d = this.detail;
    const close = () => closeOverlay(props()?.overlay);
    const names = (list) => (list?.nodes ?? []).map((n) => n?.name ?? n?.login).filter(Boolean).join("、");
    const meta = d ? [
      d.state === "CLOSED" ? "已關" : "開著",
      `${d.author?.login ?? "ghost"} 開於 ${day(d.createdAt)}`,
      names(d.labels) && `標籤：${names(d.labels)}`,
      names(d.assignees) && `指派：${names(d.assignees)}`,
    ].filter(Boolean).join("　·　") : this.error ? "" : "讀取中…";
    return v_flex().id("card").size_full().min_h(0).p(16).gap(10).bg(t.popover).text_color(t.foreground).text_size(13)
      .when(this.font, (el) => el.font_family(this.font))
      .child(h_flex().items_start().gap(8)
        .child(div().flex_none().text_size(15).text_color(t.dim).child(`#${v.number}`))
        .child(div().flex_1().min_w(0).text_size(15).font_semibold().child(d?.title ?? v.title ?? "")))
      .child(div().text_size(11.5).text_color(t.muted).child(meta))
      .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(this.error)))
      .child(div().id("card-body").flex_1().min_h(0).overflow_y_scrollbar().border_t(1).border_color(t.border).pt(8)
        .when(Boolean(d), (el) => el.child(TextView.markdown("card-text", page(d)).selectable(true))))
      .child(h_flex().justify_end().gap(8)
        .child(this.button("browser", "在瀏覽器開啟", true, () => { openUrl(v.url); close(); }, t))
        .child(this.button("close", "關閉", true, close, t)));
  }

  // 改 repo 框裡每一格前面的開關。
  toggle(i, t) {
    const on = this.on[i];
    return Switch.new(`on-${i}`).checked(on).relative().flex_none().w(30).h(18).rounded(9).cursor_pointer()
      .bg(on ? t.accent : t.border)
      .on_change((checked, cx) => {
        this.on[i] = checked;
        this.error = null;
        cx.notify();
      })
      .child(div().absolute().top(2).when(on, (k) => k.right(2)).when(!on, (k) => k.left(2))
        .w(14).h(14).rounded(7).bg("#ffffff"));
  }

  editor(t) {
    const close = () => closeOverlay(props()?.overlay);
    return v_flex().id("editor").size_full().p(16).gap(8).bg(t.popover).text_color(t.foreground).text_size(13)
      .when(this.font, (el) => el.font_family(this.font))
      .child(div().text_size(15).font_semibold().child(this.slot === 2 ? "要追蹤的 repo（第二塊）" : "要追蹤的 repo"))
      .child(div().text_size(11.5).text_color(t.muted).child(`最多 ${SLOTS} 個，格式 owner/name。開關關掉就先不追蹤，清空一格就是拿掉。`))
      .children(this.fields.map((f, i) => h_flex().items_center().gap(8)
        .child(this.toggle(i, t))
        .child(Input.new(f).flex_1().min_w(0).h(30).px(10).rounded(6).border(1).border_color(t.border)
          .bg(t.background).text_size(12.5).text_color(this.on[i] ? t.foreground : t.dim))))
      .child(div().flex_1().min_h(0).text_size(11.5).text_color(t.ansi1).child(this.error ?? ""))
      .child(h_flex().justify_end().gap(8)
        .child(this.button("cancel", "取消", true, close, t))
        .child(this.button("save", this.saving ? "儲存中…" : "儲存", !this.saving, (cx) => this.store(cx), t)));
  }

  render(cx) {
    const t = theme();
    if (this.edit) return this.editor(t);
    if (this.view) return this.card(t);
    const time = this.updated ? this.updated.toTimeString().slice(0, 5) : "—";
    const empty = !this.loading && !this.error && this.issues.length === 0;
    const rows = tree(this.issues, this.orders[this.repo] ?? {}).flatMap((node) => this.flat(node, 0));
    this.mark(rows);
    const root = layout();
    const second = findPanel(root, 2)?.node;
    const secondOn = Boolean(second && !second.hidden);
    return v_flex().id("root").size_full().bg(t.chrome).text_color(t.foreground)
      .when(this.font, (el) => el.font_family(this.font))
      .on_window_mouse_move((e, cx) => this.track(e, cx))
      .on_window_mouse_up("left", (_e, cx) => this.drop(cx))
      .when(this.slot === 2, (el) => el.border_t(1).border_color(t.border))
      .child(h_flex().px(12).h(32).items_center().gap(8).border_b(1).border_color(t.border)
        .child(div().font_semibold().text_size(12.5).child(this.slot === 2 ? "GitHub Issue 2" : "GitHub Issue"))
        .child(div().flex_1())
        .child(div().text_size(11).text_color(t.dim).child(this.loading ? "更新中…" : `更新於 ${time}`))
        .child(this.icon("refresh", "重新整理", (cx) => this.refresh(cx), t, { spinning: this.loading }))
        .when(this.slot === 1 && Boolean(findPanel(root, 1)), (el) => el.child(
          this.icon("second", secondOn ? "收起第二塊" : "打開第二塊", toggleSecond, t, { on: secondOn })))
        .child(this.icon("settings", "改要追蹤的 repo", () => openOverlay({ mod: "c-issue", kind: "dialog", width: 440, height: 270, props: { slot: this.slot } }), t))
        .when(this.slot === 2, (el) => el.child(this.icon("close", "收起", toggleSecond, t))))
      .when(this.repos.length > 0, (el) => el.child(this.tabs(t)))
      .when(Boolean(this.error), (el) => el.child(
        div().px(12).py(6).text_size(11).text_color(t.ansi1).child(this.error)))
      .child(v_flex().id("list").flex_1().overflow_y_scrollbar().py(4)
        .when(empty, (el) => el.child(div().px(12).py(4).text_size(11.5).text_color(t.dim).child("沒有 open 的 issue")))
        .children(rows.map((row) => this.row(row, t))))
      .child(h_flex().px(12).h(32).items_center().gap(6).border_t(1).border_color(t.border)
        .child(div().text_size(11).text_color(t.muted).child(`顯示 ${this.issues.length}／${this.total} 筆（上限 ${this.count}）`))
        .child(div().flex_1())
        .child(this.button("less", "−", this.count > MIN, (cx) => this.resize(-STEP, cx), t))
        .child(this.button("more", "+", this.count < MAX, (cx) => this.resize(STEP, cx), t)));
  }
}
