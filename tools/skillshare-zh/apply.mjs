// 把 herdr 的 skillshare 面板翻成中文。
//   node apply.mjs                翻成中文（原檔收在面板資料夾的 .zh-original/）
//   node apply.mjs --undo         換回英文原檔；更新面板之前先跑這個
//   --force                       有對不到的句子也照翻，那幾句留英文
//   --mod <資料夾>                 面板不在預設位置時用
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const at = args.indexOf("--mod");
const home = process.env.HERDR_APP_HOME || path.join(os.homedir(), ".config", "herdr-app");
const mod = at >= 0 ? args[at + 1] : path.join(home, "mods", "skillshare");
const backup = path.join(mod, ".zh-original"); // 隱藏資料夾，skillshare 檢查有沒有改過時不看它
// main.js 放最後：herdr 一看到它變就重新載入，它要用的檔案得先換好。
const FILES = ["model.js", "jobs.js", "loader.js", "operations.js", "main.js"];

const stop = (text) => { console.error(text); process.exit(1); };
const read = (dir, f) => fs.readFileSync(path.join(dir, f), "utf8");
const write = (dir, texts) => { for (const f of FILES) fs.writeFileSync(path.join(dir, f), texts[f]); };

if (!mod || !fs.existsSync(path.join(mod, "main.js"))) stop(`找不到 skillshare 面板：${mod}`);
const texts = Object.fromEntries(FILES.map((f) => [f, read(mod, f)]));
const translated = texts["model.js"].includes("zhScope");

if (args.includes("--undo")) {
  if (!translated) stop("面板本來就是英文，不用換回。");
  if (!fs.existsSync(backup)) stop(`沒有英文原檔：${backup}`);
  write(mod, Object.fromEntries(FILES.map((f) => [f, read(backup, f)])));
  fs.rmSync(backup, { recursive: true });
  console.log("已換回英文。");
  process.exit(0);
}

if (translated) stop("面板已經是中文了。");
const original = { ...texts };

// zh.txt：「@@ 檔名」開始一段，之後每行「原文 ⇒ 譯文」，由上往下換。
const missed = [];
let file = null;
for (const line of fs.readFileSync(fileURLToPath(new URL("./zh.txt", import.meta.url)), "utf8").split(/\r?\n/)) {
  if (!line.trim()) continue;
  if (line.startsWith("@@ ")) { file = line.slice(3).trim(); continue; }
  const [from, to] = line.split(" ⇒ ");
  if (to === undefined || !texts[file]?.includes(from)) { missed.push(`${file}: ${from}`); continue; }
  texts[file] = texts[file].split(from).join(to);
}

if (missed.length) {
  console.error(`${missed.length} 句對不到，可能是新版改了字：\n${missed.join("\n")}`);
  if (!args.includes("--force")) stop("什麼都沒改。請更新 zh.txt，或加 --force 讓這幾句留英文。");
}
// 譯文用到的函式一定要接得上，不然面板會打不開。
for (const name of ["zhScope", "zhPlural"]) {
  if (!texts["model.js"].includes(`export const ${name} =`)) stop(`model.js 裡接不上 ${name}，什麼都沒改。`);
  for (const f of ["main.js", "operations.js"]) {
    const imported = [...texts[f].matchAll(/import \{([^}]*)\} from "\.\/model\.js"/g)].some((m) => m[1].includes(name));
    if (texts[f].includes(name) && !imported) stop(`${f} 裡接不上 ${name}，什麼都沒改。`);
  }
}

fs.mkdirSync(backup, { recursive: true });
write(backup, original);
write(mod, texts);
console.log("已翻成中文。");
