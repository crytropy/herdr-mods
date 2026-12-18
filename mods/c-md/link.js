// 在終端機裡 Ctrl+點一個 .md 路徑：在右邊開 c-md 窗格。同一個分頁已經開著這個檔，就跳過去。
// 哪些路徑會送到這裡，由 mod.json 的 link_handlers 決定。
import { run, panes, spaces, shared, setShared } from "herdr";

const KEY = "c-md.panes";   // { 窗格 id: { file, on } }，用來找已經開著的窗格
const norm = (p) => p.replace(/\\/g, "/").toLowerCase();

// 路徑是那個終端機看到的，終端機可能在別台機器或 docker 裡（herdr 叫它 machine）。
function machineOf(click) {
  if (click.source.machine !== undefined) return click.source.machine;
  const terminal = click.source.terminal ?? "";
  if (terminal.includes("/")) return terminal.split("/")[0];
  return spaces().find((s) => s.active)?.machine ?? null;
}

// herdr 只幫這台上找得到的檔案填 link.path；別台的檔案 path 是 null，要從原文 raw 自己拆。
function pathOf(link, cwd) {
  if (link.path) return link.path;
  let p = (link.raw ?? "").trim();
  if (/^file:/i.test(p)) {
    p = p.replace(/^file:\/\/[^/]*/i, "");   // file:///x 和 file://主機/x 都變成 /x
    try { p = decodeURIComponent(p); } catch {}
    if (/^\/[A-Za-z]:\//.test(p)) p = p.slice(1);   // /C:/x → C:/x
  } else {
    p = p.replace(/(#L\d+(-L?\d+)?|:\d+(-\d+)?(:\d+)?)$/, "");   // 去掉 :12、:12:3、#L5 這種行號
  }
  if (!p) return null;
  if (!/^(\/|~|[A-Za-z]:[\\/])/.test(p) && cwd) p = `${cwd.replace(/[\\/]$/, "")}/${p}`;
  return p;
}

export function handleLink(click) {
  const path = click.link.kind === "file" ? pathOf(click.link, click.source.cwd) : null;
  if (!path) return "pass";

  const all = panes();
  const on = machineOf(click);
  const known = {};
  // 窗格關掉了就從清單拿掉。舊版存的是字串，當成本機的。
  for (const [id, v] of Object.entries(shared(KEY) ?? {})) {
    if (all.some((p) => p.pane === id && p.mod === "c-md")) known[id] = typeof v === "string" ? { file: v, on: null } : v;
  }

  const same = (v) => v && norm(v.file) === norm(path) && (v.on ?? null) === on;
  const open = all.find((p) => p.mod === "c-md" && p.tab === click.source.tab && same(known[p.pane]));
  if (open) {
    run("pane.focus", { pane: open.pane });
    setShared(KEY, known);
    return "handled";
  }

  const before = new Set(all.map((p) => p.pane));
  const args = { direction: "right", mod: "c-md", props: { file: path, on } };
  if (click.source.pane) args.pane = click.source.pane;
  run("pane.split", args);
  const added = panes().find((p) => !before.has(p.pane) && p.mod === "c-md");
  if (added) {
    run("pane.rename", { pane: added.pane, name: path.split(/[\\/]/).pop() });
    known[added.pane] = { file: path, on };
  }
  setShared(KEY, known);
  return "handled";
}
