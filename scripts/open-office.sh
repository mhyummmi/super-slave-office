#!/usr/bin/env bash
# 超級奴役所 — open the 3D office page in the default browser.
#
#   scripts/open-office.sh              copy the page next to roster.js and open it
#   scripts/open-office.sh --no-open    prepare the files and print the URL only
#   scripts/open-office.sh --print-only alias of --no-open (kept for scripts)
#   scripts/open-office.sh --help
#
# The page is copied to ${LETS_OFFICE_HOME:-$HOME/.claude/lets-office}/index.html so it
# can load roster.js (written by hooks/office-hook.sh) from the same folder over file://.

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_ROOT="${CLAUDE_PLUGIN_ROOT:-$(cd "$SCRIPT_DIR/.." && pwd)}"
DATA_DIR="${LETS_OFFICE_HOME:-$HOME/.claude/lets-office}"
SRC="$PLUGIN_ROOT/assets/office.html"

MODE="open"
for arg in "$@"; do
  case "$arg" in
    --no-open|--print-only) MODE="print" ;;
    --open) MODE="open" ;;
    -h|--help)
      cat <<'USAGE'
超級奴役所 — 在瀏覽器打開 3D 夜班辦公室

用法：
  open-office.sh              準備頁面並用預設瀏覽器開啟
  open-office.sh --no-open    只準備頁面並印出網址，不開瀏覽器
  open-office.sh --help       顯示這份說明

環境變數：
  LETS_OFFICE_HOME  資料目錄（預設 ~/.claude/lets-office）
USAGE
      exit 0
      ;;
    *)
      echo "超級奴役所：看不懂的參數「$arg」，請用 --help 查看用法。" >&2
      exit 2
      ;;
  esac
done

if [ ! -f "$SRC" ]; then
  echo "超級奴役所：找不到頁面檔案 $SRC" >&2
  echo "請在 plugin 目錄執行 npm install && npm run build 重新產生 assets/office.html。" >&2
  exit 1
fi

if ! mkdir -p "$DATA_DIR" 2>/dev/null; then
  echo "超級奴役所：無法建立資料目錄 $DATA_DIR" >&2
  exit 1
fi

TARGET="$DATA_DIR/index.html"
if [ ! -f "$TARGET" ] || ! cmp -s "$SRC" "$TARGET" 2>/dev/null; then
  TMP="$TARGET.tmp.$$"
  if cp "$SRC" "$TMP" 2>/dev/null && mv -f "$TMP" "$TARGET" 2>/dev/null; then
    :
  else
    rm -f "$TMP" 2>/dev/null
    echo "超級奴役所：無法寫入 $TARGET" >&2
    exit 1
  fi
fi

ROSTER="$DATA_DIR/roster.js"
if [ ! -f "$ROSTER" ]; then
  printf '%s\n' \
    '/* 超級奴役所 roster — session id / project folder / status / pid / timestamps only. Never prompt content. */' \
    'window.__LETS_OFFICE_ROSTER__ = { "version": 1, "updatedAt": null, "sessions": [] };' \
    > "$ROSTER" 2>/dev/null || true
fi

# Build a file:// URL. On Git Bash / MSYS / Cygwin the path is /c/Users/... which
# browsers cannot open, so convert it to C:/Users/... first.
URL_PATH="$TARGET"
case "$(uname -s 2>/dev/null || echo unknown)" in
  MINGW*|MSYS*|CYGWIN*)
    if command -v cygpath >/dev/null 2>&1; then
      URL_PATH="$(cygpath -m "$TARGET")"
    fi
    ;;
esac
# Percent-encode the characters that break a file URL.
URL_PATH="${URL_PATH//%/%25}"
URL_PATH="${URL_PATH// /%20}"
URL_PATH="${URL_PATH//#/%23}"
URL_PATH="${URL_PATH//\?/%3F}"
case "$URL_PATH" in
  /*) URL="file://$URL_PATH" ;;
  *) URL="file:///$URL_PATH" ;;
esac

OPENED=0
if [ "$MODE" = "open" ]; then
  case "$(uname -s 2>/dev/null || echo unknown)" in
    MINGW*|MSYS*|CYGWIN*)
      if cmd.exe //c start "" "$URL" >/dev/null 2>&1; then OPENED=1; fi
      ;;
    Darwin)
      if open "$URL" >/dev/null 2>&1; then OPENED=1; fi
      ;;
    *)
      if grep -qi microsoft /proc/version 2>/dev/null; then
        if command -v wslview >/dev/null 2>&1; then
          if wslview "$URL" >/dev/null 2>&1; then OPENED=1; fi
        elif command -v explorer.exe >/dev/null 2>&1; then
          if explorer.exe "$URL" >/dev/null 2>&1; then OPENED=1; fi
        fi
      fi
      if [ "$OPENED" = 0 ] && command -v xdg-open >/dev/null 2>&1; then
        if xdg-open "$URL" >/dev/null 2>&1 & then OPENED=1; fi
      fi
      ;;
  esac
fi

if [ "$MODE" = "open" ] && [ "$OPENED" = 1 ]; then
  echo "超級奴役所已開啟：$URL"
else
  echo "超級奴役所頁面網址：$URL"
fi
exit 0
