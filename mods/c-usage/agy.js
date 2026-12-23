// Antigravity's rows. usagebar reports agy's two weekly buckets only. The 5-hour
// one comes from agy_quota.json, which the person's agy status line script keeps
// up to date (README: c-usage). Without that file there is no 5 h row.
// No herdr or gpui imports: main.js reads the file and passes it in.

export const agyQuotaPath = (homeDir) => `${homeDir}/.gemini/antigravity-cli/agy_quota.json`;

// Same bands as usagebar: 50% left and up is high, 25% and up is mid.
const band = (left) => (left >= 50 ? "high" : left >= 25 ? "mid" : "low");

// Same wording as usagebar's reset column: "3d 13h", "4h 59m", "38m".
function resetIn(ms) {
  const total = Math.floor(ms / 60000);
  const days = Math.floor(total / 1440), hours = Math.floor((total % 1440) / 60), mins = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
}

// Gemini's 5-hour bucket as a report window, or null without a reading.
function fiveHour(entry, scope, nowMs, limitPercent) {
  if (typeof entry?.remaining_fraction !== "number") return null;
  const resetMs = Date.parse(entry.reset_time ?? "");
  // A reading from before its own reset is spent: the window is full again.
  const reset = Number.isFinite(resetMs) && resetMs <= nowMs;
  const left = reset ? 100 : Math.round(Math.max(0, Math.min(1, entry.remaining_fraction)) * 100);
  const shown = limitPercent === "used" ? 100 - left : left;
  return {
    id: "gemini-5h", scope, durationTag: "5h", slot: "primary", tag: "Gemini 5h", windowMinutes: 300,
    usedPercentage: 100 - left, remainingPercent: left, displayPercent: shown, barFill: shown / 100, band: band(left),
    // An untouched window has not started: agy's "5 h from now" is no countdown.
    resetIn: left < 100 && Number.isFinite(resetMs) ? resetIn(resetMs - nowMs) : "",
    runOut: null,
  };
}

// Gemini's 5 h and 7 d rows. The third-party bucket is left out.
export function agyWindows(windows, file, nowMs, limitPercent) {
  const own = (windows ?? []).filter((w) => w.scope?.id !== "3p");
  const weekly = own.find((w) => w.scope?.id === "gemini");
  const five = weekly ? fiveHour(file?.quota?.["gemini-5h"], weekly.scope, nowMs, limitPercent) : null;
  return five ? [five, ...own] : own;
}
