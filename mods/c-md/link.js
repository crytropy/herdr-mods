// 在終端機裡 Ctrl+點一個 .md 路徑：在右邊開 c-md 窗格。同一個分頁已經開著這個檔，就跳過去。
// 哪些路徑會送到這裡，由 mod.json 的 link_handlers 決定。
import { run, panes, shared, setShared } from "herdr";

const KEY = "c-md.panes";   // { 窗格 id: 檔案路徑 }，用來找已經開著的窗格
const norm = (p) => p.replace(/\\/g, "/").toLowerCase();

export function handleLink(click) {
  const path = click.link.kind === "file" ? click.link.path : null;
  if (!path) return "pass";

  const all = panes();
  const known = { ...(shared(KEY) ?? {}) };
  // 窗格關掉了就從清單拿掉。
  for (const id of Object.keys(known)) if (!all.some((p) => p.pane === id && p.mod === "c-md")) delete known[id];

  const open = all.find((p) => p.mod === "c-md" && p.tab === click.source.tab && known[p.pane] && norm(known[p.pane]) === norm(path));
  if (open) {
    run("pane.focus", { pane: open.pane });
    setShared(KEY, known);
    return "handled";
  }

  const before = new Set(all.map((p) => p.pane));
  const args = { direction: "right", mod: "c-md", props: { file: path } };
  if (click.source.pane) args.pane = click.source.pane;
  run("pane.split", args);
  const added = panes().find((p) => !before.has(p.pane) && p.mod === "c-md");
  if (added) {
    run("pane.rename", { pane: added.pane, name: path.split(/[\\/]/).pop() });
    known[added.pane] = path;
  }
  setShared(KEY, known);
  return "handled";
}
