// Hook bridge tests: run hooks/office-hook.sh exactly the way hooks/hooks.json does
// (bash office-hook.sh <Event>, payload JSON on stdin) and check roster.js / state.json.
//
// Run: node --test tests/hooks.test.mjs

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = path.join(ROOT, 'hooks', 'office-hook.sh');
const HOOKS_JSON = path.join(ROOT, 'hooks', 'hooks.json');

function findBash() {
  if (process.env.BASH_BIN && fs.existsSync(process.env.BASH_BIN)) return process.env.BASH_BIN;
  for (const cand of ['C:/Program Files/Git/bin/bash.exe', 'C:/Program Files/Git/usr/bin/bash.exe']) {
    if (fs.existsSync(cand)) return cand;
  }
  return 'bash';
}
const BASH = findBash();

function runtimeAvailable(rt) {
  if (rt === 'node') return true;
  if (process.env.LETS_OFFICE_TEST_PYTHON === '0') return false;
  const bin = rt === 'python' ? 'python' : 'python3';
  const r = spawnSync(bin, ['-c', 'print(1)'], { encoding: 'utf8', timeout: 8000 });
  return r.status === 0 && String(r.stdout).trim() === '1';
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lets-office-hooks-'));
after(() => {
  try {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } catch {}
});

let homeSeq = 0;
function newHome(label = 'h') {
  const dir = path.join(tmpRoot, `${label}-${++homeSeq}`);
  return dir.split(path.sep).join('/');
}

function runHook(home, event, payload, opts = {}) {
  const env = {
    ...process.env,
    LETS_OFFICE_HOME: home,
    LETS_OFFICE_RUNTIME: opts.runtime || 'node',
    CLAUDE_PID: '4242',
  };
  delete env.LETS_OFFICE_EVENT;
  if (opts.env) Object.assign(env, opts.env);
  const args = event === undefined ? [HOOK] : [HOOK, event];
  const r = spawnSync(BASH, args, {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    env,
    encoding: 'utf8',
    timeout: 15000,
  });
  assert.equal(r.status, 0, `hook exited ${r.status}: ${r.stderr}`);
  return r;
}

function readRoster(home) {
  const text = fs.readFileSync(home + '/roster.js', 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(text, ctx);
  // JSON round-trip so arrays/objects come from this realm (vm objects fail deepStrictEqual).
  return { text, roster: JSON.parse(JSON.stringify(ctx.window.__LETS_OFFICE_ROSTER__)) };
}

function readState(home) {
  return JSON.parse(fs.readFileSync(home + '/state.json', 'utf8'));
}

function statusOf(home, sessionId) {
  const { roster } = readRoster(home);
  const s = roster.sessions.find((x) => x.sessionId === sessionId);
  return s ? s.status : undefined;
}

const FIELDS = ['createdAt', 'pid', 'project', 'sessionId', 'status', 'updatedAt'];
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Notification', 'Stop', 'SessionEnd'];

describe('hooks/hooks.json', () => {
  test('registers all seven events as command hooks pointing at office-hook.sh', () => {
    const cfg = JSON.parse(fs.readFileSync(HOOKS_JSON, 'utf8'));
    for (const ev of EVENTS) {
      assert.ok(Array.isArray(cfg.hooks[ev]) && cfg.hooks[ev].length > 0, `missing ${ev}`);
      for (const group of cfg.hooks[ev]) {
        for (const h of group.hooks) {
          assert.equal(h.type, 'command');
          assert.match(h.command, /^bash "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/office-hook\.sh" [A-Za-z]+$/);
          assert.ok(h.command.endsWith(' ' + ev), `${ev} command ends with event name`);
          assert.ok(h.timeout > 0 && h.timeout <= 10);
        }
      }
    }
    assert.equal(Object.keys(cfg.hooks).length, EVENTS.length);
    // SessionStart matcher covers every source Claude Code can send.
    const m = cfg.hooks.SessionStart[0].matcher;
    for (const src of ['startup', 'resume', 'clear', 'compact', 'fork']) assert.ok(m.split('|').includes(src), src);
  });

  test('the script file exists and is valid bash', () => {
    assert.ok(fs.existsSync(HOOK), 'office-hook.sh missing');
    const r = spawnSync(BASH, ['-n', HOOK], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });
});

for (const runtime of ['node', 'python']) {
  describe(`office-hook.sh [${runtime}]`, () => {
    before(() => {
      if (!runtimeAvailable(runtime)) {
        // Fall through: tests below return early via this flag.
        this.skip = true;
      }
    });

    const maybe = (fn) => async (t) => {
      if (runtime !== 'node' && !runtimeAvailable(runtime)) return t.skip(`${runtime} not installed`);
      return fn(t);
    };

    test('SessionStart creates an idle supervisor with only the allowed fields', maybe(() => {
      const home = newHome('start');
      runHook(home, 'SessionStart', {
        session_id: 'sess-1',
        cwd: 'C:\\Users\\someone\\Desktop\\Project\\demo-project-greybox\\',
        hook_event_name: 'SessionStart',
        source: 'startup',
      });
      const { roster } = readRoster(home);
      assert.equal(roster.version, 1);
      assert.ok(!Number.isNaN(Date.parse(roster.updatedAt)));
      assert.equal(roster.sessions.length, 1);
      const s = roster.sessions[0];
      assert.deepEqual(Object.keys(s).sort(), FIELDS);
      assert.equal(s.sessionId, 'sess-1');
      assert.equal(s.project, 'demo-project-greybox');
      assert.equal(s.status, 'idle');
      assert.equal(s.pid, 4242);
      assert.equal(s.createdAt, s.updatedAt);
      assert.ok(!Number.isNaN(Date.parse(s.createdAt)));
      // state.json mirrors the same whitelisted record.
      const state = readState(home);
      assert.deepEqual(state.sessions['sess-1'], s);
    }));

    test('project name handles POSIX paths, Chinese names, spaces and trailing slashes', maybe(() => {
      const home = newHome('proj');
      runHook(home, 'SessionStart', { session_id: 'a', cwd: '/home/u/方案培训/', hook_event_name: 'SessionStart' });
      runHook(home, 'SessionStart', { session_id: 'b', cwd: 'D:\\工作\\超級 專案\\\\', hook_event_name: 'SessionStart' });
      runHook(home, 'SessionStart', { session_id: 'c', cwd: '/', hook_event_name: 'SessionStart' });
      const { roster } = readRoster(home);
      const byId = Object.fromEntries(roster.sessions.map((s) => [s.sessionId, s]));
      assert.equal(byId.a.project, '方案培训');
      assert.equal(byId.b.project, '超級 專案');
      assert.equal(byId.c.project, '');
    }));

    test('prompt and tool content are never written to disk', maybe(() => {
      const home = newHome('privacy');
      const SECRET_PROMPT = 'TOP-SECRET-PROMPT-9f3a7c 我家的貓叫小咪';
      const SECRET_INPUT = 'TOP-SECRET-TOOL-INPUT-51bd2e';
      runHook(home, 'SessionStart', { session_id: 's', cwd: '/x/proj', hook_event_name: 'SessionStart' });
      runHook(home, 'UserPromptSubmit', {
        session_id: 's',
        cwd: '/x/proj',
        hook_event_name: 'UserPromptSubmit',
        prompt: SECRET_PROMPT,
      });
      runHook(home, 'PreToolUse', {
        session_id: 's',
        cwd: '/x/proj',
        hook_event_name: 'PreToolUse',
        tool_name: 'Bash',
        tool_input: { command: SECRET_INPUT },
        tool_use_id: 'toolu_1',
      });
      runHook(home, 'Notification', {
        session_id: 's',
        cwd: '/x/proj',
        hook_event_name: 'Notification',
        notification_type: 'permission_prompt',
        message: SECRET_INPUT,
        title: SECRET_PROMPT,
      });
      runHook(home, 'Stop', { session_id: 's', cwd: '/x/proj', hook_event_name: 'Stop', last_assistant_message: SECRET_PROMPT });
      for (const name of fs.readdirSync(home)) {
        const text = fs.readFileSync(path.join(home, name), 'utf8');
        assert.ok(!text.includes('TOP-SECRET'), `${name} leaked secret content`);
        assert.ok(!text.includes('小咪'), `${name} leaked prompt text`);
      }
      // Only the two documented files exist (no temp leftovers, no lock).
      assert.deepEqual(fs.readdirSync(home).sort(), ['roster.js', 'state.json']);
      const { roster } = readRoster(home);
      for (const s of roster.sessions) assert.deepEqual(Object.keys(s).sort(), FIELDS);
      for (const s of Object.values(readState(home).sessions)) assert.deepEqual(Object.keys(s).sort(), FIELDS);
    }));

    test('a prompt makes the session busy; PostToolUse returns it to working', maybe(() => {
      const home = newHome('flow');
      const base = { session_id: 's', cwd: '/x/proj', hook_event_name: '' };
      runHook(home, 'SessionStart', { ...base, hook_event_name: 'SessionStart' });
      assert.equal(statusOf(home, 's'), 'idle');
      runHook(home, 'UserPromptSubmit', { ...base, hook_event_name: 'UserPromptSubmit', prompt: 'hi' });
      assert.equal(statusOf(home, 's'), 'working');
      runHook(home, 'PreToolUse', { ...base, hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: {} });
      assert.equal(statusOf(home, 's'), 'working');
      runHook(home, 'Notification', { ...base, hook_event_name: 'Notification', notification_type: 'permission_prompt' });
      assert.equal(statusOf(home, 's'), 'waiting');
      runHook(home, 'PostToolUse', { ...base, hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: {} });
      assert.equal(statusOf(home, 's'), 'working');
      runHook(home, 'Stop', { ...base, hook_event_name: 'Stop' });
      assert.equal(statusOf(home, 's'), 'idle');
    }));

    test('AskUserQuestion is waiting; finishing any tool is working again', maybe(() => {
      const home = newHome('ask');
      const base = { session_id: 's', cwd: '/x/proj' };
      runHook(home, 'UserPromptSubmit', { ...base, hook_event_name: 'UserPromptSubmit', prompt: 'go' });
      runHook(home, 'PreToolUse', { ...base, hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: {} });
      assert.equal(statusOf(home, 's'), 'waiting');
      // Another PreToolUse (e.g. a different tool) means the user already answered.
      runHook(home, 'PreToolUse', { ...base, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {} });
      assert.equal(statusOf(home, 's'), 'working');
      // Ask again, then PostToolUse closes the question.
      runHook(home, 'PreToolUse', { ...base, hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: {} });
      assert.equal(statusOf(home, 's'), 'waiting');
      runHook(home, 'PostToolUse', { ...base, hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_input: {} });
      assert.equal(statusOf(home, 's'), 'working');
      // A permission prompt followed directly by PostToolUse also clears.
      runHook(home, 'Notification', { ...base, hook_event_name: 'Notification', notification_type: 'permission_prompt' });
      assert.equal(statusOf(home, 's'), 'waiting');
      runHook(home, 'PostToolUse', { ...base, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: {} });
      assert.equal(statusOf(home, 's'), 'working');
    }));

    test('only notifications that need the user count as waiting', maybe(() => {
      const needsUser = ['permission_prompt', 'elicitation_dialog', 'elicitation_url_dialog', 'agent_needs_input'];
      const ignored = [
        'idle_prompt',
        'auth_success',
        'auth_storage_failure',
        'elicitation_complete',
        'elicitation_response',
        'agent_completed',
        'quota_auto_resume',
        'quota_auto_resume_scheduled',
        'plugin_notification',
        'something_new',
      ];
      const home = newHome('notif');
      const base = { session_id: 's', cwd: '/x/proj' };
      runHook(home, 'UserPromptSubmit', { ...base, hook_event_name: 'UserPromptSubmit', prompt: 'go' });
      for (const t of ignored) {
        runHook(home, 'Notification', { ...base, hook_event_name: 'Notification', notification_type: t, message: 'Claude is waiting for your input' });
        assert.equal(statusOf(home, 's'), 'working', `notification "${t}" must be ignored`);
      }
      for (const t of needsUser) {
        runHook(home, 'PostToolUse', { ...base, hook_event_name: 'PostToolUse', tool_name: 'Read' });
        runHook(home, 'Notification', { ...base, hook_event_name: 'Notification', notification_type: t });
        assert.equal(statusOf(home, 's'), 'waiting', `notification "${t}" must mean waiting`);
      }
      // Ignored notifications leave an idle session idle too.
      runHook(home, 'Stop', { ...base, hook_event_name: 'Stop' });
      runHook(home, 'Notification', { ...base, hook_event_name: 'Notification', notification_type: 'idle_prompt', message: 'Claude is waiting for your input' });
      assert.equal(statusOf(home, 's'), 'idle');
    }));

    test('notifications for a session that never started still register as waiting', maybe(() => {
      const home = newHome('notif-new');
      runHook(home, 'Notification', { session_id: 'n1', cwd: '/x/app', hook_event_name: 'Notification', notification_type: 'permission_prompt' });
      assert.equal(statusOf(home, 'n1'), 'waiting');
      assert.equal(readRoster(home).roster.sessions[0].project, 'app');
    }));

    test('legacy notification payloads without notification_type fall back to the message', maybe(() => {
      const home = newHome('legacy');
      const base = { session_id: 's', cwd: '/x/proj', hook_event_name: 'Notification' };
      runHook(home, 'UserPromptSubmit', { session_id: 's', cwd: '/x/proj', hook_event_name: 'UserPromptSubmit', prompt: 'go' });
      runHook(home, 'Notification', { ...base, message: 'Claude needs your permission to use Bash' });
      assert.equal(statusOf(home, 's'), 'waiting');
      runHook(home, 'PostToolUse', { session_id: 's', cwd: '/x/proj', hook_event_name: 'PostToolUse', tool_name: 'Bash' });
      runHook(home, 'Notification', { ...base, message: 'Claude is waiting for your input' });
      assert.equal(statusOf(home, 's'), 'waiting');
      runHook(home, 'PostToolUse', { session_id: 's', cwd: '/x/proj', hook_event_name: 'PostToolUse', tool_name: 'Bash' });
      runHook(home, 'Notification', { ...base, message: 'Claude is idle' });
      assert.equal(statusOf(home, 's'), 'working');
      // An empty notification_type is treated the same as a missing one.
      runHook(home, 'Notification', { ...base, notification_type: '', message: 'Claude is waiting for your input' });
      assert.equal(statusOf(home, 's'), 'waiting');
      runHook(home, 'PostToolUse', { session_id: 's', cwd: '/x/proj', hook_event_name: 'PostToolUse', tool_name: 'Bash' });
      runHook(home, 'Notification', { ...base, notification_type: '', message: 'Claude is idle' });
      assert.equal(statusOf(home, 's'), 'working');
    }));

    test('SessionStart on resume/compact keeps the status; explicit event name in payload also works', maybe(() => {
      const home = newHome('resume');
      runHook(home, 'UserPromptSubmit', { session_id: 's', cwd: '/x/proj', hook_event_name: 'UserPromptSubmit', prompt: 'go' });
      assert.equal(statusOf(home, 's'), 'working');
      for (const source of ['resume', 'compact', 'clear', 'fork']) {
        runHook(home, 'SessionStart', { session_id: 's', cwd: '/x/proj', hook_event_name: 'SessionStart', source });
        assert.equal(statusOf(home, 's'), 'working', `SessionStart(${source}) kept status`);
      }
      // No $1 argument: the script falls back to hook_event_name from stdin.
      runHook(home, undefined, { session_id: 't', cwd: '/x/other', hook_event_name: 'UserPromptSubmit', prompt: 'x' });
      assert.equal(statusOf(home, 't'), 'working');
      // Known session resumed from idle stays idle rather than duplicating.
      runHook(home, 'Stop', { session_id: 't', cwd: '/x/other', hook_event_name: 'Stop' });
      runHook(home, 'SessionStart', { session_id: 't', cwd: '/x/other', hook_event_name: 'SessionStart', source: 'resume' });
      assert.equal(statusOf(home, 't'), 'idle');
      assert.equal(readRoster(home).roster.sessions.length, 2);
    }));

    test('SessionEnd removes the supervisor and leaves the others alone', maybe(() => {
      const home = newHome('end');
      runHook(home, 'SessionStart', { session_id: 'a', cwd: '/x/one', hook_event_name: 'SessionStart' });
      runHook(home, 'SessionStart', { session_id: 'b', cwd: '/x/two', hook_event_name: 'SessionStart' });
      runHook(home, 'UserPromptSubmit', { session_id: 'b', cwd: '/x/two', hook_event_name: 'UserPromptSubmit', prompt: 'x' });
      runHook(home, 'SessionEnd', { session_id: 'a', cwd: '/x/one', hook_event_name: 'SessionEnd', reason: 'exit' });
      const { roster } = readRoster(home);
      assert.deepEqual(roster.sessions.map((s) => s.sessionId), ['b']);
      assert.equal(statusOf(home, 'b'), 'working');
      assert.deepEqual(Object.keys(readState(home).sessions), ['b']);
      // Ending an unknown session is harmless.
      runHook(home, 'SessionEnd', { session_id: 'zzz', cwd: '/x/one', hook_event_name: 'SessionEnd' });
      assert.equal(readRoster(home).roster.sessions.length, 1);
    }));

    test('sessions keep creation order: the Nth opened session is the Nth supervisor', maybe(() => {
      const home = newHome('order');
      for (const [id, proj] of [['s1', '/p/alpha'], ['s2', '/p/beta'], ['s3', '/p/gamma']]) {
        runHook(home, 'SessionStart', { session_id: id, cwd: proj, hook_event_name: 'SessionStart' });
      }
      runHook(home, 'UserPromptSubmit', { session_id: 's1', cwd: '/p/alpha', hook_event_name: 'UserPromptSubmit', prompt: 'x' });
      runHook(home, 'Stop', { session_id: 's3', cwd: '/p/gamma', hook_event_name: 'Stop' });
      runHook(home, 'SessionEnd', { session_id: 's2', cwd: '/p/beta', hook_event_name: 'SessionEnd' });
      // Re-opening s2 later makes it the newest supervisor again.
      runHook(home, 'SessionStart', { session_id: 's2', cwd: '/p/beta', hook_event_name: 'SessionStart' });
      const { roster } = readRoster(home);
      assert.deepEqual(roster.sessions.map((s) => s.sessionId), ['s1', 's3', 's2']);
      assert.deepEqual(roster.sessions.map((s) => s.status), ['working', 'idle', 'idle']);
      assert.deepEqual(roster.sessions.map((s) => s.project), ['alpha', 'gamma', 'beta']);
    }));

    test('pid comes from the payload, then CLAUDE_PID, then the parent process', maybe(() => {
      const home = newHome('pid');
      runHook(home, 'SessionStart', { session_id: 'a', cwd: '/x/a', hook_event_name: 'SessionStart', pid: 777 });
      assert.equal(readRoster(home).roster.sessions[0].pid, 777);
      runHook(home, 'SessionStart', { session_id: 'b', cwd: '/x/b', hook_event_name: 'SessionStart' }, { env: { CLAUDE_PID: '' } });
      const pid = readRoster(home).roster.sessions.find((s) => s.sessionId === 'b').pid;
      assert.ok(Number.isInteger(pid) && pid > 0, `fallback pid should be the parent pid, got ${pid}`);
    }));

    test('malformed input never crashes and never corrupts the roster', maybe(() => {
      const home = newHome('bad');
      runHook(home, 'UserPromptSubmit', { session_id: 'ok', cwd: '/x/good', hook_event_name: 'UserPromptSubmit', prompt: 'x' });
      runHook(home, 'UserPromptSubmit', 'not json at all {{{');
      runHook(home, 'UserPromptSubmit', '');
      runHook(home, 'UserPromptSubmit', 'null');
      runHook(home, 'UserPromptSubmit', '[1,2,3]');
      runHook(home, 'UserPromptSubmit', { session_id: 12345, cwd: '/x/good' });
      runHook(home, 'UserPromptSubmit', { session_id: '', cwd: '/x/good' });
      runHook(home, 'BogusEvent', { session_id: 'ok', cwd: '/x/good' });
      runHook(home, 'PreToolUse', { session_id: 'ok', cwd: '/x/good', tool_name: { evil: true } });
      assert.equal(statusOf(home, 'ok'), 'working');
      assert.equal(readRoster(home).roster.sessions.length, 1);
      // Corrupt state.json is replaced by a fresh roster.
      fs.writeFileSync(home + '/state.json', '{ broken');
      runHook(home, 'SessionStart', { session_id: 'fresh', cwd: '/x/y', hook_event_name: 'SessionStart' });
      const { roster } = readRoster(home);
      assert.deepEqual(roster.sessions.map((s) => s.sessionId), ['fresh']);
    }));

    test('an unknown status in state.json is treated as idle', maybe(() => {
      const home = newHome('bogus-status');
      fs.mkdirSync(home, { recursive: true });
      const now = new Date().toISOString();
      fs.writeFileSync(
        home + '/state.json',
        JSON.stringify({
          version: 1,
          sessions: {
            x: { sessionId: 'x', project: 'p', status: 'hacked', pid: 1, createdAt: now, updatedAt: now, extra: 'drop me' },
          },
        })
      );
      runHook(home, 'SessionStart', { session_id: 'x', cwd: '/x/p', hook_event_name: 'SessionStart' });
      const { roster } = readRoster(home);
      assert.equal(roster.sessions[0].status, 'idle');
      assert.deepEqual(Object.keys(roster.sessions[0]).sort(), FIELDS);
    }));

    test('roster.js stays small: long fields are truncated', maybe(() => {
      const home = newHome('long');
      const longId = 'x'.repeat(400);
      runHook(home, 'SessionStart', { session_id: longId, cwd: '/x/' + 'p'.repeat(300), hook_event_name: 'SessionStart' });
      const s = readRoster(home).roster.sessions[0];
      assert.equal(s.sessionId.length, 128);
      assert.equal(s.project.length, 80);
    }));

    if (runtime === 'node') {
      test('parallel hooks do not lose sessions', maybe(async () => {
        const home = newHome('parallel');
        const env = { ...process.env, LETS_OFFICE_HOME: home, LETS_OFFICE_RUNTIME: 'node', CLAUDE_PID: '4242' };
        const jobs = [];
        for (let i = 0; i < 14; i++) {
          jobs.push(
            new Promise((resolve, reject) => {
              const child = spawn(BASH, [HOOK, 'SessionStart'], { env, stdio: ['pipe', 'ignore', 'ignore'] });
              child.on('error', reject);
              child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('exit ' + code))));
              child.stdin.end(JSON.stringify({ session_id: 'par-' + i, cwd: '/x/p' + i, hook_event_name: 'SessionStart' }));
            })
          );
        }
        await Promise.all(jobs);
        const { roster } = readRoster(home);
        assert.equal(roster.sessions.length, 14);
        assert.equal(new Set(roster.sessions.map((s) => s.sessionId)).size, 14);
        assert.ok(!fs.existsSync(home + '/.lock'), 'lock directory is released');
      }));
    }
  });
}

describe('office-hook.sh defaults', () => {
  test('exits 0 silently for an empty payload with no session id and writes nothing', () => {
    const home = newHome('empty');
    const r = spawnSync(BASH, [HOOK, 'SessionStart'], {
      input: '',
      env: { ...process.env, LETS_OFFICE_HOME: home, LETS_OFFICE_RUNTIME: 'node' },
      encoding: 'utf8',
      timeout: 15000,
    });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
    assert.ok(!fs.existsSync(home + '/roster.js'));
  });

  test('auto-detects a runtime when LETS_OFFICE_RUNTIME is unset', () => {
    const home = newHome('auto');
    const env = { ...process.env, LETS_OFFICE_HOME: home };
    delete env.LETS_OFFICE_RUNTIME;
    const r = spawnSync(BASH, [HOOK, 'SessionStart'], {
      input: JSON.stringify({ session_id: 'auto', cwd: '/x/auto', hook_event_name: 'SessionStart' }),
      env,
      encoding: 'utf8',
      timeout: 15000,
    });
    assert.equal(r.status, 0);
    assert.equal(statusOf(home, 'auto'), 'idle');
  });

  test('a stale lock directory left by a killed hook does not block updates', () => {
    const home = newHome('stale-lock');
    fs.mkdirSync(home + '/.lock', { recursive: true });
    const old = new Date(Date.now() - 60000);
    fs.utimesSync(home + '/.lock', old, old);
    const started = Date.now();
    runHook(home, 'UserPromptSubmit', { session_id: 'a', cwd: '/x/a', hook_event_name: 'UserPromptSubmit', prompt: 'x' });
    assert.equal(statusOf(home, 'a'), 'working');
    assert.ok(Date.now() - started < 8000, 'should not stall on the stale lock');
  });
});
