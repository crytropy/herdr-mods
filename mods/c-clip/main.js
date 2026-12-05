import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, props, closeOverlay, window, focused, notify, run } from "herdr";

const NO_IMAGE = 3;

// Clipboard access needs a single-threaded apartment, hence -STA.
const HAS_IMAGE = `
Add-Type -AssemblyName System.Windows.Forms
if (-not [Windows.Forms.Clipboard]::ContainsImage()) { exit ${NO_IMAGE} }
`;

// Bound to Ctrl+V: an image goes to Claude Code's own image paste (Alt+V on
// Windows), which reads the clipboard without changing it; anything else pastes as usual.
export default class Clip extends View {
  init(_props, cx) {
    const terminal = focused()?.terminal ?? null;
    const close = () => closeOverlay(props().overlay);
    if (!terminal || window()?.platform !== "windows") {
      close();
      return;
    }
    // Remote ids carry a machine/ prefix; herdr's own image paste copies the file over there.
    if (terminal.includes("/")) {
      close();
      run("terminal.paste_image");
      return;
    }
    if (cx.read_from_clipboard() !== undefined) {
      close();
      run("terminal.paste");
      return;
    }
    cx.spawn(async (cx) => {
      try {
        const r = await exec("powershell", ["-NoProfile", "-STA", "-Command", HAS_IMAGE], { timeout: 20000 });
        close();
        run("pane.focus", { terminal });
        if (r.code === NO_IMAGE) return run("terminal.paste");
        if (r.code !== 0) throw new Error(r.stderr.trim() || `powershell 結束碼 ${r.code}`);
        run("terminal.send_key", { keys: "alt-v", terminal });
      } catch (e) {
        close();
        notify({ title: "c-clip 沒有貼上", body: String(e?.message ?? e), level: "error" });
      }
    });
  }

  render() {
    const t = theme();
    return h_flex().id("c-clip").size_full().px(16).items_center().bg(t.popover)
      .text_size(13).text_color(t.foreground)
      .child(div().child("正在讀剪貼簿…"));
  }
}
