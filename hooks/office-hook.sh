#!/usr/bin/env bash
# 超級奴役所 — Claude Code hook bridge.
#
# Usage (from hooks/hooks.json):  bash office-hook.sh <EventName>
# Reads the hook JSON from stdin and updates
#   ${LETS_OFFICE_HOME:-$HOME/.claude/lets-office}/roster.js
# with one entry per live session:
#   { sessionId, project, status, pid, createdAt, updatedAt }
#
# Privacy: only session_id, the project folder name (basename of cwd), the
# status, a process id and timestamps are persisted. Prompt text and tool
# input are never read into the state and never written to disk.
#
# The work is done by Node.js when available, otherwise by Python 3.
# Set LETS_OFFICE_RUNTIME=node|python3 to force one. The script always exits 0
# so it can never block Claude Code.

set -u

EVENT="${1:-}"
DATA_DIR="${LETS_OFFICE_HOME:-$HOME/.claude/lets-office}"
export LETS_OFFICE_EVENT="$EVENT"
export LETS_OFFICE_HOME="$DATA_DIR"

RUNTIME="${LETS_OFFICE_RUNTIME:-}"
if [ -z "$RUNTIME" ]; then
  if command -v node >/dev/null 2>&1; then
    RUNTIME=node
  elif command -v python3 >/dev/null 2>&1; then
    RUNTIME=python3
  elif command -v python >/dev/null 2>&1; then
    RUNTIME=python
  elif command -v py >/dev/null 2>&1; then
    RUNTIME=py
  else
    exit 0
  fi
fi

case "$RUNTIME" in
  node|nodejs)
    JS=$(cat <<'NODE_EOF'
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const ALLOWED = { working: 1, waiting: 1, idle: 1 };
const WAITING_NOTIFICATIONS = {
  permission_prompt: 1,
  elicitation_dialog: 1,
  elicitation_url_dialog: 1,
  agent_needs_input: 1,
};
const MAX_SESSIONS = 60;
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

function main() {
  const home = process.env.LETS_OFFICE_HOME || path.join(os.homedir(), '.claude', 'lets-office');
  const statePath = path.join(home, 'state.json');
  const rosterPath = path.join(home, 'roster.js');
  const lockDir = path.join(home, '.lock');

  // Read the hook payload from stdin. It is parsed in memory only.
  let input = {};
  try {
    const raw = fs.readFileSync(0, 'utf8');
    if (raw && raw.trim()) input = JSON.parse(raw);
  } catch (e) {
    input = {};
  }
  if (!input || typeof input !== 'object') input = {};

  const event = process.env.LETS_OFFICE_EVENT || (typeof input.hook_event_name === 'string' ? input.hook_event_name : '');
  const sessionId = typeof input.session_id === 'string' ? input.session_id.trim().slice(0, 128) : '';
  if (!sessionId || !event) return;

  fs.mkdirSync(home, { recursive: true });

  // Cross-process lock: mkdir is atomic on every platform. Never wait long.
  const sleep = (ms) => {
    try {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    } catch (e) {}
  };
  let locked = false;
  for (let i = 0; i < 60 && !locked; i++) {
    try {
      fs.mkdirSync(lockDir);
      locked = true;
      break;
    } catch (e) {
      try {
        const st = fs.statSync(lockDir);
        if (Date.now() - st.mtimeMs > 4000) {
          try { fs.rmdirSync(lockDir); } catch (e2) {}
          continue;
        }
      } catch (e2) {}
      sleep(12);
    }
  }

  try {
    let state = { version: 1, sessions: {} };
    try {
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.sessions && typeof parsed.sessions === 'object' && !Array.isArray(parsed.sessions)) {
        state = parsed;
      }
    } catch (e) {}
    const sessions = state.sessions;
    const now = new Date().toISOString();

    const projectFromCwd = (cwd) => {
      const s = String(cwd || '').replace(/[\\/]+$/, '');
      const parts = s.split(/[\\/]/);
      return (parts[parts.length - 1] || '').slice(0, 80);
    };
    const pidOf = () => {
      const cands = [input.pid, process.env.CLAUDE_PID, process.env.LETS_OFFICE_PPID, process.ppid];
      for (const c of cands) {
        const n = Number(c);
        if (Number.isFinite(n) && n > 0) return Math.floor(n);
      }
      return 0;
    };
    const upsert = (status) => {
      const prev = sessions[sessionId];
      const next = {
        sessionId,
        project: projectFromCwd(input.cwd) || (prev && typeof prev.project === 'string' ? prev.project : ''),
        status: ALLOWED[status] ? status : (prev && ALLOWED[prev.status] ? prev.status : 'idle'),
        pid: pidOf(),
        createdAt: prev && typeof prev.createdAt === 'string' ? prev.createdAt : now,
        updatedAt: now,
      };
      sessions[sessionId] = next;
      return next;
    };
    const setStatus = (status) => {
      const prev = sessions[sessionId];
      if (!prev) return upsert(status);
      prev.status = status;
      prev.updatedAt = now;
      const project = projectFromCwd(input.cwd);
      if (project) prev.project = project;
      const pid = pidOf();
      if (pid) prev.pid = pid;
      return prev;
    };

    let dirty = true;
    switch (event) {
      case 'SessionStart':
        // resume / compact / clear reuse the session id: keep the status it already had.
        if (!sessions[sessionId]) upsert('idle');
        else setStatus(ALLOWED[sessions[sessionId].status] ? sessions[sessionId].status : 'idle');
        break;
      case 'UserPromptSubmit':
        upsert('working');
        break;
      case 'PreToolUse': {
        const tool = typeof input.tool_name === 'string' ? input.tool_name : '';
        // Claude is asking the user a question -> waiting. Any other tool starting means the user
        // already answered / approved whatever was pending -> back to working.
        upsert(tool === 'AskUserQuestion' ? 'waiting' : 'working');
        break;
      }
      case 'PostToolUse':
        // Any tool finishing returns the session to working.
        upsert('working');
        break;
      case 'Notification': {
        const type = typeof input.notification_type === 'string' ? input.notification_type : '';
        let waiting = !!WAITING_NOTIFICATIONS[type];
        if (!type) {
          // Older payloads without notification_type: fall back to the message wording.
          const msg = typeof input.message === 'string' ? input.message : '';
          waiting = /permission|approve|allow|waiting for your input|needs your (input|approval|permission)|answer the question/i.test(msg) && !/idle/i.test(msg);
        }
        // Idle reminders, auth / quota / completion notices are not "waiting for the user".
        if (!waiting) {
          dirty = false;
          break;
        }
        if (!sessions[sessionId]) upsert('waiting');
        else setStatus('waiting');
        break;
      }
      case 'Stop':
        upsert('idle');
        break;
      case 'SessionEnd':
        delete sessions[sessionId];
        break;
      default:
        dirty = false;
    }
    if (!dirty) return;

    // Prune expired entries and cap the list so the roster file stays small.
    const nowMs = Date.now();
    let list = Object.keys(sessions)
      .map((k) => sessions[k])
      .filter((s) => s && typeof s === 'object' && typeof s.sessionId === 'string');
    list = list.filter((s) => {
      const t = Date.parse(s.updatedAt);
      return !Number.isFinite(t) || nowMs - t <= MAX_AGE_MS;
    });
    list.sort((a, b) => {
      const d = (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0);
      return d !== 0 ? d : String(a.sessionId).localeCompare(String(b.sessionId));
    });
    if (list.length > MAX_SESSIONS) list = list.slice(list.length - MAX_SESSIONS);

    // Whitelist every field: nothing from the prompt or tool input can leak into these files.
    const clean = {};
    const out = [];
    for (const s of list) {
      const rec = {
        sessionId: s.sessionId.slice(0, 128),
        project: String(s.project || '').slice(0, 80),
        status: ALLOWED[s.status] ? s.status : 'idle',
        pid: Number.isFinite(Number(s.pid)) ? Math.max(0, Math.floor(Number(s.pid))) : 0,
        createdAt: typeof s.createdAt === 'string' ? s.createdAt : now,
        updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : now,
      };
      clean[rec.sessionId] = rec;
      out.push(rec);
    }

    const writeAtomic = (file, text) => {
      const tmp = file + '.' + process.pid + '.' + Math.random().toString(36).slice(2, 8) + '.tmp';
      try {
        fs.writeFileSync(tmp, text, 'utf8');
        fs.renameSync(tmp, file);
      } catch (e) {
        try { fs.writeFileSync(file, text, 'utf8'); } catch (e2) {}
        try { fs.unlinkSync(tmp); } catch (e2) {}
      }
    };

    writeAtomic(statePath, JSON.stringify({ version: 1, sessions: clean }, null, 1));
    const roster = { version: 1, updatedAt: now, sessions: out };
    writeAtomic(
      rosterPath,
      '/* 超級奴役所 roster — session id / project folder / status / pid / timestamps only. Never prompt content. */\n' +
        'window.__LETS_OFFICE_ROSTER__ = ' + JSON.stringify(roster, null, 1) + ';\n'
    );
  } finally {
    if (locked) {
      try { fs.rmdirSync(lockDir); } catch (e) {}
    }
  }
}

try {
  main();
} catch (e) {}
NODE_EOF
)
    exec node -e "$JS"
    ;;
  python3|python|py)
    PY=$(cat <<'PY_EOF'
import json, os, re, sys, time

ALLOWED = ("working", "waiting", "idle")
WAITING_NOTIFICATIONS = {"permission_prompt", "elicitation_dialog", "elicitation_url_dialog", "agent_needs_input"}
MAX_SESSIONS = 60
MAX_AGE = 7 * 24 * 3600


def main():
    home = os.environ.get("LETS_OFFICE_HOME") or os.path.join(os.path.expanduser("~"), ".claude", "lets-office")
    state_path = os.path.join(home, "state.json")
    roster_path = os.path.join(home, "roster.js")
    lock_dir = os.path.join(home, ".lock")

    try:
        raw = sys.stdin.buffer.read().decode("utf-8", "replace")
        data = json.loads(raw) if raw and raw.strip() else {}
    except Exception:
        data = {}
    if not isinstance(data, dict):
        data = {}

    event = os.environ.get("LETS_OFFICE_EVENT") or (data.get("hook_event_name") if isinstance(data.get("hook_event_name"), str) else "")
    sid = data.get("session_id").strip()[:128] if isinstance(data.get("session_id"), str) else ""
    if not sid or not event:
        return

    try:
        os.makedirs(home, exist_ok=True)
    except Exception:
        pass

    locked = False
    for _ in range(60):
        try:
            os.mkdir(lock_dir)
            locked = True
            break
        except OSError:
            try:
                if time.time() - os.stat(lock_dir).st_mtime > 4:
                    try:
                        os.rmdir(lock_dir)
                    except OSError:
                        pass
                    continue
            except OSError:
                pass
            time.sleep(0.012)

    try:
        state = {"version": 1, "sessions": {}}
        try:
            with open(state_path, "r", encoding="utf-8") as fh:
                parsed = json.load(fh)
            if isinstance(parsed, dict) and isinstance(parsed.get("sessions"), dict):
                state = parsed
        except Exception:
            pass
        sessions = state["sessions"]
        now = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()) + ".%03dZ" % (int(time.time() * 1000) % 1000)

        def project_from_cwd(cwd):
            s = re.sub(r"[\\/]+$", "", str(cwd or ""))
            parts = re.split(r"[\\/]", s)
            return (parts[-1] if parts else "")[:80]

        def pid_of():
            for cand in (data.get("pid"), os.environ.get("CLAUDE_PID"), os.environ.get("LETS_OFFICE_PPID"), os.getppid()):
                try:
                    n = int(float(cand))
                    if n > 0:
                        return n
                except Exception:
                    pass
            return 0

        def upsert(status):
            prev = sessions.get(sid) or {}
            rec = {
                "sessionId": sid,
                "project": project_from_cwd(data.get("cwd")) or (prev.get("project") if isinstance(prev.get("project"), str) else ""),
                "status": status if status in ALLOWED else (prev.get("status") if prev.get("status") in ALLOWED else "idle"),
                "pid": pid_of(),
                "createdAt": prev.get("createdAt") if isinstance(prev.get("createdAt"), str) else now,
                "updatedAt": now,
            }
            sessions[sid] = rec
            return rec

        def set_status(status):
            prev = sessions.get(sid)
            if not isinstance(prev, dict):
                return upsert(status)
            prev["status"] = status
            prev["updatedAt"] = now
            proj = project_from_cwd(data.get("cwd"))
            if proj:
                prev["project"] = proj
            pid = pid_of()
            if pid:
                prev["pid"] = pid
            return prev

        dirty = True
        if event == "SessionStart":
            prev = sessions.get(sid)
            if not isinstance(prev, dict):
                upsert("idle")
            else:
                set_status(prev.get("status") if prev.get("status") in ALLOWED else "idle")
        elif event == "UserPromptSubmit":
            upsert("working")
        elif event == "PreToolUse":
            tool = data.get("tool_name") if isinstance(data.get("tool_name"), str) else ""
            upsert("waiting" if tool == "AskUserQuestion" else "working")
        elif event == "PostToolUse":
            upsert("working")
        elif event == "Notification":
            ntype = data.get("notification_type") if isinstance(data.get("notification_type"), str) else ""
            waiting = ntype in WAITING_NOTIFICATIONS
            if not ntype:
                msg = data.get("message") if isinstance(data.get("message"), str) else ""
                waiting = bool(re.search(r"permission|approve|allow|waiting for your input|needs your (input|approval|permission)|answer the question", msg, re.I)) and not re.search(r"idle", msg, re.I)
            if not waiting:
                dirty = False
            elif not isinstance(sessions.get(sid), dict):
                upsert("waiting")
            else:
                set_status("waiting")
        elif event == "Stop":
            upsert("idle")
        elif event == "SessionEnd":
            sessions.pop(sid, None)
        else:
            dirty = False
        if not dirty:
            return

        now_epoch = time.time()
        items = [s for s in sessions.values() if isinstance(s, dict) and isinstance(s.get("sessionId"), str)]
        kept = []
        for s in items:
            try:
                y, mo, d = s["updatedAt"][0:10].split("-")
                hh, mm, ss = s["updatedAt"][11:19].split(":")
                ts = time.mktime((int(y), int(mo), int(d), int(hh), int(mm), int(ss), 0, 0, 0)) - time.timezone
                if now_epoch - ts <= MAX_AGE:
                    kept.append(s)
            except Exception:
                kept.append(s)
        kept.sort(key=lambda s: (str(s.get("createdAt", "")), str(s.get("sessionId", ""))))
        kept = kept[-MAX_SESSIONS:]

        clean = {}
        out = []
        for s in kept:
            try:
                pid = max(0, int(float(s.get("pid", 0))))
            except Exception:
                pid = 0
            rec = {
                "sessionId": s["sessionId"][:128],
                "project": str(s.get("project") or "")[:80],
                "status": s["status"] if s.get("status") in ALLOWED else "idle",
                "pid": pid,
                "createdAt": s.get("createdAt") if isinstance(s.get("createdAt"), str) else now,
                "updatedAt": s.get("updatedAt") if isinstance(s.get("updatedAt"), str) else now,
            }
            clean[rec["sessionId"]] = rec
            out.append(rec)

        def write_atomic(path, text):
            tmp = path + ".%d.%d.tmp" % (os.getpid(), int(time.time() * 1000) % 100000)
            try:
                with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
                    fh.write(text)
                os.replace(tmp, path)
            except Exception:
                try:
                    with open(path, "w", encoding="utf-8", newline="\n") as fh:
                        fh.write(text)
                except Exception:
                    pass
                try:
                    os.remove(tmp)
                except OSError:
                    pass

        write_atomic(state_path, json.dumps({"version": 1, "sessions": clean}, ensure_ascii=False, indent=1))
        roster = {"version": 1, "updatedAt": now, "sessions": out}
        write_atomic(
            roster_path,
            "/* 超級奴役所 roster — session id / project folder / status / pid / timestamps only. Never prompt content. */\n"
            + "window.__LETS_OFFICE_ROSTER__ = " + json.dumps(roster, ensure_ascii=False, indent=1) + ";\n",
        )
    finally:
        if locked:
            try:
                os.rmdir(lock_dir)
            except OSError:
                pass


try:
    main()
except Exception:
    pass
PY_EOF
)
    exec "$RUNTIME" -c "$PY"
    ;;
  *)
    exit 0
    ;;
esac
