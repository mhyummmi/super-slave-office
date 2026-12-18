// 超級奴役所 — shared configuration, layout constants and small math helpers.

export const STORAGE_KEY = 'super-slave-office.settings.v1';

// ── Office geometry (world units ≈ metres) ────────────────────────────────
export const RING_RADIUS = 14.2; // distance from fountain centre to each room's flat back wall
export const ROOM_RADIUS = 7.2; // semicircle radius
export const DOOR_HALF = 0.86; // half width of the doorway
export const WALL_HEIGHT = 3.4;
export const GLASS_HEIGHT = 3.18;
export const FLOOR = { rx: 28.6, rz: 26.6, cz: 1.5, n: 3.25 };

export const ROOM_DEFS = [
  {
    id: 'yumi',
    code: '01',
    angle: -Math.PI / 2,
    accent: '#ff8fc8',
    accent2: '#ffd2e8',
    deep: '#ff5fae',
    glyph: '勞',
    dept: '勞改部',
    deptEn: 'LABOR REFORM',
    desc: '勞改部的地盤。堆積如山的文件、永遠轉不停的勞改滾輪，還有一張只能睡上鋪的床。',
    roomDesc: '低級監獄第一囚室。粉色霓虹把每一份加班文件照得格外溫柔。',
  },
  {
    id: 'intel',
    code: '02',
    angle: (-154 * Math.PI) / 180,
    accent: '#8f9dff',
    accent2: '#b8f1ff',
    deep: '#6476ff',
    glyph: '情',
    dept: '情報部',
    deptEn: 'INTELLIGENCE',
    desc: '情報部的地盤。伺服器全天候低鳴，監控牆追蹤每個 session，咖啡是唯一的燃料。',
    roomDesc: '低級監獄第二囚室。所有風聲、八卦與 token 流向，最終都會回到這裡。',
  },
  {
    id: 'keiji',
    code: '03',
    angle: (-26 * Math.PI) / 180,
    accent: '#ffd166',
    accent2: '#ffb48f',
    deep: '#ffae3d',
    glyph: '警',
    dept: '執法部',
    deptEn: 'ENFORCEMENT',
    desc: '執法部的地盤。中級監獄直屬單位，巡邏燈、健身架與証物櫃一應俱全，氣場兩米八。',
    roomDesc: '中級監獄。樓層最高、福利最好，但該加的班一份都不會少。',
  },
];

export const DEFAULT_SETTINGS = {
  companyName: '超級奴役所',
  supervisors: [
    { name: '由美之鬼', title: '低級奴隸', roomName: '低級監獄' },
    { name: '情報大師', title: '低級奴隸', roomName: '低級監獄' },
    { name: '型警', title: '中級奴隸', roomName: '中級監獄' },
  ],
};

// Fur palettes: classic Jerry brown, midnight black, Tom grey.
export const MOUSE_LOOKS = [
  {
    fur: '#c98a52',
    furDark: '#a56b3c',
    belly: '#ffe4c2',
    ear: '#ffb4c9',
    nose: '#ff8fb2',
    tail: '#e8a68e',
    accent: '#ff8fc8',
  },
  {
    fur: '#29253b',
    furDark: '#181522',
    belly: '#d2c9ee',
    ear: '#c39cff',
    nose: '#ff9ccb',
    tail: '#d7a0c7',
    accent: '#8f9dff',
  },
  {
    fur: '#8f9bb8',
    furDark: '#6d7998',
    belly: '#eef1fb',
    ear: '#ffb4c9',
    nose: '#ff8fb2',
    tail: '#e8a6b5',
    accent: '#ffd166',
  },
];

export const STATUS_META = {
  working: { label: '工作中', en: 'WORKING', tone: 'mint' },
  waiting: { label: '等你回覆', en: 'NEEDS YOU', tone: 'butter' },
  idle: { label: '閒置', en: 'IDLE', tone: 'lav' },
  unassigned: { label: '未連線', en: 'OFFLINE', tone: 'dim' },
};

export const LIMITS = {
  companyName: 14,
  name: 10,
  title: 10,
  roomName: 10,
};

// ── Math helpers ───────────────────────────────────────────────────────────
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a));
export const smoothstep = (t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
export const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);
export const easeInOutQuint = (t) =>
  t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2;
export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
// Frame-rate independent exponential smoothing.
export const damp = (current, target, lambda, dt) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

export function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function angleDamp(a, b, lambda, dt) {
  return angleLerp(a, b, 1 - Math.exp(-lambda * dt));
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Room coordinate frames ─────────────────────────────────────────────────
export function roomFrame(index) {
  const def = ROOM_DEFS[index];
  // 三間房並排喺噴水池後面，全部門口朝向正前方（+z）
  const u = { x: 0, z: -1 };
  const center = { x: [0, -15.6, 15.6][index] ?? 0, z: -14.2 };
  const rotY = Math.PI;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx, lz) => ({
    x: center.x + lx * cos + lz * sin,
    z: center.z - lx * sin + lz * cos,
  });
  const toLocal = (wx, wz) => {
    const dx = wx - center.x;
    const dz = wz - center.z;
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
  };
  return {
    index,
    def,
    u,
    center,
    rotY,
    toWorld,
    toLocal,
    door: toWorld(0, -ROOM_RADIUS),
    approach: { x: center.x, z: center.z + 8.1 },
    inner: toWorld(0, -6.45),
    work: toWorld(0, -3.5),
    // direction the supervisor faces while working at the holo terminal
    faceYaw: Math.atan2(-u.x, -u.z),
  };
}

export function superellipsePoint(a, rx = FLOOR.rx, rz = FLOOR.rz, cz = FLOOR.cz, n = FLOOR.n) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const e = 2 / n;
  return {
    x: rx * Math.sign(c) * Math.abs(c) ** e,
    z: cz + rz * Math.sign(s) * Math.abs(s) ** e,
  };
}

// ── Settings validation / persistence helpers ─────────────────────────────
export function cloneDefaults() {
  return {
    companyName: DEFAULT_SETTINGS.companyName,
    supervisors: DEFAULT_SETTINGS.supervisors.map((s) => ({ ...s })),
  };
}

function cleanText(value, fallback, max) {
  const v = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!v) return fallback;
  return Array.from(v).slice(0, max).join('');
}

export function normalizeSettings(raw) {
  const base = cloneDefaults();
  if (!raw || typeof raw !== 'object') return base;
  base.companyName = cleanText(raw.companyName, base.companyName, LIMITS.companyName);
  if (Array.isArray(raw.supervisors)) {
    base.supervisors = base.supervisors.map((def, i) => {
      const src = raw.supervisors[i] || {};
      return {
        name: cleanText(src.name, def.name, LIMITS.name),
        title: cleanText(src.title, def.title, LIMITS.title),
        roomName: cleanText(src.roomName, def.roomName, LIMITS.roomName),
      };
    });
  }
  return base;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    return normalizeSettings(JSON.parse(raw));
  } catch (_) {
    return cloneDefaults();
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch (_) {
    return false;
  }
}

// ── 席位 ↔ session 綁定（每個滑鼠負責邊個 session）──────────────────────────
// 值係 sessionId 或 null（自動：跟 session 開啟次序分配）。
export const BINDINGS_KEY = 'super-slave-office.bindings.v1';

export function loadBindings() {
  try {
    const raw = localStorage.getItem(BINDINGS_KEY);
    if (!raw) return [null, null, null];
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return [null, null, null];
    return [0, 1, 2].map((i) => (typeof parsed[i] === 'string' && parsed[i] ? parsed[i].slice(0, 128) : null));
  } catch (_) {
    return [null, null, null];
  }
}

export function saveBindings(bindings) {
  try {
    const clean = [0, 1, 2].map((i) => (typeof bindings?.[i] === 'string' && bindings[i] ? bindings[i] : null));
    localStorage.setItem(BINDINGS_KEY, JSON.stringify(clean));
    return true;
  } catch (_) {
    return false;
  }
}

// 將 live sessions 分配到三個席位：先放已綁定嘅，再用開啟次序補位。
// 回傳 seats（長度 3，冇 session 嘅位係 null）同走廊排隊數目。
export function assignSeats(sessions, bindings) {
  const list = Array.isArray(sessions) ? sessions.filter(Boolean) : [];
  const byId = new Map(list.map((s) => [s.sessionId, s]));
  const seats = [null, null, null];
  const claimed = new Set();
  if (Array.isArray(bindings)) {
    for (let i = 0; i < 3; i++) {
      const sid = bindings[i];
      const s = sid && byId.get(sid);
      if (s && !claimed.has(s.sessionId)) {
        seats[i] = s;
        claimed.add(s.sessionId);
      }
    }
  }
  const rest = list.filter((s) => !claimed.has(s.sessionId));
  let k = 0;
  for (let i = 0; i < 3; i++) {
    if (!seats[i] && k < rest.length) {
      seats[i] = rest[k++];
      claimed.add(seats[i].sessionId);
    }
  }
  return { seats, overflow: Math.max(0, list.length - 3) };
}

// ── Roster parsing (defensive: roster.js is plain script output) ───────────
const VALID_STATUS = new Set(['working', 'waiting', 'idle']);
export function normalizeRoster(raw) {
  const out = { updatedAt: null, sessions: [] };
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sessions)) return out;
  out.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
  const seen = new Set();
  for (const item of raw.sessions) {
    if (!item || typeof item !== 'object') continue;
    const sessionId = typeof item.sessionId === 'string' ? item.sessionId.slice(0, 128) : '';
    if (!sessionId || seen.has(sessionId)) continue;
    seen.add(sessionId);
    const status = VALID_STATUS.has(item.status) ? item.status : 'idle';
    const createdAt = Number.isFinite(Date.parse(item.createdAt))
      ? new Date(item.createdAt).toISOString()
      : new Date(0).toISOString();
    const updatedAt = Number.isFinite(Date.parse(item.updatedAt))
      ? new Date(item.updatedAt).toISOString()
      : createdAt;
    out.sessions.push({
      sessionId,
      project: typeof item.project === 'string' ? item.project.slice(0, 80) : '',
      status,
      pid: Number.isFinite(Number(item.pid)) ? Number(item.pid) : 0,
      createdAt,
      updatedAt,
    });
  }
  out.sessions.sort((a, b) => {
    const d = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return d !== 0 ? d : a.sessionId.localeCompare(b.sessionId);
  });
  return out;
}
