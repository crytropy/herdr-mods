// Limit toasts for the Agent Usage panel (github.com/senna-lang/herdr-agent-usage, MIT).
// The panel is not always shown, so this bar asks the panel's usagebar program which toasts are due.
import { exec, home, appHome, readTextFile, agents, panes, notify } from "herdr";

// Herdr's program keys that usagebar calls something else.
const AGENT_IDS = { antigravity: "agy", "cursor-agent": "cursor" };

// Where the panel keeps its program and config: its own local.json, else usagebar's defaults.
async function paths() {
  let local = {};
  try { local = JSON.parse((await readTextFile(`${appHome()}/mods/agent-usage/local.json`)) ?? "{}"); } catch { /* defaults */ }
  return { binary: `${home()}/.local/bin/usagebar`, configDir: `${home()}/.config/agent-usage`, ...local };
}

// exec() takes no environment: a Windows .exe gets the config folder as a flag, the rest through env.
function command({ binary, configDir }, args) {
  if (/\.exe$/i.test(binary)) return [binary, ["--config-dir", configDir, ...args]];
  return ["/usr/bin/env", [`HERDR_PLUGIN_CONFIG_DIR=${configDir}`, binary, ...args]];
}

// The open agents, in the shape usagebar's --panes takes.
function openPanes() {
  const byPane = new Map(panes().map(p => [p.pane, p]));
  return agents().map(a => {
    const key = a.program?.key ?? a.app ?? "";
    const label = /^\d+$/.test(a.tab_name ?? "") ? `${a.space_name} ${a.tab_name}` : a.tab_name || a.space_name;
    return { paneId: a.address, agent: Object.hasOwn(AGENT_IDS, key) ? AGENT_IDS[key] : key, label, cwd: byPane.get(a.pane)?.cwd ?? null };
  }).filter(p => p.agent);
}

// Posts the toasts due now; clicking one runs `action`. usagebar records what it
// hands out, so each toast comes once.
export async function postUsageToasts(action) {
  const [program, args] = command(await paths(), ["notify", "--json", "--panes", JSON.stringify(openPanes())]);
  const r = await exec(program, args, { timeout: 15000 });
  if (r.code !== 0) return;
  for (const toast of JSON.parse(r.stdout).toasts ?? []) notify({ title: toast.title, body: toast.body, level: toast.level, action: { name: action } });
}
