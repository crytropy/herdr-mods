// c-mods helper for macOS and Linux; mods.ps1 is the same thing for Windows. Keep the two alike.
// node mods.mjs <action> <appHome> [name] [repo]   Prints JSON for the mod manager window.
//   list   : the mods you added (not Herdr's), running or stopped, with version and update time
//   stop   : move <appHome>/mods/<name> to <appHome>/mods-disabled/<name>
//   start  : move it back
//   delete : remove it, from either place
//   check  : fetch <repo>, list your mods whose files differ from the repo's default branch,
//            each with your version (from) and the repo's (to)
//   update : copy that branch's mods/<name> over yours; install.ps1 stays out, config.json stays;
//            .c-mods.json in the mod's folder records when
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ME = "c-mods";
const INSTALLER = "install.ps1";
const [action = "list", appHome, name, repo] = process.argv.slice(2);
const on = path.join(appHome, "mods");
const off = path.join(appHome, "mods-disabled");

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
  } catch {
    return null;
  }
}

// Herdr's own mods are in installed.json; Herdr puts them back on every start anyway.
const shipped = readJson(path.join(appHome, "installed.json")) ?? {};
const isShipped = (n) => Object.hasOwn(shipped, n);

// Where your copy of a mod is, running or stopped.
const modDir = (n) => [path.join(on, n), path.join(off, n)].find((dir) => existsSync(dir)) ?? null;

const version = (meta) => (meta?.version ? String(meta.version) : null);

function filesIn(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

function localMinute(date) {
  const two = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

// When a mod was last updated: update writes .c-mods.json; a copy made otherwise goes by its newest file.
function updatedAt(dir) {
  const stamp = new Date(readJson(path.join(dir, ".c-mods.json"))?.updated ?? NaN);
  if (!Number.isNaN(stamp.getTime())) return localMinute(stamp);
  const times = filesIn(dir).map((file) => statSync(file).mtimeMs);
  return times.length ? localMinute(new Date(Math.max(...times))) : null;
}

function git(...args) {
  const r = spawnSync("git", ["-C", repo, ...args], { maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  return { ok: r.status === 0, bytes: r.stdout, text: r.stdout.toString("utf8"), said: r.stderr.toString("utf8").trim() };
}

// origin's default branch, e.g. origin/main.
function upstream() {
  const ref = git("symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD");
  return (ref.ok && ref.text.trim()) || "origin/main";
}

// The git blob id of a file, after the CRLF to LF git does on add, so a copy from Windows matches.
function blobId(file) {
  let bytes = readFileSync(file);
  if (!bytes.includes(0)) bytes = Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1");
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

function needRepo() {
  if (!repo || !existsSync(repo)) throw new Error(`no repo: ${repo ?? ""}`);
}

// The branch's files by mod: { "c-pr": [{ file: "main.js", id: "<blob id>" }] }.
function repoMods(ref) {
  const mods = {};
  for (const line of git("ls-tree", "-r", "-z", ref, "--", "mods").text.split("\0")) {
    const found = /^\S+ blob (\w+)\tmods\/([^/]+)\/(.+)$/s.exec(line);
    if (found && found[3] !== INSTALLER) (mods[found[2]] ??= []).push({ file: found[3], id: found[1] });
  }
  return mods;
}

function check() {
  needRepo();
  // Offline: compare against what was fetched last time.
  git("fetch", "-q", "origin");
  const ref = upstream();
  const out = [];
  for (const [n, files] of Object.entries(repoMods(ref))) {
    const dir = isShipped(n) ? null : modDir(n);
    if (!dir) continue;
    const same = files.every(({ file, id }) => existsSync(path.join(dir, file)) && blobId(path.join(dir, file)) === id);
    if (same) continue;
    let theirs = null;
    try {
      theirs = JSON.parse(git("show", `${ref}:mods/${n}/mod.json`).text);
    } catch {}
    out.push({ name: n, from: version(readJson(path.join(dir, "mod.json"))), to: version(theirs) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function update() {
  if (!name || /[\\/:]|^\./.test(name) || isShipped(name)) throw new Error(`can't update this mod: ${name ?? ""}`);
  needRepo();
  const dir = modDir(name);
  if (!dir) throw new Error(`${name} is not installed`);
  const ref = upstream();
  const tmp = mkdtempSync(path.join(tmpdir(), "c-mods-"));
  try {
    // archive leaves the repo's working tree alone.
    const tar = git("archive", "--format=tar", ref, "--", `mods/${name}`);
    if (!tar.ok) throw new Error(`${name} is not in ${ref}`);
    const r = spawnSync("tar", ["-xf", "-", "-C", tmp], { input: tar.bytes });
    if (r.status !== 0) throw new Error(`tar: ${r.error?.message ?? r.stderr.toString("utf8").trim()}`);
    const from = path.join(tmp, "mods", name);
    cpSync(from, dir, { recursive: true, filter: (source) => source !== path.join(from, INSTALLER) });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  writeFileSync(path.join(dir, ".c-mods.json"), JSON.stringify({ updated: new Date().toISOString() }));
  return { ok: true };
}

function change() {
  if (!name || /[\\/:]|^\./.test(name) || name === ME || isShipped(name)) throw new Error(`can't change this mod: ${name ?? ""}`);
  const running = path.join(on, name);
  const stopped = path.join(off, name);
  if (action === "stop") {
    if (existsSync(stopped)) throw new Error(`${name} is already in mods-disabled`);
    mkdirSync(off, { recursive: true });
    renameSync(running, stopped);
  } else if (action === "start") {
    if (existsSync(running)) throw new Error(`${name} is already in mods`);
    renameSync(stopped, running);
  } else if (action === "delete") {
    for (const dir of [running, stopped]) rmSync(dir, { recursive: true, force: true });
  } else throw new Error(`unknown action: ${action}`);
  return { ok: true };
}

function list() {
  const out = [];
  for (const [folder, running] of [[on, true], [off, false]]) {
    if (!existsSync(folder)) continue;
    for (const n of readdirSync(folder)) {
      const dir = path.join(folder, n);
      if (isShipped(n) || !statSync(dir).isDirectory()) continue;
      const meta = readJson(path.join(dir, "mod.json"));
      out.push({ name: n, title: meta?.title ? String(meta.title) : null, version: version(meta), updated: updatedAt(dir), running, path: dir });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

try {
  const actions = { list, check, update };
  console.log(JSON.stringify((actions[action] ?? change)()));
} catch (e) {
  // The window shows the last line.
  console.error(e.message);
  process.exit(1);
}
