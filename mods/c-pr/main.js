import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import {
  exec, theme, window, checking, appHome, readTextFile,
  props, openOverlay, closeOverlay, shared, setShared,
} from "herdr";

const EVERY_MS = 30 * 1000;
// 有 PR 的 CI 在跑時，改成這麼久更新一次，讓 % 跟得上。
const RUNNING_MS = 10 * 1000;
const CONFIG = "mods/c-pr/config.json";
// 跳框合併成功後寫進 shared，面板看到就把那個 PR 拿掉並重新整理。
const KEY_MERGED = "c-pr.merged";
// GitHub 的搜尋要過一下才會反映剛合併的 PR。
const AFTER_MERGE_MS = 3000;
// 打勾、打叉、鎖頭、轉圈都是 c-pr 自己畫的粗筆刷風格。
const ICONS = "mods/c-pr";

async function config() {
  const text = await readTextFile(`${appHome()}/${CONFIG}`).catch(() => null);
  if (!text) return { scope: "", font: null };
  try {
    const c = JSON.parse(text.replace(/^﻿/, "")) ?? {};
    return { scope: String(c.scope ?? "").trim(), font: String(c.font ?? "").trim() || null };
  } catch {
    throw new Error(`${CONFIG} 不是正確的 JSON`);
  }
}

const FRAGMENT = `fragment P on PullRequest {
  number title url isDraft mergeable mergeStateStatus
  mergeQueueEntry { position state }
  autoMergeRequest { enabledAt }
  repository { name }
  commits(last: 1) { nodes { commit { statusCheckRollup { state
    contexts(first: 1) { checkRunCountsByState { state count } statusContextCountsByState { state count } }
  } } } }
}`;

const QUERY = `query($mine: String!) {
  mine: search(query: $mine, type: ISSUE, first: 50) { nodes { ...P } }
}
${FRAGMENT}`;

// 跳框裡看一個 PR 用的：說明、留言，和合併要用的狀態。
const DETAIL = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    viewerDefaultMergeMethod
    pullRequest(number: $number) {
      ...P
      body state createdAt additions deletions changedFiles headRefName baseRefName
      author { login }
      labels(first: 10) { nodes { name } }
      assignees(first: 5) { nodes { login } }
      comments(first: 30) { totalCount nodes { body createdAt author { login } } }
    }
  }
}
${FRAGMENT}`;

// 狀態是 [文字, 顏色, 圖示]；圖示 ok 打勾、bad 打叉、run 轉圈、lock 鎖頭。
// 還沒跑完的 check 狀態；其他狀態都算跑完了。
const UNFINISHED = new Set(["QUEUED", "IN_PROGRESS", "PENDING", "WAITING", "EXPECTED"]);

// CI 跑到幾 %：跑完的 check 數 / 全部 check 數。拿不到數字就回 null。
function percent(rollup) {
  const c = rollup?.contexts;
  const all = [...(c?.checkRunCountsByState ?? []), ...(c?.statusContextCountsByState ?? [])];
  const total = all.reduce((n, x) => n + x.count, 0);
  if (!total) return null;
  const done = all.reduce((n, x) => n + (UNFINISHED.has(x.state) ? 0 : x.count), 0);
  return Math.floor((done / total) * 100);
}

function rollupOf(pr) {
  return pr.commits?.nodes?.[0]?.commit?.statusCheckRollup;
}

function running(pr) {
  const s = rollupOf(pr)?.state;
  return s === "PENDING" || s === "EXPECTED";
}

function ci(pr, t) {
  const rollup = rollupOf(pr);
  const s = rollup?.state;
  if (s === "SUCCESS") return ["CI", t.ansi2, "ok"];
  if (s === "FAILURE" || s === "ERROR") return ["CI", t.ansi1, "bad"];
  if (s === "PENDING" || s === "EXPECTED") {
    const p = percent(rollup);
    return [p === null ? "CI" : `CI ${p}%`, t.ansi3, "run"];
  }
  return ["無 CI", t.dim];
}

function queue(entry, t) {
  // GitHub 給的位置本來就從 1 開始。
  const n = `佇列#${entry.position}`;
  switch (entry.state) {
    case "AWAITING_CHECKS": return [n, t.ansi3, "run"];
    case "MERGEABLE": return [n, t.ansi2, "ok"];
    case "UNMERGEABLE": return [n, t.ansi1, "bad"];
    case "LOCKED": return [n, t.ansi1, "lock"];
    default: return [n, t.ansi4];
  }
}

function merge(pr, t) {
  if (pr.mergeQueueEntry) return queue(pr.mergeQueueEntry, t);
  if (pr.isDraft) return ["草稿", t.dim];
  if (pr.autoMergeRequest && pr.mergeable !== "CONFLICTING") return ["等佇列", t.ansi4];
  if (pr.mergeable === "CONFLICTING") return ["有衝突", t.ansi1, "bad"];
  if (pr.mergeable === "UNKNOWN") return ["計算中", t.dim];
  switch (pr.mergeStateStatus) {
    case "CLEAN":
    case "HAS_HOOKS": return ["可合併", t.ansi2, "ok"];
    case "UNSTABLE": return ["可合併（檢查未過）", t.ansi3];
    case "BEHIND": return ["落後 base", t.ansi3];
    case "BLOCKED": return ["不能合併", t.ansi1, "bad"];
    case "DIRTY": return ["有衝突", t.ansi1, "bad"];
    default: return ["計算中", t.dim];
  }
}

// 合併鈕只在 GitHub 說乾淨可合併時才能按：草稿、有衝突、檢查沒過、已經在佇列裡的都不行。
function ready(pr) {
  return pr.state === "OPEN" && !pr.isDraft && !pr.mergeQueueEntry && pr.mergeable === "MERGEABLE"
    && (pr.mergeStateStatus === "CLEAN" || pr.mergeStateStatus === "HAS_HOOKS");
}

// gh 在沒有終端機時一定要指定合併方式，所以用這個 repo 自己的預設。
function method(name) {
  return name === "MERGE" ? "--merge" : name === "REBASE" ? "--rebase" : "--squash";
}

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

// 說明和留言接成一份 Markdown，留言之間用橫線隔開。
function page(pr) {
  const parts = [pr.body?.trim() || "（沒有說明）"];
  const comments = pr.comments?.nodes ?? [];
  for (const c of comments) {
    parts.push(`---\n\n**${c?.author?.login ?? "ghost"}** · ${day(c?.createdAt)}\n\n${c?.body ?? ""}`);
  }
  const more = (pr.comments?.totalCount ?? 0) - comments.length;
  if (more > 0) parts.push(`---\n\n還有 ${more} 則留言，請到瀏覽器看。`);
  return tidy(parts.join("\n\n"));
}

function openUrl(url) {
  const p = window()?.platform;
  const [cmd, args] = p === "windows" ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
    : p === "macos" ? ["open", [url]] : ["xdg-open", [url]];
  exec(cmd, args).catch(() => null);
}

export default class GhPrs extends View {
  init(_props, cx) {
    // 同一個 mod 有兩種樣子：平常是面板；被自己用跳框打開時（props 帶著一個 PR），只顯示那個 PR。
    this.view = props()?.pr ?? null;
    this.error = null;
    this.font = null;
    if (this.view) {
      this.detail = null;
      this.how = null;
      this.asking = false;
      this.merging = false;
      if (!checking()) this.read(cx);
      return;
    }
    this.mine = [];
    this.gone = new Set();
    this.merged = shared(KEY_MERGED)?.at ?? null;
    this.loading = false;
    this.updated = null;
    if (checking()) return;
    this.tried = 0;
    // 每 10 秒看一次：有 CI 在跑就問 GitHub，沒有就等滿 30 秒才問。
    cx.timer.every(RUNNING_MS, (cx) => {
      if (window()?.visible === false) return;
      const wait = this.mine.some(running) ? RUNNING_MS : EVERY_MS;
      if (Date.now() - this.tried < wait - 1000) return;
      this.refresh(cx);
    });
    this.refresh(cx);
  }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    this.tried = Date.now();
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const c = await config();
        this.font = c.font;
        const base = `is:pr is:open archived:false ${c.scope}`.trim();
        const r = await exec("gh", ["api", "graphql",
          "-f", `query=${QUERY}`,
          "-f", `mine=${base} author:@me`,
        ], { timeout: 60000 });
        if (r.code !== 0) throw new Error(r.stderr.trim() || `gh 結束碼 ${r.code}`);
        const data = JSON.parse(r.stdout).data;
        this.mine = data.mine.nodes.filter((n) => n?.url);
        // 有 merge queue 的 repo 按合併只是排進佇列，PR 還開著；這種就不要再藏。
        for (const pr of this.mine) {
          if (pr.mergeQueueEntry || pr.autoMergeRequest) this.gone.delete(pr.url);
        }
        this.error = null;
        this.updated = new Date();
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  show(pr) {
    openOverlay({
      mod: "c-pr",
      kind: "dialog",
      width: 760,
      height: 0.8,
      props: { pr: { url: pr.url, number: pr.number, title: pr.title, repo: pr.repository?.name } },
    });
  }

  read(cx) {
    cx.spawn(async (cx) => {
      try {
        this.font = (await config().catch(() => null))?.font ?? null;
        const m = /github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/.exec(this.view.url);
        if (!m) throw new Error(`看不懂這個網址：${this.view.url}`);
        const r = await exec("gh", ["api", "graphql",
          "-f", `query=${DETAIL}`,
          "-f", `owner=${m[1]}`,
          "-f", `name=${m[2]}`,
          "-F", `number=${m[3]}`,
        ], { timeout: 60000 });
        if (r.code !== 0) throw new Error(r.stderr.trim() || `gh 結束碼 ${r.code}`);
        const repo = JSON.parse(r.stdout).data?.repository;
        if (!repo?.pullRequest) throw new Error("找不到這個 PR");
        this.detail = repo.pullRequest;
        this.how = repo.viewerDefaultMergeMethod;
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      cx.notify();
    });
  }

  // 第一次按只是問；第二次按才真的合併。不刪分支：repo 有設自動刪的話 GitHub 自己會刪。
  mergeNow(cx) {
    if (this.merging || !this.detail || !ready(this.detail)) return;
    if (!this.asking) {
      this.asking = true;
      cx.notify();
      return;
    }
    this.asking = false;
    this.merging = true;
    this.error = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await exec("gh", ["pr", "merge", this.view.url, method(this.how)], { timeout: 120000 });
        if (r.code !== 0) throw new Error(r.stderr.trim() || `gh 結束碼 ${r.code}`);
        setShared(KEY_MERGED, { url: this.view.url, at: Date.now() });
        closeOverlay(props()?.overlay);
        return;
      } catch (e) {
        this.error = `合併失敗：${String(e?.message ?? e)}`;
      }
      this.merging = false;
      cx.notify();
    });
  }

  // 面板：別的視圖（跳框）剛合併了一個 PR，先把它從清單拿掉，等一下再跟 GitHub 對一次。
  noticeMerge(cx) {
    const m = shared(KEY_MERGED);
    if (!m?.at || m.at === this.merged) return;
    this.merged = m.at;
    this.gone.add(m.url);
    cx.timer.after(AFTER_MERGE_MS, (cx) => this.refresh(cx));
  }

  tag([text, color, icon], t) {
    const mark = icon === "ok" ? svg(`${ICONS}/check.svg`).size(12)
      : icon === "bad" ? svg(`${ICONS}/x.svg`).size(11)
      : icon === "run" ? svg(`${ICONS}/spinner.svg`).size(11).spin(900)
      : icon === "lock" ? svg(`${ICONS}/lock.svg`).size(11)
      : null;
    return h_flex().gap(3).items_center().text_color(color).text_size(11)
      .when(Boolean(mark), (el) => el.child(mark.flex_none().text_color(color)))
      .child(text);
  }

  button(id, label, enabled, onClick, t, color) {
    return div().id(id).px(8).py(2).rounded(4).border(1).border_color(color ?? t.border).text_size(12)
      .text_color(enabled ? (color ?? t.foreground) : t.dim)
      .when(enabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => onClick(cx)))
      .child(label);
  }

  row(pr, key, t) {
    return v_flex().id(`${key}-${pr.url}`).px(12).py(6).gap(3).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => this.show(pr))
      .child(div().text_color(t.foreground).text_size(12.5).truncate().child(pr.title))
      .child(h_flex().gap(8).items_center().overflow_hidden()
        .child(div().min_w(0).truncate().text_color(t.muted).text_size(11).child(`${pr.repository.name}#${pr.number}`))
        .child(div().flex_none().child(this.tag(ci(pr, t), t)))
        .child(div().flex_none().child(this.tag(merge(pr, t), t))));
  }

  section(title, all, key, t) {
    const list = all.filter((pr) => !this.gone.has(pr.url));
    return v_flex()
      .child(h_flex().px(12).pt(10).pb(4).gap(6).text_size(11).font_semibold().text_color(t.muted)
        .child(title).child(div().text_color(t.dim).child(String(list.length))))
      .when(list.length === 0, (el) => el.child(div().px(12).py(4).text_size(11.5).text_color(t.dim).child("沒有")))
      .children(list.map((pr) => this.row(pr, key, t)));
  }

  card(t) {
    const v = this.view;
    const d = this.detail;
    const close = () => closeOverlay(props()?.overlay);
    const names = (list) => (list?.nodes ?? []).map((n) => n?.name ?? n?.login).filter(Boolean).join("、");
    const meta = d ? [
      d.state === "MERGED" ? "已合併" : d.state === "CLOSED" ? "已關" : "開著",
      `${d.author?.login ?? "ghost"} 開於 ${day(d.createdAt)}`,
      `${d.headRefName} → ${d.baseRefName}`,
      `${d.changedFiles} 個檔案 +${d.additions} −${d.deletions}`,
      names(d.labels) && `標籤：${names(d.labels)}`,
      names(d.assignees) && `指派：${names(d.assignees)}`,
    ].filter(Boolean).join("　·　") : this.error ? "" : "讀取中…";
    const can = Boolean(d) && ready(d) && !this.merging;
    const label = this.merging ? "合併中…" : this.asking ? `確定合併 #${v.number}？再按一次` : "合併";
    return v_flex().id("card").size_full().min_h(0).p(16).gap(10).bg(t.popover).text_color(t.foreground).text_size(13)
      .when(this.font, (el) => el.font_family(this.font))
      .child(h_flex().items_start().gap(8)
        .child(div().flex_none().text_size(15).text_color(t.dim).child(`${v.repo ?? ""}#${v.number}`))
        .child(div().flex_1().min_w(0).text_size(15).font_semibold().child(d?.title ?? v.title ?? "")))
      .child(div().text_size(11.5).text_color(t.muted).child(meta))
      .when(Boolean(d), (el) => el.child(h_flex().gap(5).items_center().flex_wrap()
        .child(this.tag(ci(d, t), t))
        .child(this.tag(merge(d, t), t))))
      .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(this.error)))
      .child(div().id("card-body").flex_1().min_h(0).overflow_y_scrollbar().border_t(1).border_color(t.border).pt(8)
        .when(Boolean(d), (el) => el.child(TextView.markdown("card-text", page(d)).selectable(true))))
      .child(h_flex().items_center().gap(8)
        .child(this.button("merge", label, can, (cx) => this.mergeNow(cx), t, this.asking ? t.ansi1 : can ? t.ansi2 : null))
        .child(div().flex_1())
        .child(this.button("browser", "在瀏覽器開啟", true, () => { openUrl(v.url); close(); }, t))
        .child(this.button("close", "關閉", true, close, t)));
  }

  render(cx) {
    const t = theme();
    if (this.view) return this.card(t);
    this.noticeMerge(cx);
    const time = this.updated ? this.updated.toTimeString().slice(0, 5) : "—";
    return v_flex().id("root").size_full().bg(t.chrome).text_color(t.foreground)
      .when(this.font, (el) => el.font_family(this.font))
      .child(h_flex().px(12).h(32).items_center().gap(8).border_b(1).border_color(t.border)
        .child(div().font_semibold().text_size(12.5).child("GitHub PR"))
        .child(div().flex_1())
        .child(div().text_size(11).text_color(t.dim).child(this.loading ? "更新中…" : `更新於 ${time}`))
        .child(div().id("refresh").p(4).rounded(4).text_color(t.muted).cursor_pointer()
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .tooltip("重新整理")
          .on_click((_e, cx) => this.refresh(cx))
          .child(this.loading ? svg(`${ICONS}/refresh.svg`).size(13).spin(900) : svg(`${ICONS}/refresh.svg`).size(13))))
      .when(Boolean(this.error), (el) => el.child(
        div().px(12).py(6).text_size(11).text_color(t.ansi1).child(this.error)))
      .child(v_flex().id("list").flex_1().overflow_y_scrollbar().pb(8)
        .child(this.section("我開的", this.mine, "mine", t)));
  }
}
