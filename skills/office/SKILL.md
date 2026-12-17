---
name: office
description: 超級奴役所 — 在瀏覽器打開 3D 夜班辦公室，看每個執行中 session 的主管即時狀態（工作中／等你回覆／閒置）。
disable-model-invocation: true
allowed-tools: Bash("${CLAUDE_PLUGIN_ROOT}/scripts/open-office.sh" *)
---

執行外掛內的開啟腳本，然後用一句繁體中文告訴使用者頁面已經在瀏覽器打開。

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/open-office.sh"
```

- 腳本會把頁面複製到 `~/.claude/lets-office/index.html`（和 `roster.js` 放在一起），再用預設瀏覽器開啟，最後印出網址。
- 成功時只要簡短回覆，例如「超級奴役所已開啟，網址是 …」。可以順便提醒：工作中＝快步回辦公室、等你回覆＝名牌閃黃字、閒置＝到處逛。
- 若腳本回報找不到 `assets/office.html`，告訴使用者需要在 plugin 目錄執行 `npm install && npm run build`。
- 不要自己另開瀏覽器、不要讀取或改寫 `roster.js`。
