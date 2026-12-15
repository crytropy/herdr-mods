import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, appHome, window, checking, readTextFile } from "herdr";
import { mkdir, readFile, writeFile } from "fs/promises";

const ME = "c-sys";
const DEFAULT_INTERVAL_MS = 1000;
const MIN_INTERVAL_MS = 250;
const MAX_INTERVAL_MS = 60000;
// The sampler ends itself 30 s after the last heartbeat (sampler.ps1).
const HEARTBEAT_MS = 10000;
// How long to wait for a started sampler's first reading before starting another; on macOS, after a failed reading.
const RESTART_MS = 15000;
const WARN_PERCENT = 70;
const HIGH_PERCENT = 90;
const GIB = 1024 ** 3;
// Room for "100%", so the RAM text beside it stays put as the CPU number changes.
const CPU_WIDTH = 36;

const win = (path) => path.replace(/\//g, "\\");

// macOS: how often to look whether the last reading is done and the next can start.
const MAC_TICK_MS = 250;
// The second line of iostat covers the seconds just measured; the first one is since boot.
const macReading = (seconds) => `/usr/sbin/iostat -n 0 -c 2 -w ${seconds}; /usr/bin/vm_stat; /usr/sbin/sysctl -n hw.memsize`;

// { cpu, used, total } as in stats.json, or null. Used memory is what Activity Monitor adds up:
// app memory (anonymous, not purgeable), wired and compressed.
function parseMac(text) {
  const lines = text.trim().split("\n");
  const header = lines.findIndex((line) => /^\s*us\s+sy\s+id\b/.test(line));
  const idle = Number(lines[header + 2]?.trim().split(/\s+/)[2]);
  const pageSize = Number(/page size of (\d+) bytes/.exec(text)?.[1]);
  const pages = (name) => Number(new RegExp(`^${name}:\\s+(\\d+)`, "m").exec(text)?.[1]);
  const used = (pages("Anonymous pages") - pages("Pages purgeable") + pages("Pages wired down") + pages("Pages occupied by compressor")) * pageSize;
  const total = Number(lines.at(-1));
  return header >= 0 && [idle, used, total].every(Number.isFinite) ? { cpu: 100 - idle, used, total } : null;
}

// This computer's CPU and memory use, for a status bar row. Windows and macOS.
// Windows: readings come from one hidden PowerShell (sampler.ps1) through a small file;
// a process per reading takes over a second to start. macOS: the system's own small tools, one run per reading.
export default class Sys extends View {
  init(_props, cx) {
    this.cpu = null;
    this.ram = null;
    this.ramPercent = 0;
    this.beat = 0;
    this.started = 0;
    this.busy = false;
    this.dir = win(`${appHome()}/${ME}`);
    if (checking()) return;
    cx.spawn(async (cx) => {
      this.interval = await this.readInterval();
      if (appHome().startsWith("/")) {
        cx.timer.every(MAC_TICK_MS, (cx) => this.tickMac(cx));
        return;
      }
      await mkdir(this.dir, { recursive: true });
      cx.timer.every(this.interval, (cx) => this.tick(cx));
      this.tick(cx);
    });
  }

  // config.json: { "interval_ms": 1000 }. Optional; saving it reloads the mod.
  async readInterval() {
    try {
      const ms = Number(JSON.parse(await readFile(`${appHome()}/mods/${ME}/config.json`, "utf8")).interval_ms);
      if (Number.isFinite(ms)) return Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, Math.round(ms)));
    } catch {}
    return DEFAULT_INTERVAL_MS;
  }

  tick(cx) {
    // Asked on every tick: right after the app starts, window() can still be null.
    if (this.busy || window()?.platform !== "windows") return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        const now = Date.now();
        if (now - this.beat >= HEARTBEAT_MS) {
          this.beat = now;
          await writeFile(`${this.dir}\\heartbeat`, String(this.interval));
        }
        let stats = null;
        try { stats = JSON.parse(await readTextFile(`${this.dir}\\stats.json`)); } catch {}
        const fresh = stats && now - stats.t < Math.max(5000, this.interval * 3);
        if (!fresh && now - this.started >= RESTART_MS) {
          this.started = now;
          this.startSampler();
        }
        this.show(fresh ? stats : null, cx);
      } finally {
        this.busy = false;
      }
    });
  }

  // iostat itself waits out the interval, in whole seconds, so readings follow one another.
  tickMac(cx) {
    const view = window();
    if (this.busy || view?.platform !== "macos" || !view.visible || Date.now() - this.started < RESTART_MS) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      let stats = null;
      try {
        const seconds = Math.max(1, Math.round(this.interval / 1000));
        const r = await exec("/bin/sh", ["-c", macReading(seconds)], { timeout: seconds * 1000 + 10000 });
        stats = parseMac(r.stdout);
        if (!stats) console.log(`${ME}: can't read iostat, vm_stat: ${(r.stderr || r.stdout).trim()}`);
      } catch (e) {
        console.log(`${ME}: can't read iostat, vm_stat: ${e?.message ?? e}`);
      }
      if (!stats) this.started = Date.now();
      this.show(stats, cx);
      this.busy = false;
    });
  }

  show(stats, cx) {
    const cpu = stats ? Math.round(stats.cpu) : null;
    const ram = stats ? `${(stats.used / GIB).toFixed(1)} / ${(stats.total / GIB).toFixed(1)} GB` : null;
    // A redraw repaints the whole window: only when the shown text changes.
    if (cpu === this.cpu && ram === this.ram) return;
    this.cpu = cpu;
    this.ram = ram;
    this.ramPercent = stats ? (stats.used / stats.total) * 100 : 0;
    cx.notify();
  }

  startSampler() {
    const script = win(`${appHome()}/mods/${ME}/sampler.ps1`);
    exec("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Dir", this.dir, "-Detach"], { timeout: 20000 })
      .then((r) => { if (r.code !== 0) console.log(`${ME}: sampler did not start: ${(r.stderr || r.stdout).trim()}`); })
      .catch((e) => console.log(`${ME}: sampler did not start: ${e?.message ?? e}`));
  }

  render() {
    const t = theme();
    const level = (percent) => (percent >= HIGH_PERCENT ? t.ansi1 : percent >= WARN_PERCENT ? t.ansi3 : t.muted);
    // A value narrower than its text wraps one character per line: never wrap, never shrink.
    const item = (name, value, color, width) => h_flex().flex_none().gap(6).items_center()
      .child(div().text_color(t.dim).child(name))
      .child(div().flex_none().whitespace_nowrap().text_color(color).when(Boolean(width), (el) => el.w(width)).child(value));
    return h_flex().id(ME).size_full().px(14).gap(14).items_center().justify_end().whitespace_nowrap()
      .bg(t.chrome).border_t(1).border_color(t.border).text_size(11.8).text_color(t.muted)
      .when(this.cpu !== null, (el) => el
        .child(item("CPU", `${this.cpu}%`, level(this.cpu), CPU_WIDTH))
        .child(item("RAM", this.ram, level(this.ramPercent))));
  }
}
