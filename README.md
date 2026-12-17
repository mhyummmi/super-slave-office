# 超級奴役所 · Super Slave Office

> 把每個正在跑的 Claude Code session，變成一隻在 3D 夜班辦公室裡為你賣命的老鼠主管。

![超級奴役所總覽](docs/overview.jpg)

**超級奴役所**是一個 Claude Code plugin：它用七個 command hooks 追蹤每個執行中 session 的狀態，寫進 `~/.claude/lets-office/roster.js`；再用一個 Three.js 打造的單檔 3D 等角夜班辦公室即時讀取，讓三位老鼠主管——**由美之鬼**、**情報大師**、**型警**——隨著你的 session 動起來。

| 開場 | 辦公室 |
|---|---|
| ![開場](docs/intro.jpg) | ![房間](docs/room.jpg) |
| **接待大廳** | **主管資訊卡** |
| ![大廳](docs/lobby.jpg) | ![主管](docs/character.jpg) |
| **設定面板** | **手機版** |
| ![設定](docs/settings.jpg) | ![手機版](docs/mobile-overview.jpg) |

## 特色

- **3D 夜班辦公室**（Three.js、單一 HTML 檔、可離線開啟）：夜晚的高樓城市、粉紫霓虹燈條、三間半圓形辦公室（平的後牆＋弧形玻璃牆＋正中央的門，全部朝向中央噴水池）、弧形接待櫃台與兩側等候沙發、櫃台上方漂浮的公司招牌。
- **三位老鼠主管**：原動畫配色（棕）的 **由美之鬼**、黑色的 **情報大師**、灰色的 **型警**；頭上的名牌分兩行：上面職稱、下面名字。
- **三間部門辦公室**：由美之鬼（低級監獄・勞改部）、情報大師（低級監獄・情報部）、型警（中級監獄・執法部），各有部門擺設與全息投影。
- **即時狀態**：工作中就快步走回自己的辦公室打字；等你回覆就停在原地、名牌閃黃字；閒置就到處逛。
- **HUD**：左上品牌與設定按鈕、右上時鐘、右側主管名單、底部房間導覽列。點房間或人物，鏡頭飛過去並跳出資訊卡。
- **開場動畫**：三位員工垂頭喪氣走進辦公室，鏡頭從遠處城市飛進來（可跳過）。
- **自訂**：公司名稱、房間名稱、主管名字、職稱都能在設定面板修改，存在瀏覽器 `localStorage`。
- **無障礙**：完整鍵盤操作、手機寬度版面，並尊重系統的 `prefers-reduced-motion` 設定。
- **只存最少資料**：只寫 session id、專案資料夾名稱、狀態、process id 與時間，**絕對不存 prompt 內容**。

## 安裝

在 Claude Code 裡加入 marketplace 並安裝（把 `<owner>` 換成這個 repo 的 GitHub 帳號或組織）：

```text
/plugin marketplace add <owner>/super-slave-office
/plugin install super-slave-office@super-slave-office
```

或一行完成：

```text
/plugin install super-slave-office --marketplace <owner>/super-slave-office
```

安裝後依畫面提示重新載入。hooks 會在每個 session 自動生效。

> repo 裡已經附上建置好的 `assets/office.html`，從 GitHub 安裝不需要 `npm install`。

### 環境需求

| 項目 | 說明 |
|---|---|
| Claude Code | 支援 plugin 的版本 |
| bash | macOS / Linux 內建；Windows 用 Git Bash（Claude Code 在 Windows 上本來就透過 Git Bash 跑 hook） |
| Node.js **或** Python 3 | 擇一即可，hook 腳本會自動選用（`LETS_OFFICE_RUNTIME=node` 或 `python3` 可強制指定） |
| 瀏覽器 | 支援 WebGL2 的現代瀏覽器（Chrome、Edge、Safari、Firefox） |

## 使用

```text
/office
```

會在預設瀏覽器打開 3D 辦公室（如果 `/office` 被其他 plugin 佔用，用 `/super-slave-office:office`）。頁面本體會被複製到 `~/.claude/lets-office/index.html`，和 `roster.js` 放在一起，每 2 秒重新讀取一次。

| 狀態 | 名牌與名單 | 主管的行為 |
|---|---|---|
| **工作中** `working` | 綠色「工作中」 | 快步走回自己的辦公室，坐到座位上打字 |
| **等你回覆** `waiting` | 黃色「等你回覆」，名牌與文字閃黃 | 停在原地不動，等你處理 |
| **閒置** `idle` | 紫色「閒置」 | 在樓層裡到處逛 |
| **未連線** `unassigned` | 灰色「未連線」 | 這個席位目前沒有 session |

**第 N 個開啟的 session 坐第 N 位主管**（依 session 建立時間排序，最多三位；第 4 個以後的 session 會在名單下方顯示「另有 N 個 session 在走廊排隊」）。Session 結束後席位自動空出，後面的 session 補上。

### 操作方式

- **滑鼠／觸控**：點場景裡的房間、人物、噴水池或大廳 → 鏡頭飛過去並打開資訊卡；點底部導覽列、右側名單、品牌標誌回首頁。
- **鍵盤**：`1`–`6` 切換視角（總覽、噴水池、接待大廳、三間房間）、`←`／`→` 循環、`Home` 回總覽、`Esc` 關閉資訊卡／設定面板或跳過開場、`Enter`／空白鍵跳過開場；設定面板開啟時 `Tab` 焦點不會跑出去。
- **設定面板**（左上齒輪）：改公司名稱、三位主管的名字、職稱、房間名稱；「儲存設定」寫入 `localStorage`（鍵值 `super-slave-office.settings.v1`），「還原預設」一鍵復原。
- **減少動態效果**：系統開啟 `prefers-reduced-motion: reduce` 時，跳過開場與鏡頭飛行（直接切換視角），名牌改為靜態黃色，關閉裝飾性動畫。

## 狀態怎麼判定

| Hook 事件 | 動作 |
|---|---|
| `SessionStart` | 新 session → **閒置**；`resume`／`compact`／`clear`／`fork` 沿用原本狀態 |
| `UserPromptSubmit` | → **工作中**（prompt 文字只留在記憶體裡，不寫入任何檔案） |
| `PreToolUse` | 工具是 `AskUserQuestion` → **等你回覆**；其他工具 → **工作中** |
| `PostToolUse` | 任何工具跑完 → **工作中** |
| `Notification` | 只有真的要你處理的通知才算 **等你回覆**：`permission_prompt`、`elicitation_dialog`、`elicitation_url_dialog`、`agent_needs_input`。`idle_prompt`（閒置提醒）、`auth_*`、`agent_completed`、`quota_auto_resume_*`、`plugin_notification` 等一律忽略 |
| `Stop` | → **閒置** |
| `SessionEnd` | 移除這個 session |

所有 hooks 都呼叫同一支 bash 腳本：`hooks/office-hook.sh`。

## 隱私：寫了什麼、沒寫什麼

資料全部留在本機的 `~/.claude/lets-office/`（可用環境變數 `LETS_OFFICE_HOME` 改路徑）：

| 檔案 | 內容 |
|---|---|
| `roster.js` | 給頁面讀取的 `window.__LETS_OFFICE_ROSTER__`，每個 session **只有** `sessionId`、`project`（`cwd` 的資料夾名稱，最多 80 字）、`status`、`pid`、`createdAt`、`updatedAt` |
| `state.json` | 同一份資料的內部狀態，欄位完全相同 |
| `index.html` | 由 plugin 複製過來的頁面本體 |

- **不存** prompt、回覆、工具輸入／輸出、通知訊息、對話紀錄或檔案內容。hook 從 stdin 讀到的 JSON 只在記憶體中解析，寫檔時只輸出上面六個白名單欄位。
- 腳本會自動清除 7 天前的紀錄、最多保留 60 個 session，寫檔用「暫存檔＋改名」避免寫到一半。
- 頁面只讀取本機的 `roster.js`，不會連到任何伺服器。

## 疑難排解

- **頁面一直顯示「未連線」**：在 Claude Code 執行 `/hooks` 確認 `super-slave-office` 的 hooks 有載入；然後開一個新 session 或送出一則訊息，檢查 `~/.claude/lets-office/roster.js` 的 `updatedAt` 是否有更新。
- **`/office` 沒有出現在指令列表**：改用 `/super-slave-office:office`；或直接用瀏覽器開 `~/.claude/lets-office/index.html`（先執行一次 `/office` 讓檔案複製過去）。
- **瀏覽器沒有自動打開**：`/office` 會印出 `file://` 網址，複製到瀏覽器即可；WSL 環境需要 `wslview` 或 `explorer.exe`。
- **找不到 `assets/office.html`**：這份安裝不完整，請在 plugin 目錄執行 `npm install && npm run build`。
- **畫面全黑或停在載入畫面**：瀏覽器沒有可用的 WebGL2，請開啟硬體加速或換一個瀏覽器。
- **hooks 沒有反應（Windows）**：確認 Git Bash 的 `bash` 在 PATH 上；hooks 是透過 `bash "${CLAUDE_PLUGIN_ROOT}/hooks/office-hook.sh" <Event>` 執行的。

## 開發

```text
.claude-plugin/     plugin.json、marketplace.json、icon.png
hooks/              hooks.json（七個 command hooks）與 office-hook.sh（Node.js／Python 3 雙實作）
scripts/            build.mjs（esbuild 打包成單一 HTML）、open-office.sh（/office 開啟頁面）
skills/office/      /office 指令
src/                前端原始碼（main.js、world.js、rooms.js、mice.js、ui.js、office.css、template.html…）
assets/office.html  建置產物（已提交，安裝後直接可用）
tests/              hooks.test.mjs、e2e.test.mjs（Playwright 驅動 Chrome）、shots.mjs（截圖）、smoke.mjs
docs/               README 用截圖
```

```bash
npm install
npm run build        # 產生 assets/office.html
npm run dev          # 不壓縮的建置
npm test             # hook 測試（Node 與 Python 兩種執行環境）＋ 瀏覽器端對端測試
npm run shots        # 用本機 Chrome 截一整輪畫面到 tests/artifacts/
```

- 端對端測試需要本機安裝 Chrome；路徑不同時用 `CHROME_PATH=...` 指定。
- 想單獨試 hook 腳本（不會動到真正的 `~/.claude/lets-office`）：

  ```bash
  echo '{"session_id":"demo","cwd":"/tmp/demo","hook_event_name":"SessionStart"}' \
    | LETS_OFFICE_HOME=/tmp/lets-office-demo bash hooks/office-hook.sh SessionStart
  cat /tmp/lets-office-demo/roster.js
  ```

- 修改 `src/` 之後記得 `npm run build` 並提交更新後的 `assets/office.html`。

## 授權

[MIT](LICENSE)
