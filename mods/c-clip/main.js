import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, props, closeOverlay, appHome, window, focused, notify, run } from "herdr";
import { mkdir } from "fs/promises";

const NO_IMAGE = 3;

// Clipboard access needs a single-threaded apartment, hence -STA.
const SAVE = `
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$img = [Windows.Forms.Clipboard]::GetImage()
if (-not $img) { exit ${NO_IMAGE} }
$img.Save($env:C_CLIP_OUT, [Drawing.Imaging.ImageFormat]::Png)
`;

function stamp(d) {
  const p = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// Bound to Ctrl+V: an image becomes a saved file's path; anything else pastes as usual.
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
        const dir = `${appHome()}/c-shot`.replace(/\//g, "\\");
        const file = `${dir}\\clip-${stamp(new Date())}.png`;
        await mkdir(dir, { recursive: true });
        const r = await exec("powershell", ["-NoProfile", "-STA", "-Command", `$env:C_CLIP_OUT = '${file.replace(/'/g, "''")}'; ${SAVE}`], { timeout: 20000 });
        close();
        run("pane.focus", { terminal });
        if (r.code === NO_IMAGE) return run("terminal.paste");
        if (r.code !== 0) throw new Error(r.stderr.trim() || `powershell 結束碼 ${r.code}`);
        cx.write_to_clipboard(`看截圖 ${file}：`);
        run("terminal.paste");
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
      .child(div().child("正在存剪貼簿裡的圖…"));
  }
}
