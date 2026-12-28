# herdr-mods

[herdr](https://herdr.dev) 的 mod。每個 mod 放在 `mods/<名稱>/`。

> **安裝注意事項：先複製一份自己的版面再裝。**
>
> herdr 每次開啟都會把內建版面（`main`、`terminals`、`win98`）還原成原廠的樣子。面板放在內建版面裡的話，重開機或重開 herdr 後面板就不見了，mod 看起來像失效。mod 的檔案其實還在，只是沒放在畫面上。
>
> 所以裝 mod、或自己改版面之前，先複製一份版面，之後只改複製的那份：
>
> ```sh
> herdr-app do layout.clone --name main --as c-main
> ```
>
> 用 `install.ps1` 安裝的話，它會自動幫你做這件事。手動安裝就要自己先跑上面這行。
>
> 如果面板已經不見了，跑這行切回自己的版面：
>
> ```sh
> herdr-app do layout.switch --name c-main
> ```

| 名稱 | 功能 |
|---|---|
| [c-pr](#c-prgithub-pr-面板) | 右側面板，列出我開的 PR，顯示 CI、review、能不能合併。可以點開看說明，直接合併。 |
| [c-issue](#c-issuegithub-issue-面板) | 右側面板，列出指定 repo 的 open issue，子票排在母票下面，標出被擋住的 issue。可以拖曳排序、做數字記號、點開看內文。 |
| [c-shot](#c-shot標記位置) | 在 herdr 畫面上指出位置或框選範圍，複製區塊資訊或截圖，貼給 Claude。 |
| [c-clip](#c-clip貼上外部截圖) | 讓 `Ctrl+V` 也能把剪貼簿裡的截圖（Snipaste、`Win+Shift+S`）貼給 Claude Code。只能在 Windows 用。 |
| [c-tabs、c-spaces](#c-tabsc-spaces分頁的-x-改成收起) | 分頁的 X 改成收起分頁，session 繼續跑。左邊的 space 用藍點標出有收起的分頁，點一下叫回來。兩個一起裝。分頁列還多一個 Git 按鈕（c-git），顯示分支、worktree 數量和還沒 commit 的檔案。版面裡有 c-usage 面板時，再多一顆「用量」按鈕。 |
| [c-agents、c-pane](#c-agentsc-pane標出在哪台機器) | 左邊的 agent 清單加上機器的牌子（這台是 `This`，別台是它的名字），名稱底下顯示標題。窗格標題加上編號，別台機器有自己的顏色。agent 名稱照程式上色，例如 Claude 是橘色。 |
| [c-mods](#c-modsmod-管理) | 左下角 Settings 上面多一排 Mods，打開列出你自己裝的 mod，可以切換使用中／停止、刪除、開啟路徑。repo 有新版時亮點提示，按一下更新。 |
| [c-md](#c-mdmarkdown-檢視編輯) | 在終端機裡 `Ctrl+點` 一個 `.md` 路徑，右邊開一個窗格顯示排好版的內容，檔案一改就跟著更新。可以切到編輯模式直接改。 |
| [c-note](#c-note筆記本) | 右側筆記本面板。新增、打字自動存檔、刪除會先放進垃圾桶。每則筆記是一個 `.md` 檔。 |
| [c-sys](#c-syscpu記憶體用量) | 最下面狀態列的右邊，顯示這台電腦的 CPU 和記憶體用量，每秒更新。Windows、macOS 可用。 |
| [c-usage](#c-usageagent-用量面板fork) | 右側面板，列出 Claude、Antigravity 等訂閱額度用了多少、多久後重置，快用完時跳通知。fork 自 [senna-lang/herdr-agent-usage](https://github.com/senna-lang/herdr-agent-usage)。 |
| [k-chat](#k-chat多-agent-討論fork) | 找幾個 space 的 agent 一起討論，由一個主席 agent 決定誰發言；也可以只跟一個 agent 一對一聊。fork 自 [kirinchen/herdr-essentials](https://github.com/kirinchen/herdr-essentials/tree/main/k-chat)。 |

安裝方式在最下面的[安裝](#安裝)。

`tools/` 放的不是 mod，是搭配 herdr 用的小工具：

| 名稱 | 功能 |
|---|---|
| [herdr-open.vbs](#檔案總管右鍵開啟windows) | 檔案總管右鍵選單「在 herdr 開啟」的範例腳本，用那個資料夾開一個新 space。 |
| [skillshare-zh](#skillshare-面板中文化) | 把 skillshare 的 herdr 面板翻成中文，更新面板後可以再翻一次。 |

## c-pr：GitHub PR 面板

右側面板，列出自己開、還沒關的 PR，每 30 秒更新；有 PR 的 CI 在跑時改成每 10 秒：

- 每個 PR 顯示 CI、review、能不能合併。CI 在跑時顯示跑完幾 %，例如 `CI 60%`，是跑完的檢查數占全部檢查數的比例，不是時間。
- 點一下跳出一個框，顯示說明、留言（最多 30 則）、狀態、改了幾個檔案；框裡有「在瀏覽器開啟」，按 Esc 關掉。看不到 diff 和每一項 CI，那些要到瀏覽器看。
- 框的左下角有「合併」鈕：
  - GitHub 說可以合併時才能按。草稿、有衝突、檢查沒過、已經在合併佇列裡的都是灰的。
  - 按第一次只會問「確定合併？」，再按一次才真的合併。
  - 合併方式用那個 repo 自己的預設。不會刪分支；repo 有設自動刪的話，GitHub 自己會刪。
  - 合併成功後框自己關掉，那個 PR 從面板消失。失敗會在框裡用紅字顯示原因。
- 在終端機裡 Ctrl+點一個 GitHub PR 網址（`…/pull/12`），也會跳出同一個框，不開瀏覽器。這不受 `scope` 限制，任何 repo 的 PR 都點得開。`…/pull/12/files` 這種子頁照舊開瀏覽器。

也可以從指令面板（command palette）找「GitHub PR 面板」打開。

需要 [GitHub CLI](https://cli.github.com/)（`gh`），並且已經 `gh auth login`。

## c-issue：GitHub Issue 面板

右側面板，顯示指定 repo 的 open issue，每 30 秒更新：

- 最多三個 repo，用面板頂部的分頁切換。要換 repo，按標題列右邊的齒輪。
- 想多看幾個 repo：按齒輪左邊的「上下兩格」圖示，下面會多一塊「GitHub Issue 2」。它有自己的三個 repo（按它的齒輪填），兩塊加起來最多六個。再按一次，或按第二塊右上角的 X，就收起來；收著時不會去問 GitHub。要用自己的版面（不是 herdr 內建的），第一次按才加得進去。
- 每個 repo 前面有一個開關。關掉的 repo 還留在設定裡，但面板不追蹤、不顯示分頁。至少要開一個，所以可以追蹤 1～3 個。
- 最新建立的 issue 排在最上面。
- 每列只顯示編號和標題。點一下跳出一個框，顯示內文和留言（最多 30 則）；框裡有「在瀏覽器開啟」，按 Esc 關掉。
- 在終端機裡 Ctrl+點一個 GitHub issue 網址（`…/issues/3`），也會跳出同一個框，不開瀏覽器。不在面板清單裡的 repo 也點得開。
- 按住一列上下拖，可以換順序。子票只能在自己的母票底下換。還沒排過的票（新開的）留在最上面。
- 每列前面有一個數字記號。左鍵點一下 +1（最大 10），右鍵點一下歸零。數字用紅色漸層，10 個數字各一種濃淡：1 最深（`#5C0A12`），10 最淺（`#F9D9D9`）。
- 順序和記號只記在這台電腦，不會改到 GitHub。
- 子票（sub-issue）縮排在母票下面，先開的在上面。整組排在組裡最新那張票的位置。
- 母票右邊顯示子票進度，例如 `2/5` 是 5 張做完 2 張。已關的子票不列出來，只算進數字。
- 點母票左邊的 `▾` 收起子票，再點一次打開。
- 母票不在清單裡時（已關、在別的 repo、或超過顯示筆數），會補一列灰色的母票。已關的會標「（已關）」。
- issue 在 GitHub 上設了「Blocked by」，而且擋住它的 issue 還沒關，標題下面會用紅字顯示「被 #38、#41 擋住」。
- 預設顯示 10 筆。按底部的 `−`／`+` 一次加減 5 筆，範圍 5～100。

herdr 重開後，面板會記得上次選的 repo、筆數、哪些母票收起來了，還有拖過的順序和記號。

需要 [GitHub CLI](https://cli.github.com/)（`gh`），並且已經 `gh auth login`。

## c-shot：標記位置

終端機沒辦法貼圖。c-shot 讓你在 herdr 畫面上指出位置，再把位置交給 Claude。

按 `Ctrl+Alt+P`，或從指令面板找「標記位置（c-shot）」，畫面上會蓋一層透明圖層：

- **滑鼠指向**：游標旁顯示座標，以及那裡是哪個區塊或 mod。那個區塊會用虛線框起來。
- **點一下**：標一個點，同時自動用虛線框住它所在的整個區塊。
- **拖曳**：框一個範圍。可以標好幾個，每個有編號（`#1`、`#2`…）。
- `Backspace`：復原上一個。`Esc`：取消。

按 `Ctrl+C` 複製，然後標記畫面會關掉。複製什麼要看你有沒有標記：

- **沒有標記**：只複製滑鼠指向的區塊名稱和位置，不截圖。例如 `c-shot 區塊：agents mod（agents）｜root › sidebar › sidebar-lists › agents｜位置 0,511，259×461（layout main-pr）`。
- **有標記**：只複製你標的點和框，不管滑鼠當下指向哪裡。c-shot 會：
  1. 截下整個 herdr 視窗，上面畫著你的標記。
  2. 在 `~/.config/herdr-app/c-shot/` 存一張 `shot-<時間>.png` 和一份同名的 `.json`。`.json` 有每個標記的座標、落在哪個 mod、layout 區塊和 pane 清單。
  3. 把一行文字放進剪貼簿，例如 `看 c-shot 標記 C:\...\shot-20261127-153012.json（#1 c-pr mod（gh-prs））：`。

把複製的內容貼給 Claude，後面接你要改什麼。有截圖時，Claude 會讀 `.json` 和截圖。

截圖不會自動刪除。不要的話，直接刪掉 `c-shot` 資料夾裡的檔案。

**截不到對話框。** 對話框是跳在畫面正中間、後面畫面變暗的框，例如 Mods 視窗、c-pr 和 c-issue 點開的說明框、c-issue 設定 repo 的框、herdr 的「新增 worktree」和「Add machine」。herdr 一定把對話框放在 c-shot 上面，所以對話框開著的時候：

- c-shot 的標記畫面被蓋在下面，標不到對話框。
- 按鍵都被對話框拿走，`Esc` 關不掉 c-shot。先關掉對話框，再在畫面上點一下、按 `Esc`。

要截對話框，改用 `Win+Shift+S` 截圖，再用 [c-clip](#c-clip貼上外部截圖) 按 `Ctrl+V` 貼給 Claude。可以拖曳的視窗（例如 k-chat）和右鍵選單不受影響，c-shot 截得到。

## c-clip：貼上外部截圖

c-shot 只能截 herdr 自己的畫面。c-clip 讓你把 herdr 以外的截圖交給 Claude Code。只能在 Windows 用。

在 Windows 上，Claude Code 要按 `Alt+V` 才會從剪貼簿貼圖，`Ctrl+V` 只貼文字。c-clip 讓 `Ctrl+V` 兩種都能貼：剪貼簿裡是圖，就替你按 `Alt+V`。

1. 用任何工具截圖，把圖複製到剪貼簿。
   - Snipaste：框選完按 `Ctrl+C`。按 `Ctrl+S` 存檔或按 `F3` 釘圖的話，圖不會進剪貼簿。
   - Windows 內建：`Win+Shift+S`，截完圖就在剪貼簿裡。
2. 點一下 Claude Code 的終端機，按 `Ctrl+V`，或從指令面板找「貼上外部截圖（c-clip）」。
3. Claude Code 自己從剪貼簿讀圖，輸入框出現 `[Image #1]`。

剪貼簿裡的圖不會被換掉，同一張圖可以貼很多次。

剪貼簿裡沒有圖的話，`Ctrl+V` 照常貼上：

- 剪貼簿是文字：貼上文字。
- 剪貼簿是檔案總管複製的檔案：跟原本一樣，當作拖曳檔案進來。
- 終端機在另一台機器上：交給 herdr 原本的 `terminal.paste_image`，c-clip 不處理。

`Alt+V` 是 Claude Code 的快捷鍵。終端機裡跑的不是 Claude Code 的話，貼圖不會有反應。

## c-tabs、c-spaces：分頁的 X 改成收起

herdr 分頁上的 X 會關掉分頁，裡面的終端機和 Claude session 一起結束。這兩個 mod 把 X 改成「收起」：

- 按分頁的 X：分頁從上面的分頁列消失，終端機繼續跑。
- 左邊側邊欄那個 space 的最右邊（分支名稱後面）出現一個藍點，跟 agent 做完事等你看的點同一個顏色。
- 點那個 space：切到那個 space，收起的分頁全部回到分頁列，顯示最後收起的那一個。藍點消失。
- 收起的分頁裡有 agent 需要你回應時，herdr 會自己把分頁叫回來。

真的要關掉分頁：在分頁上按右鍵選「Close」，或按 `Ctrl+Shift+W`。

兩個 mod 是從 herdr 0.1.18 內建的 `tabs`、`spaces` clone 來改的，其他功能都一樣。herdr 之後更新這兩個內建 mod 時，c-tabs、c-spaces 不會跟著更新。

在左邊的 space 上按右鍵，跳出的選單是 `c-menu`，從 herdr 0.1.18 內建的 `menu` clone 來的。它多了一項「討論（k-chat）」：打開 k-chat 視窗，以那個 space 當主 space。沒裝 k-chat 的話，點了沒有反應。還有一項「恢復對話」：在那個 space 開一個新分頁，在它的資料夾跑 `claude --continue`，接回那裡最後一次的 Claude 對話。不小心按兩次 `Ctrl+C` 關掉 Claude 時，用它最快。

選單裡的「開啟 GitHub」用瀏覽器打開那個 space 的 repo 在 GitHub 的頁面（看 `origin`）。不是 git 資料夾，或 `origin` 不在 GitHub，就沒有這一項。別台機器的 space 也能用，頁面開在這台電腦。

選單裡的「換圖示」可以換 space 前面那個方塊：打 1～2 個字或一個 emoji，也能選顏色，space 的名字不變。清空文字就用回名字的第一個字。別台機器的 space 也能換。圖示只記在這台電腦（`shared.json` 的 `space.marks`），機器斷線再連回來還在。側邊欄縮成窄條時只顯示編號，不顯示圖示。

c-menu 跟著 c-tabs 的安裝程式一起裝。

左邊側邊欄縮成窄條時，不顯示藍點。收起的狀態只記在這台電腦。

### Git 按鈕（c-git）

分頁列右邊、Files 旁邊多一個 Git 按鈕，顯示目前資料夾的 git 狀態，例如 `main 5 br · 2 wt ●3`：

- `main`：目前的分支。
- `5 br`：本機有幾個分支（branch）。
- `2 wt`：有幾個 worktree（含主資料夾）。
- `●3`：有 3 個檔案還沒 commit（含新檔）。沒有就不顯示。

「目前資料夾」是焦點所在的終端機的資料夾，切到別的終端機或 `cd` 到別的 repo，按鈕會跟著換。每 10 秒更新一次。

點按鈕會在右邊打開 Git 面板（跟 Files 同一個位置），再點一次關掉。面板顯示：

- 目前分支、追蹤哪個遠端分支、領先 `↑` 落後 `↓` 幾個 commit、改了幾個檔、新檔幾個、stash 幾個。這三個數字不是 0 就用紅色。
- 所有本機分支，最近有 commit 的在上面。目前的分支有底色。遠端分支被刪掉的標「遠端已刪」。
- 所有 worktree：資料夾名稱、路徑、在哪個分支。目前所在的有底色。
- 遠端分支有幾個。

面板只看不改，不會切分支、不會刪東西。跟 c-tabs 一起裝；版面裡沒有 `c-git` 區塊時，不顯示 Git 按鈕。

版面裡有 [c-note](#c-note筆記本) 面板時，Git 按鈕左邊還會多一顆「筆記」按鈕，用來收起、打開筆記面板。

版面裡有 c-pr 或 c-issue 面板時，最右邊會多一顆「GitHub」按鈕，點一下把兩個面板一起收起來，再點一下打開。面板打開時按鈕是亮的，重開 herdr 也會記得。

### 用量按鈕（c-usage）

版面的 `panel-body` 裡有 [c-usage](#c-usageagent-用量面板fork) 面板時，GitHub 按鈕左邊多一顆「用量」按鈕。點一下在右邊打開面板（跟 Files 同一個位置），再點一次關掉。

c-usage 要另外裝。c-tabs 替它做兩件事：

- 顯示按鈕。
- 每 15 秒問一次面板的 `usagebar` 程式有沒有額度警告，有就跳通知。視窗在背景時改成每 60 秒問一次。預設在額度剩 50%、20%、10%、5% 時各跳一次，點通知會打開面板。

版面裡沒有 c-usage 區塊時，不顯示按鈕，也不會執行 `usagebar`。

## c-agents、c-pane：標出在哪台機器

herdr 連了好幾台機器時，一眼看出每個 agent 和窗格在哪一台：

- **agent 清單**：每個 agent 前面的程式圖示換成機器的牌子。別台機器用它在 herdr 裡的名字，有自己的顏色，第一台是紫色。這台電腦是黃色，寫 `This`。
- **agent 名稱的顏色**：Claude 橘色、Codex 綠色、Antigravity（agy）藍色，其他的用一般文字顏色。閒置時顏色變淡。
- **agent 標題**：名稱底下的灰色小字，太長會切掉。照 space 分組時，名稱本身就是標題，不會多一行。
- **窗格標題**：最左邊是這個窗格的編號，例如 `t7`，顏色跟它那台機器的牌子一樣，這台電腦是黃色。用 `hc send` 傳話時就是寫這個編號，別台機器的前面要加機器名稱，例如 `macmini/t7`。
- 有裝 c-spaces 的話，左邊 space 清單裡的機器名稱也用同一個顏色。
- agent 底下有小幫手（sub-agent）時，點牌子可以收合。
- 只有一台電腦時，agent 清單不顯示牌子，照舊顯示程式圖示。窗格標題的編號照樣顯示。
- 側邊欄縮成窄條時沒有牌子，別台機器的 agent 編號用那台機器的顏色。

別台機器的顏色照名稱順序排，總共四種。加了名稱排在前面的機器，後面的顏色會跟著換。

兩個 mod 是從 herdr 0.1.21 內建的 `agents`、`pane` clone 來改的。herdr 之後更新這兩個內建 mod 時，c-agents、c-pane 不會跟著更新。

## k-chat：多 agent 討論（fork）

**來源**：fork 自 Kirin 的 [kirinchen/herdr-essentials](https://github.com/kirinchen/herdr-essentials) 的 [`k-chat/`](https://github.com/kirinchen/herdr-essentials/tree/main/k-chat)，commit [`8981d8a`](https://github.com/kirinchen/herdr-essentials/tree/8981d8ade0f7facec72e1af6a63816710f87c83c/k-chat)。授權是 Apache License 2.0，全文在 [`mods/k-chat/LICENSE`](mods/k-chat/LICENSE)。

跟原作不同的地方：

- `mod.json` 加了指令面板的項目「討論／聊天（k-chat）」。
- 「允許主席開 YOLO」預設改成關。要開的話，在新增討論的表單打開，或用 `runner.mjs new --yolo`。原作預設是開，而且是 `--no-yolo` 才關。
- 唯讀的成員拿掉 `WebFetch`，只留讀檔、搜尋和 `WebSearch`。這樣被檔案裡藏的指令操控時，成員沒辦法把內容送到外部網址。
- 啟動 agent 前，再檢查一次狀態檔裡的 `model`、`session`、`fork`。不是英數和少數符號的話，就拒絕執行。Windows 上 agent 透過 `cmd.exe` 啟動，這樣可以防止被改過的狀態檔夾帶指令。
- plugin 指令檔的 `argument-hint` 加上引號。原作沒加引號，YAML 讀不懂，指令的說明和權限設定會被整段忽略。
- repo 根目錄加了 `.claude-plugin/marketplace.json`，讓 Claude Code 能從這個 repo 安裝 plugin。
- space 的 repo 改用終端機現在所在的資料夾，不用 herdr 記的 space 資料夾。herdr 記的是開 space 那一刻的資料夾，之後在終端機 `cd` 到別的 repo，它也不會變。原作用它決定主 repo 和成員資料夾，`cd` 過的 space 會選錯 repo。現在的規則：
  - 視窗：用 space 第一個分頁裡第一個終端機的所在資料夾。space 裡沒有終端機時，才用 herdr 記的資料夾。
  - 主持程式把「💬 主題」分頁放進 space 時：先找 herdr 記的資料夾相同的 space，找不到再找第一個終端機在那裡的 space（用 `hc ls --json` 查）。都找不到才新開一個 space。
- 主持程式寫狀態檔失敗時會重試。在 Windows 上，視窗每秒讀一次狀態檔；讀的那一刻，主持程式不能用改名的方式蓋掉它，會回 `EPERM`。原作遇到這個錯誤，主持程式就直接結束，討論停住。現在遇到 `EPERM`、`EBUSY`、`EACCES` 時，每 50 毫秒重試一次，最多重試 1 秒。
- 討論清單每一列加了「刪除」，主持程式也多了 `runner.mjs delete <state.json>`。詳見下面「不留紀錄」。
- 新增討論的表單，模型改成從選項挑，不用自己打字。預設：主席用 Claude Fable 5.2，成員用 Claude Opus 5.5；成員換成 Gemini（`agy`）時預設 Neon。選項寫在 `mods/k-chat/main.js` 的 `MODELS`：
  - Claude：Fable 5.2、Opus 5.5、Sonnet 5.5、Haiku 5.5。
  - Gemini：Neon、Carbon、Hydrogen，都用 High 強度（`gemini-4-<名稱>-high`）。
  - Codex、Hermes 沒有選項，用各自 CLI 的預設。
- 同一個 space 可以邀好幾位成員。勾選 space 後，按它右邊的「+」多加一位，預設是 Gemini Neon；按「−」拿掉。同一個 space 有兩位以上成員時，名字會加上來源，例如 `herdr-mods-claude`、`herdr-mods-gemini`。原作一個 space 只能邀一位。

其他檔案和原作相同。原作的完整說明在 [`mods/k-chat/RECIPE.md`](mods/k-chat/RECIPE.md)。

![k-chat](mods/k-chat/preview.png)

- 開一場討論：寫主題和開場白，選要邀哪些 space 的 agent。每個成員在自己的 repo 裡回答。
- 主席 agent 每一輪決定誰發言、問什麼。最後寫結論：已決定、還沒談定、待辦。
- 也可以只找一個 agent 一對一聊，不經主席。
- 成員預設只能讀檔和搜尋。開討論時打開「允許主席開 YOLO」的話，主席判斷該動手時可以讓一個成員開 YOLO 一輪（不問權限，可以改檔、跑指令）。這個選項預設關。
- 紀錄存在主 space 的 repo：`doc/chat/<主題>.md`。

**不留紀錄**：

- 討論清單每一列右邊有「刪除」。按一下會變成「確定刪除?」，再按一次才刪。刪除會先請主持程式停下（10 秒內沒停就不刪，回報錯誤），再刪掉紀錄、狀態檔和收件匣，並關掉那場討論的「💬」分頁。刪了就不能接著討論。
- 不想讓紀錄被 commit 進 repo：在全域 git 忽略檔（`git config --global core.excludesFile` 指的檔）加一行 `**/doc/chat/`，所有 repo 都會忽略。要把某場討論留進 repo 時，用 `git add -f`。

開啟方法：

- 在左邊的 space 上按右鍵，選「討論（k-chat）」。那個 space 就是主 space。要先裝 c-tabs、c-spaces（右鍵選單是它們帶的 `c-menu`）。
- 從指令面板找「討論／聊天（k-chat）」，或跑 `herdr-app do mod.open --name k-chat`。目前顯示的 space 就是主 space。

需要 Node 18 以上、`hc`（herdr-core），以及成員用的 CLI（`claude`、`codex` 或 `agy`）。每次發言都會呼叫一次 agent，會用到額度。

## c-mods：Mod 管理

左下角 Settings 上面多一排 **Mods**。點下去（或命令面板打「Mod 管理」）開出 Mod 管理視窗：

- 最上面是這個 repo 的 GitHub 網址，點一下用瀏覽器開。
- 只列你自己裝的 mod，herdr 內建的不列。`herdr-app status` 報錯的 mod 標 **錯誤**。
- **使用中／停止**：停止會把 mod 資料夾搬到 `~/.config/herdr-app/mods-disabled/`，並把版面上用到它的區塊藏起來；切回使用中就搬回來、區塊再顯示。
- **刪除**：按一次變成「確定刪除？」，再按一次才刪（Esc 取消）。停止中的也刪得掉。
- **開啟路徑**：用檔案總管（macOS 是 Finder）打開那個 mod 的資料夾。
- 每個 mod 下面一行小字：**版號**和**更新時間**，例如 `0.1.0 · 更新於 2026-12-02 19:04`。repo 有別的版號時寫成 `0.1.0 → 0.2.0`。
  - 版號讀 mod 的 `mod.json` 裡的 `version`，規則見[版號](#版號)。舊的 mod 沒有版號，按一次更新就有。
  - 更新時間是按「更新」的時間，記在 mod 資料夾的 `.c-mods.json`。沒按過更新的，用資料夾裡最新那個檔案的修改時間。
- c-mods 自己不能停止或刪除（Mods 那一排會不見）。
- **更新提示**：herdr 開著時，每 30 分鐘去 GitHub 看一次這個 repo（`git fetch`，只看不改）。你裝的 mod 有比較新的版本時，Mods 那一排會亮一個點，視窗裡那個 mod 標 **有更新**。
  - 按 **更新**，把 repo 預設分支（`origin/main`）上那個 mod 的檔案複製過來。`config.json` 等你自己的設定不動，`install.ps1` 不複製。停止中的 mod 也能更新。
  - 有兩個以上要更新時，最上面多一顆 **全部更新**。
  - 「重新整理」也會順便再看一次。
  - 只看你裝過的 mod。repo 新增的 mod 不會自己裝進來，要裝還是跑 `install.ps1`。

左下角那塊本來是 herdr 內建的 `workspace-chrome`，c-mods 換掉它，Settings、Add machine 照舊。

讀檔、複製靠一支小腳本：Windows 用 `mods.ps1`（PowerShell），macOS 用 `mods.mjs`，要先裝 [Node.js](https://nodejs.org/)。Linux 也走 `mods.mjs`，但沒有試過。

## c-md：Markdown 檢視、編輯

不用複製路徑、開檔案總管，直接在 herdr 裡看 `.md`。

- 在終端機裡 `Ctrl+點` 一個 `.md` 路徑，右邊開一個窗格，顯示排好版的內容。
- 檔案一改，窗格自己更新。Claude 邊寫你邊看。
- 同一個分頁已經開著這個檔，就跳過去，不會再開一個。
- 右上角切換「閱讀」和「編輯」：
  - **編輯**：直接改原始文字。改了標題旁邊出現 `●`。
  - 按「儲存」或 `Ctrl+S` 存檔。按「重新載入」丟掉自己改的。
  - 切回「閱讀」會先顯示你改的樣子，還沒存也看得到。
  - 你在改的時候，檔案在外面被改了（例如 Claude 也在寫），不會蓋掉你的；會提示你，存檔也會被擋下來，避免互相覆蓋。
- 也可以從指令面板找「開啟 Markdown（c-md）」，再選檔案。
- 終端機在別台機器或 docker 裡（herdr 的 machine）也可以點：c-md 會用 `hc` 到那台去讀、去存，標題後面會顯示機器名字。這時候不是即時監看，是每 2 秒讀一次。那台上面是空檔案的話，沒辦法從這裡存。

**點不到的路徑：** 一定要按住 `Ctrl` 點，直接點只會選取文字。下面這幾種 herdr 不會當成連結：

- 反斜線路徑（`C:\...`）。
- 只有檔名的（`plan.md`）。
- 有些磁碟機的路徑。在作者的電腦上，C 槽的都點不到（`C:/Users/...`、`C:/ProgramData/...`），D 槽的可以，跟終端機在哪個槽無關。

點不到的話，前面加 `file:///`，寫成 `file:///C:/Users/me/notes.md` 就點得到。路徑裡有空格的話，空格要寫成 `%20`，例如 `file:///D:/My%20Project/notes.md`，不然還是點不到；中文照寫就好。要 Claude 給你路徑時都這樣寫，可以在 `CLAUDE.md` 交代它。

## c-note：筆記本

右側面板，隨手記東西。

- 按「＋ 新筆記」開一則新的，直接打字。
- 停手一下就自動存檔，不用按儲存。想馬上存就按 `Ctrl+S`。
- 第一行有字的那行就是標題，前面的 `#` 會拿掉。
- 列表新的在上面，標題下面是建立時間。
- 按「← 返回」回到列表。整則都是空的，返回時會自動刪掉。
- 刪除要按兩次：第一次變成「確定刪除？」，再按一次才刪。刪掉的搬到筆記資料夾裡的 `.trash/`，要救回來從那裡拿。
- 筆記在外面被改了（例如 Claude 也在寫）：你還沒改的話，面板直接換成新的；你改到一半的話，不會蓋掉外面的，會停止自動存檔，按「重新載入」拿外面那版。
- 也可以從指令面板找「筆記本（c-note）」打開。
- 有裝 c-tabs 的話，分頁列右邊多一顆「筆記」按鈕，點一下收起面板，再點一下打開。面板打開時按鈕是亮的。

每則筆記是一個 `.md` 檔，檔名是建立時間，例如 `20261212-143015.md`。預設放在 `~/.config/herdr-app/c-note/`。要放別的地方（例如雲端硬碟），在 `~/.config/herdr-app/mods/c-note/` 放一個 `config.json`：

```json
{ "folder": "D:/notes" }
```

改完要重開面板才會換。資料夾裡其他的 `.md` 檔也會列出來。

## c-sys：CPU、記憶體用量

最下面狀態列的右邊多一段，例如 `CPU 48%  RAM 16.9 / 31.8 GB`，每秒更新。Windows、macOS 可用。

- **CPU**：整台電腦的使用率。Windows 和工作管理員的數字同一個來源，macOS 讀 `iostat`。
- **RAM**：已使用／全部，單位是 GB。macOS 的「已使用」照活動監視器的算法：App、系統固定佔用、壓縮過的加起來，不算檔案快取。
- 用量到 70% 變黃色，到 90% 變紅色。CPU 和 RAM 各看各的。
- 只看 herdr 所在的這台電腦。目前的 space 在別台機器上時，顯示的還是這台。

**怎麼讀數字（macOS）**：每次跑一遍系統內建的 `iostat`、`vm_stat`，沒有一直開著的背景程式。herdr 視窗看不到時不讀。

**怎麼讀數字（Windows）**：c-sys 在背景開一個看不到視窗的 PowerShell（`sampler.ps1`），它每秒把數字寫進 `~/.config/herdr-app/c-sys/stats.json`，c-sys 讀那個檔。數字有變才重畫。

- 這個 PowerShell 佔約 90 MB 記憶體，CPU 用量在 12 核的電腦上量到每 20 秒約 16 毫秒。
- 同時只會有一個，版面上放幾個 c-sys 都一樣。
- herdr 關掉、或把 c-sys 從版面拿掉後，它在約半分鐘內自己結束。c-sys 每 10 秒更新一次 `~/.config/herdr-app/c-sys/heartbeat`，它靠這個檔知道還有人在看。
- 沒讀到數字時，那一段是空的。原因寫在 `~/.config/herdr-app/c-sys/sampler.error`。

**改更新間隔**：在 `~/.config/herdr-app/mods/c-sys/` 放一個 `config.json`：

```json
{ "interval_ms": 500 }
```

單位是毫秒，可以填 250 到 60000，不放這個檔就是 1000。macOS 以整秒為單位，不到 1 秒的當 1 秒。存檔後幾秒內套用，不用重開 herdr。

## c-usage：agent 用量面板（fork）

**來源**：fork 自 senna 的 [senna-lang/herdr-agent-usage](https://github.com/senna-lang/herdr-agent-usage) 的 [`app/mods/agent-usage/`](https://github.com/senna-lang/herdr-agent-usage/tree/0f42163467ff80f463e4596ef536ecc673f7a331/app/mods/agent-usage)，commit [`0f42163`](https://github.com/senna-lang/herdr-agent-usage/tree/0f42163467ff80f463e4596ef536ecc673f7a331)（v0.5.33）。授權是 MIT，全文在 [`mods/c-usage/LICENSE`](mods/c-usage/LICENSE)。

右邊的側邊面板（跟 Files 同一個位置），列出各家 coding agent 的訂閱額度用了多少：

- 每個額度一行：時間範圍（`5h`、`7d`）、進度條、`48% used`、多久後重置（`4d 0h`）。
- 進度條是用掉多少，滿格就是用完。顏色看剩餘量：剩 50% 以上綠色，25% 以上黃色，再低紅色。
- 每個帳號底下一行小字：數字從哪來、多久前更新。
- 面板打開時每 15 秒更新一次，收起來時每 60 秒。
- 額度剩 50%、20%、10%、5% 時各跳一次通知，點通知會打開面板。面板沒打開也會跳。

用分頁列的「用量」按鈕打開。按鈕和通知是 [c-tabs](#用量按鈕c-usage) 做的，要 0.5.0 以上。

數字都來自原作的 `usagebar` 程式，安裝程式會下載它。它讀各家 agent 放在家目錄的登入資料和用量紀錄，有些供應商還會連到它們的用量 API：

- **Claude**：讀 Claude Code 寫在 `~/.claude.json` 的用量，不連網。Claude Code 多久更新一次，這裡就多久更新一次。
- **Antigravity**：讀 agy 狀態列留下的資料，不連網。要先[接上 agy 的狀態列](#接上-agy-的狀態列)。agy 超過 4 小時沒動，這一塊會變成沒有資料。
- 其他（Codex、OpenCode、Grok、Kilo、Devin）沒有試過，說明看原作的 README。

預設只看 Claude 和 Antigravity。要改的話，編輯 `~/.config/herdr-app/mods/c-usage/config.toml`：

- `providers`：要看哪幾家。拿掉這行就是全部。
- `limit_percent`：`"used"` 顯示用掉多少，`"remaining"` 顯示剩多少。通知的文字跟著變；進度條不變，一律是用掉多少。

跟原作不同的地方：

- 只留面板。原作另外帶一個版面和它自己的 tabs、agents 兩個 mod，這裡不用；按鈕和通知交給 c-tabs。
- 固定列出所有允許的帳號。原作預設只列現在有開窗格的 agent，要按 All 才看得到全部。
- 面板上沒有按鈕。原作有 Open panes / All、Full / Compact、Refresh。
- 進度條固定是用掉多少。原作的條子跟著數字走，數字是剩多少時，條子也是剩多少。
- 拿掉「empty in ~3d 4h」那行預估。
- Antigravity 列 Gemini 的 5 小時和每週額度。原作列 Gemini 每週和第三方模型每週；5 小時額度 `usagebar` 不讀，這裡另外從 agy 的狀態列拿。
- `usagebar` 的設定放在 mod 資料夾裡。原作放在 `~/.config/agent-usage/`。

### 接上 agy 的狀態列

agy 只把額度交給它的狀態列腳本（`/statusline` 設的那支），所以要在那支腳本裡把資料轉出來。Python 腳本的話加這一段：

```python
import json, os, subprocess, time

HOME = os.path.expanduser("~")
USAGEBAR = os.path.join(HOME, ".local", "bin", "usagebar.exe" if os.name == "nt" else "usagebar")
USAGEBAR_CONFIG = os.path.join(HOME, ".config", "herdr-app", "mods", "c-usage")
QUOTA_FILE = os.path.join(HOME, ".gemini", "antigravity-cli", "agy_quota.json")


def feed_usagebar(raw):
    """每週額度：把 agy 給的同一份資料丟給 usagebar，在背景跑，不等它。"""
    if not raw.strip() or not os.path.isfile(USAGEBAR):
        return
    try:
        proc = subprocess.Popen(
            [USAGEBAR, "--config-dir", USAGEBAR_CONFIG, "antigravity-statusline"],
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        proc.stdin.write(raw.encode("utf-8"))
        proc.stdin.close()
    except Exception:
        pass


def save_quota(data):
    """5 小時額度：usagebar 不讀，另外存成面板會讀的檔。內容沒變就不重寫。"""
    quota = data.get("quota")
    if not isinstance(quota, dict) or not quota:
        return
    buckets = {
        key: {k: entry[k] for k in ("remaining_fraction", "reset_time") if k in entry}
        for key, entry in quota.items() if isinstance(entry, dict)
    }
    try:
        try:
            with open(QUOTA_FILE, encoding="utf-8") as f:
                if json.load(f).get("quota") == buckets:
                    return
        except Exception:
            pass
        with open(QUOTA_FILE + ".tmp", "w", encoding="utf-8") as f:
            json.dump({"updated_at_ms": int(time.time() * 1000), "quota": buckets}, f)
        os.replace(QUOTA_FILE + ".tmp", QUOTA_FILE)
    except Exception:
        pass
```

腳本讀完 agy 從標準輸入給的 JSON 後，呼叫這兩個函式：`raw` 是原始文字，`data` 是 `json.loads(raw)` 的結果。

```python
feed_usagebar(raw)
save_quota(data)
```

- 沒有自己的狀態列腳本的話，要先寫一支。`/statusline` 設了自訂腳本，會取代 agy 內建的狀態列。
- 每週額度要等 agy 裡有對話（送出第一句話）才會出現，5 小時額度一開 agy 就有。
- 5 小時額度還沒用過時不顯示倒數。agy 這時回報的重置時間只是「現在往後 5 小時」。

## 檔案總管右鍵開啟（Windows）

這不是 mod。它在檔案總管的右鍵選單加一個「在 herdr 開啟」：herdr 會用那個資料夾開一個新 space，然後跳到最前面。

1. 把 [`tools/herdr-open.vbs`](tools/herdr-open.vbs) 複製到一個固定的位置，例如 `~/.config/herdr-app/`。直接用 repo 裡的也可以，但之後搬動或刪掉 repo，右鍵選單就會失效。下面用 `C:\Users\<你>\.config\herdr-app\herdr-open.vbs` 當例子。

   這個腳本做的事：

   - herdr 沒開的話，先打開 herdr，等視窗出來（最多 15 秒），再多等 1.5 秒讓 herdr 準備好。herdr 視窗關著時，`herdr-app do` 沒有視窗可以傳指令。
   - 用 `herdr-app do space.new --folder` 以那個資料夾開一個新 space。
   - 用 `AppActivate` 把 herdr 視窗拉到最前面。只跑 `space.new` 的話，space 會開，但視窗不會跳到前面。
   - 在 `D:\` 這種磁碟根目錄按右鍵時，路徑結尾的 `\` 會把引號弄壞，所以補一個 `.`。
   - 用 VBS 是因為它跑的時候不會跳出黑色視窗。

2. 在 PowerShell 跑下面四行，加進右鍵選單。路徑換成你放 `herdr-open.vbs` 的位置。`--%` 讓 PowerShell 不要改動後面的引號：

   ```powershell
   reg --% add "HKCU\Software\Classes\Directory\Background\shell\herdr" /ve /d "在 herdr 開啟" /f
   reg --% add "HKCU\Software\Classes\Directory\Background\shell\herdr\command" /ve /d "wscript.exe \"C:\Users\<你>\.config\herdr-app\herdr-open.vbs\" \"%V\"" /f
   reg --% add "HKCU\Software\Classes\Directory\shell\herdr" /ve /d "在 herdr 開啟" /f
   reg --% add "HKCU\Software\Classes\Directory\shell\herdr\command" /ve /d "wscript.exe \"C:\Users\<你>\.config\herdr-app\herdr-open.vbs\" \"%V\"" /f
   ```

   - `Directory\Background`：在資料夾裡面的空白處按右鍵。
   - `Directory`：直接在資料夾上按右鍵。

用法：在檔案總管按右鍵，選「顯示其他選項」（或按 `Shift+F10`），再選「在 herdr 開啟」。

- herdr 沒開的話，會先自動打開。
- **注意：herdr 縮到最小的時候，用右鍵開啟不會主動切回 herdr。** space 會照樣開好，但視窗留在工作列，要自己點工作列叫出來。

移除：

```powershell
reg delete "HKCU\Software\Classes\Directory\Background\shell\herdr" /f
reg delete "HKCU\Software\Classes\Directory\shell\herdr" /f
```

再刪掉 `herdr-open.vbs`。

## 遠端桌面貼不上 herdr 複製的文字（Windows）

這不是 mod。在 herdr 終端機複製的文字，到遠端桌面貼不上，要先貼到筆記本再複製一次才行。

原因：herdr 複製時，剪貼簿沒有「主人」（`GetClipboardOwner` 是 0）。遠端桌面不會把這種複製送到遠端。

[`tools/clip-owner-fix.ps1`](tools/clip-owner-fix.ps1) 在背景盯著剪貼簿，每 0.3 秒看一次。看到沒有主人、而且只有文字的複製，就把同樣的文字再複製一次，補上主人。跟手動貼到筆記本再複製是同一件事。圖片、檔案這類複製不會碰。只有在用 Windows 遠端桌面時才會做事：別台連進這台，或這台開著遠端桌面（`mstsc`、`msrdc`）連去別台，都算；用 RustDesk 這類自己會同步剪貼簿的工具時，它什麼都不做，免得多出來的那次複製被同步回去，蓋掉你剛截的圖。已經在跑的話，再開一個會自己結束。

1. 把 `tools/clip-owner-fix.ps1` 複製到 `~/.config/herdr-app/`。
2. 在 PowerShell 跑下面這段，建一個排程工作 `herdr-clip-owner-fix`，然後先啟動一次。不用管理員權限：

   ```powershell
   $action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" -Argument "--headless `"$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe`" -STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$env:USERPROFILE\.config\herdr-app\clip-owner-fix.ps1`""
   $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 1)
   $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
   $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive
   Register-ScheduledTask -TaskName 'herdr-clip-owner-fix' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force
   Start-ScheduledTask -TaskName 'herdr-clip-owner-fix'
   ```

排程每分鐘看一次。腳本還在跑就什麼都不做（`IgnoreNew`）；腳本不見了就重開。所以登入後一分鐘內會自己跑起來，被關掉也會在一分鐘內回來。

前面的 `conhost.exe --headless` 是為了不開視窗。預設終端機是 Windows Terminal 的電腦，不理 `-WindowStyle Hidden`，會留一個標題是 `powershell.exe` 的視窗。之前沒加 `--headless` 建的排程，照上面那段重跑一次就好（`-Force` 會蓋掉舊的），再關掉舊的那個（用下面那行 `Stop-Process`），一分鐘內會用新方式重開。

不要另外用捷徑或手動開這支腳本。那樣排程每分鐘開的那一個會馬上結束，視窗會每分鐘閃一下。之前照舊做法在「啟動」資料夾放過捷徑的，先刪掉捷徑、關掉舊的再建排程：

```powershell
Remove-Item "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\herdr-clip-owner-fix.lnk"
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*clip-owner-fix.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId }
```

移除：

```powershell
Unregister-ScheduledTask -TaskName 'herdr-clip-owner-fix' -Confirm:$false
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*clip-owner-fix.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId }
```

再刪掉 `clip-owner-fix.ps1`。

## skillshare 面板中文化

[skillshare](https://github.com/runkids/skillshare) 的 herdr 面板只有英文。[`tools/skillshare-zh/`](tools/skillshare-zh/) 把它翻成中文，對照的是 0.38.8 版。需要 Node.js。

```powershell
node tools\skillshare-zh\apply.mjs          # 翻成中文
node tools\skillshare-zh\apply.mjs --undo   # 換回英文
```

skillshare 看到面板被改過，會擋下更新。所以更新面板要三步，不要直接按面板上的「更新面板」：

1. `node tools\skillshare-zh\apply.mjs --undo`
2. `skillshare plugin update skillshare -g`
3. `node tools\skillshare-zh\apply.mjs`

新版改了字的話，第 3 步會列出對不到的句子，什麼都不改。照新的英文改 [`zh.txt`](tools/skillshare-zh/zh.txt) 再跑一次，或加 `--force` 讓那幾句留英文。

skillshare 主程式自己印的訊息，還有送給 agent 的話，都留英文。

順便把面板打開時的自動重讀從每 20 秒改成每 5 分鐘，「機器」那頁從每 1 分鐘改成每 5 分鐘。打開面板、換 space、做完動作時還是會馬上重讀。

也修了 Windows 上的一個問題：同步、拉取這類要幾秒的工作，做到一半會被 herdr 關掉，面板寫「skillshare 還沒做完就停了」。改成等工作做完才收工，一個工作最多 10 分鐘。

## 版號

每個 mod 有自己的版號，寫在 `mods/<名稱>/mod.json` 的 `version`，照[語意化版本 2.0.0（SemVer）](https://semver.org/lang/zh-TW/)：

- 格式是 `MAJOR.MINOR.PATCH`，`mod.json` 裡不加 `v`，例如 `"0.1.0"`。預發布用 `-alpha.N`、`-beta.N`、`-rc.N`，例如 `"1.0.0-beta.1"`。
- 改 mod 時，在同一個 PR 裡升版：

  | 改了什麼 | 升哪一位 | 例子 |
  |---|---|---|
  | 不相容的改變：`config.json` 結構改了、指令或面板名稱改了 | `MAJOR` | `1.2.3` → `2.0.0` |
  | 加功能：新指令、新的可選設定 | `MINOR` | `1.2.3` → `1.3.0` |
  | 修 bug、調整訊息或效能 | `PATCH` | `1.2.3` → `1.2.4` |

- `0.x.y` 是開發初期，介面還會變。穩定後才發 `1.0.0`。
- 合併進 `main` 後，替升了版的 mod 打 tag：`<名稱>/v<版號>`，例如 `c-mods/v0.2.0`，再 push 到 GitHub。不開 GitHub Release。

## 安裝

先下載這個 repo：

```powershell
git clone https://github.com/crytropy/herdr-mods
cd herdr-mods
```

每個 mod 分開裝，要哪個裝哪個。Windows 用 `install.ps1`。macOS、Linux 或不想跑腳本的話，照「手動安裝」做。

### c-pr

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-pr\install.ps1
```

安裝程式會問面板要顯示哪些 PR：

1. **所有 repo 的 PR**（預設）
2. **指定組織的 PR**：輸入組織名稱，多個用空白隔開。
3. **自行指定**：輸入 GitHub 搜尋條件，例如 `user:octocat repo:owner/name`。

裝好後，herdr 會自動把面板放到右側。要改顯示範圍，再跑一次 `install.ps1` 就好。

安裝時 herdr 要開著。如果現在用的是 herdr 內建的版面（例如 `main`），安裝程式會先複製一份叫 `c-main` 的版面並切過去，面板就放在 `c-main` 裡。因為 herdr 每次重開都會把內建版面還原，面板放在內建版面裡會不見。

**手動安裝：**

1. 把 `mods/c-pr/` 裡的 `main.js`、`link.js`、`mod.json`、`jsconfig.json` 和五個 `.svg`（`lock`、`check`、`x`、`spinner`、`refresh`）複製到 `~/.config/herdr-app/mods/c-pr/`。
2. 要限制範圍的話，在同一個資料夾建 `config.json`：

   ```json
   { "scope": "org:my-org" }
   ```

   `scope` 是 GitHub 搜尋條件。沒有這個檔、或 `scope` 是空的，就顯示所有 repo 的 PR。
3. 這一步要在第 1 步之前做：先換到自己的版面，免得面板放進內建版面、重開後不見：

   ```sh
   herdr-app do layout.clone --name main --as c-main
   ```

   已經有 `c-main` 的話，改用 `herdr-app do layout.switch --name c-main`。c-issue 手動安裝也一樣。

改 `config.json` 不用重開 herdr，下一次更新就會套用。

要換面板字型，在 `config.json` 加 `font`，填電腦裡裝的字型名稱，例如 `{ "scope": "", "font": "Sarasa UI TC" }`。不填就用 herdr 的預設字型。再跑 `install.ps1` 會保留這個設定。

### c-issue

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-issue\install.ps1
```

安裝程式會問三個 repo，格式是 `owner/name`，例如 `cli/cli`。不滿三個就直接按 Enter 略過。

要換 repo，按面板標題列右邊的齒輪。也可以從指令面板找「GitHub Issue：改要追蹤的 repo」，或跑 `herdr-app do mod.open --name c-issue`。會跳出一個框，三格各填一個 `owner/name`，清空一格就是拿掉，按「儲存」或 Enter。每格前面的開關關掉，就先不追蹤那個 repo（存在 `config.json` 的 `off`），至少要開一個。面板 30 秒內會更新。再跑一次 `install.ps1` 也可以換，但它不能把 repo 變少。

和 c-pr 一樣，安裝時 herdr 要開著，面板會放在 `c-main` 版面裡。

**手動安裝：**

1. 把 `mods/c-issue/` 裡的 `main.js`、`link.js`、`mod.json`、`jsconfig.json`、`refresh.svg`、`settings.svg`、`second.svg`、`close.svg` 複製到 `~/.config/herdr-app/mods/c-issue/`。
2. 在同一個資料夾建 `config.json`：

   ```json
   { "repos": ["owner/repo-a", "owner/repo-b", "owner/repo-c"], "font": "Sarasa UI TC" }
   ```

   `font` 可以不填，不填就用 herdr 的預設字型。第二塊面板的 repo 是 `repos2`，也可以不填。再跑 `install.ps1` 會保留這兩個設定。

改 `config.json` 不用重開 herdr，下一次更新就會套用。

### c-shot

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-shot\install.ps1
```

安裝程式會把 `Ctrl+Alt+P` 加進 `keys.json`。這個鍵已經有別的用途的話，它不會改，只會提醒你。

**手動安裝：**

1. 把 `mods/c-shot/` 裡的 `main.js`、`mod.json`、`jsconfig.json` 複製到 `~/.config/herdr-app/mods/c-shot/`。
2. 在 `~/.config/herdr-app/keys.json` 的 `global` 加上 `"ctrl-alt-p": "mod.open:c-shot"`。

不設快捷鍵也可以，從指令面板找「標記位置（c-shot）」。

### c-clip

只能在 Windows 用。

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-clip\install.ps1
```

安裝程式會把 `keys.json` 裡 `terminal` 區段的 `Ctrl+V` 從 `terminal.paste_image` 改成 c-clip。`Ctrl+V` 原本設成別的用途的話，它不會改，只會提醒你。舊版裝過的 `Ctrl+Alt+V` 會被拿掉。

**手動安裝：**

1. 把 `mods/c-clip/` 裡的 `main.js`、`mod.json`、`jsconfig.json` 複製到 `~/.config/herdr-app/mods/c-clip/`。
2. 在 `~/.config/herdr-app/keys.json` 的 `terminal` 把 `"ctrl-v"` 設成 `"mod.open:c-clip"`。

不設快捷鍵也可以，從指令面板找「貼上外部截圖（c-clip）」。

### c-tabs、c-spaces

兩個要一起裝，用 c-tabs 的安裝程式：

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-tabs\install.ps1
```

安裝程式會複製 c-tabs、c-spaces、c-menu、c-git 四個 mod，再把目前版面裡的 `"mod": "tabs"` 改成 `"c-tabs"`、`"mod": "spaces"` 改成 `"c-spaces"`，並在側邊面板（`changes` 後面）加一個 `c-git` 區塊。和 c-pr 一樣，現在用的是 herdr 內建版面的話，會先換到 `c-main`。

**手動安裝：**

1. 把 `mods/c-tabs/`、`mods/c-spaces/`、`mods/c-menu/`、`mods/c-git/` 裡的檔案（`install.ps1` 除外）複製到 `~/.config/herdr-app/mods/` 底下同名的資料夾。
2. 打開自己的版面 `~/.config/herdr-app/layouts/<版面>.json`，把 `"mod": "tabs"` 改成 `"mod": "c-tabs"`，`"mod": "spaces"` 改成 `"mod": "c-spaces"`。不要改 herdr 內建的版面，重開就會還原。
3. 要 Git 按鈕的話，在同一個檔案的 `panel-body` 的 `children` 加一個區塊：

   ```json
   { "id": "c-git", "type": "block", "content": { "mod": "c-git" } }
   ```

要改回原本的樣子，把版面裡的這兩個名稱改回 `tabs`、`spaces`。不要 Git 按鈕的話，刪掉 `c-git` 那個區塊。

要用量按鈕的話，另外裝 [c-usage](#c-usage)。

### c-agents、c-pane

兩個一起裝，用 c-agents 的安裝程式：

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-agents\install.ps1
```

安裝程式會複製 c-agents、c-pane，再把目前版面裡的 `"mod": "agents"` 改成 `"c-agents"`、`"mod": "pane"` 改成 `"c-pane"`。現在用的是 herdr 內建版面的話，會先換到 `c-main`。

**手動安裝：**

1. 把 `mods/c-agents/`、`mods/c-pane/` 裡的檔案（`install.ps1` 除外）複製到 `~/.config/herdr-app/mods/` 底下同名的資料夾。
2. 打開自己的版面 `~/.config/herdr-app/layouts/<版面>.json`，把 `"mod": "agents"` 改成 `"mod": "c-agents"`，`"mod": "pane"` 改成 `"mod": "c-pane"`。不要改 herdr 內建的版面，重開就會還原。

要改回原本的樣子，把版面裡的這兩個名稱改回 `agents`、`pane`。

### c-mods

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-mods\install.ps1
```

安裝程式會：

1. 把 `mods/c-mods/` 複製到 `~/.config/herdr-app/mods/c-mods/`。
2. 寫 `config.json`，記下這個 repo 在哪（視窗上面的 GitHub 網址從這裡讀）。repo 搬家了就再跑一次。
3. 把目前版面左下角（`sidebar-footer`）的 `workspace-chrome` 換成 `c-mods`，高度加一排。

**手動安裝（macOS）：** 先換到自己的版面（見 c-pr 的手動安裝第 3 步）。

1. 把 `mods/c-mods/` 裡的 `main.js`、`mod.json`、`jsconfig.json`、`mods.mjs`、`spinner.svg` 複製到 `~/.config/herdr-app/mods/c-mods/`。
2. 在同一個資料夾建 `config.json`，寫這個 repo 的完整路徑，不能用 `~`：

   ```json
   { "repo": "/Users/me/dev/herdr-mods" }
   ```

3. 打開自己的版面 `~/.config/herdr-app/layouts/<版面>.json`，把 `sidebar-footer` 的 `"mod": "workspace-chrome"` 改成 `"mod": "c-mods"`，`px` 改成 97。

要改回原本的樣子，把版面裡 `sidebar-footer` 的 `c-mods` 改回 `workspace-chrome`。

### c-md

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-md\install.ps1
```

安裝程式會複製 c-md。herdr 看到它之後，會自己把它加進目前版面的 `link_handlers`。和 c-pr 一樣，現在用的是 herdr 內建版面的話，會先換到 `c-main`。

**手動安裝：** 把 `mods/c-md/` 裡的 `main.js`、`link.js`、`mod.json`、`jsconfig.json` 複製到 `~/.config/herdr-app/mods/c-md/`。

### c-note

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-note\install.ps1
```

裝好後，herdr 會自動把面板放到右側。和 c-pr 一樣，現在用的是 herdr 內建版面的話，會先換到 `c-main`。

**手動安裝：** 先換到自己的版面（見 c-pr 的手動安裝第 3 步），再把 `mods/c-note/` 裡的 `main.js`、`mod.json`、`jsconfig.json` 複製到 `~/.config/herdr-app/mods/c-note/`。

### c-sys

macOS 照下面的「手動安裝」。Windows：

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-sys\install.ps1
```

安裝程式會複製 c-sys，再把目前版面最下面的狀態列（`status`）改成左右兩格：左邊是原本的 `workspace-status`，右邊是 `c-sys`。和 c-pr 一樣，現在用的是 herdr 內建版面的話，會先換到 `c-main`。

**手動安裝：**

1. 把 `mods/c-sys/` 裡的 `main.js`、`mod.json`、`jsconfig.json`、`sampler.ps1`（macOS 不用這個）複製到 `~/.config/herdr-app/mods/c-sys/`。
2. 打開自己的版面 `~/.config/herdr-app/layouts/<版面>.json`，把 `"id": "status"` 那個區塊換成：

   ```json
   { "id": "status-row", "type": "row", "size": { "px": 28 }, "resizable": false,
     "children": [
       { "id": "status", "type": "block", "content": { "mod": "workspace-status" } },
       { "id": "c-sys", "type": "block", "content": { "mod": "c-sys" }, "size": { "px": 250 } } ] }
   ```

要拿掉的話，刪掉 `c-sys` 那個區塊。

### c-usage

```powershell
powershell -ExecutionPolicy Bypass -File mods\c-usage\install.ps1
```

安裝程式會：

- 下載 `usagebar` v0.5.33 到 `~/.local/bin/usagebar.exe`，核對 SHA-256，不符就不裝。已經有同一版就跳過。要放別的地方，加 `-Bin <路徑>`。
- 複製 c-usage，並在同一個資料夾寫好 `local.json`（`usagebar` 和它的設定在哪）和 `config.toml`（`usagebar` 的設定）。這兩個檔已經有就不動。
- 在目前版面的側邊面板（`c-git` 後面，沒有就 `changes` 後面）加一個 `c-usage` 區塊。版面裡有原作的 `agent-usage` 區塊的話，直接改成 `c-usage`。和 c-pr 一樣，現在用的是 herdr 內建版面的話，會先換到 `c-main`。

「用量」按鈕和通知靠 c-tabs，要先裝 [c-tabs](#c-tabsc-spaces) 0.5.0 以上。Antigravity 的額度要再[接上 agy 的狀態列](#接上-agy-的狀態列)。

**手動安裝**（macOS、Linux，沒有試過）：

1. 照原作 README 的 herdr-app 一節裝 `usagebar`（`scripts/herdr-app-install.sh install`，需要 Go）。它會多裝原作自己的版面和 mod，不用切過去。
2. 把 `mods/c-usage/` 裡的檔案（`install.ps1` 除外）複製到 `~/.config/herdr-app/mods/c-usage/`。
3. 在同一個資料夾放 `local.json`，路徑換成自己的：

   ```json
   {
     "binary": "/Users/<你>/.local/bin/usagebar",
     "configDir": "/Users/<你>/.config/herdr-app/mods/c-usage"
   }
   ```

   再放 `config.toml`：

   ```toml
   [notify]
   delivery = "external"

   [ui]
   providers = ["claude", "agy"]
   limit_percent = "used"
   ```

   `delivery = "external"` 讓通知交給 c-tabs 跳。
4. 在自己版面的 `panel-body` 的 `children` 加一個區塊：

   ```json
   { "id": "usage", "type": "block", "content": { "mod": "c-usage" } }
   ```

要拿掉的話，刪掉 `usage` 那個區塊。

### k-chat

沒有安裝程式，手動複製兩個資料夾：

1. 把 `mods/k-chat/` 複製到 `~/.config/herdr-app/mods/k-chat/`。
2. 把 `tools/k-chat/`（含 `.claude-plugin/`）複製到 `~/.config/herdr-app/tools/k-chat/`。mod 從這裡找主持程式 `runner.mjs`。

`tools/k-chat/` 也是一個 Claude Code plugin，讓 Claude 在對話裡開討論、替你發言。只用 herdr 的視窗的話，不用裝。要裝的話，在 Claude Code 打：

```
/plugin install k-chat --marketplace crytropy/herdr-mods
```

裝好後有 `/k-chat:new`、`/k-chat:say`、`/k-chat:invite`、`/k-chat:status` 四個指令，新開的 session 才會出現。plugin 只呼叫 `runner.mjs`，所以上面兩個資料夾還是要先複製好。
