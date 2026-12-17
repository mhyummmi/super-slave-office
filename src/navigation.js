// Lightweight waypoint graph so supervisors walk around the fountain and through doors
// instead of ghosting through the reception counter or curved glass.
import { ROOM_DEFS, roomFrame } from './config.js';

class MinHeap {
  constructor() {
    this.a = [];
  }
  get size() {
    return this.a.length;
  }
  push(node, cost) {
    const a = this.a;
    a.push({ node, cost });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].cost <= a[i].cost) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].cost < a[m].cost) m = l;
        if (r < a.length && a[r].cost < a[m].cost) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

export class OfficeNav {
  constructor() {
    this.nodes = new Map();
    this.adj = new Map();
    this.publicSpots = [];
    this.lobbySpots = [];
    this._cache = new Map();
  }
  add(id, x, z, meta = {}) {
    this.nodes.set(id, { id, x, z, ...meta });
    this.adj.set(id, new Set());
    return this.nodes.get(id);
  }
  connect(a, b) {
    if (!this.nodes.has(a) || !this.nodes.has(b)) return;
    this.adj.get(a).add(b);
    this.adj.get(b).add(a);
  }
  nearest(x, z, allowed = null) {
    let best = null;
    let bestD = Infinity;
    for (const n of this.nodes.values()) {
      if (allowed && !allowed.includes(n.id)) continue;
      const dx = n.x - x;
      const dz = n.z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = n.id;
      }
    }
    return best;
  }
  path(startId, goalId) {
    if (startId === goalId) return [startId];
    if (!this.nodes.has(startId) || !this.nodes.has(goalId)) return null;
    const key = `${startId}>${goalId}`;
    if (this._cache.has(key)) return this._cache.get(key);
    const dist = new Map([[startId, 0]]);
    const prev = new Map();
    const heap = new MinHeap();
    heap.push(startId, 0);
    while (heap.size) {
      const { node, cost } = heap.pop();
      if (cost > (dist.get(node) ?? Infinity)) continue;
      if (node === goalId) break;
      for (const nb of this.adj.get(node)) {
        const a = this.nodes.get(node);
        const b = this.nodes.get(nb);
        const w = Math.hypot(a.x - b.x, a.z - b.z);
        const nc = cost + w;
        if (nc < (dist.get(nb) ?? Infinity)) {
          dist.set(nb, nc);
          prev.set(nb, node);
          heap.push(nb, nc);
        }
      }
    }
    if (!dist.has(goalId)) return null;
    const out = [];
    let cur = goalId;
    while (cur) {
      out.push(cur);
      if (cur === startId) break;
      cur = prev.get(cur);
    }
    out.reverse();
    this._cache.set(key, out);
    return out;
  }
}

export function buildNav(rooms) {
  const nav = new OfficeNav();
  const TAU = Math.PI * 2;
  const STEP = Math.PI / 6;

  // ring around the fountain
  for (let k = 0; k < 12; k++) {
    const a = k * STEP;
    nav.add(`R${k}`, Math.cos(a) * 5.25, Math.sin(a) * 5.25, { kind: 'ring' });
  }
  for (let k = 0; k < 12; k++) nav.connect(`R${k}`, `R${(k + 1) % 12}`);

  // door approach, inside-door, work spot and two side spots per room
  rooms.forEach((room, i) => {
    const f = room.frame;
    const aIdx = ((Math.round(f.def.angle / STEP) % 12) + 12) % 12;
    nav.add(`d${i}`, f.approach.x, f.approach.z, { kind: 'door', room: i });
    nav.connect(`d${i}`, `R${(aIdx + 11) % 12}`);
    nav.connect(`d${i}`, `R${aIdx}`);
    nav.connect(`d${i}`, `R${(aIdx + 1) % 12}`);

    nav.add(`in${i}`, f.inner.x, f.inner.z, { kind: 'inside', room: i });
    nav.add(`work${i}`, f.work.x, f.work.z, { kind: 'work', room: i });
    const sL = f.toWorld(-2.45, -5.5);
    const sR = f.toWorld(2.45, -5.5);
    nav.add(`sL${i}`, sL.x, sL.z, { kind: 'inside', room: i });
    nav.add(`sR${i}`, sR.x, sR.z, { kind: 'inside', room: i });

    nav.connect(`d${i}`, `in${i}`);
    nav.connect(`in${i}`, `work${i}`);
    nav.connect(`in${i}`, `sL${i}`);
    nav.connect(`in${i}`, `sR${i}`);
    nav.connect(`work${i}`, `sL${i}`);
    nav.connect(`work${i}`, `sR${i}`);
  });

  // lobby and entrance
  nav.add('E', 0, 26.55, { kind: 'lobby' });
  nav.add('F0', 0, 23.3, { kind: 'lobby' });
  nav.add('FL', -3.6, 23.3, { kind: 'lobby' });
  nav.add('FR', 3.6, 23.3, { kind: 'lobby' });
  nav.add('LFRONT', -6.5, 23.25, { kind: 'lobby' });
  nav.add('RFRONT', 6.5, 23.25, { kind: 'lobby' });
  nav.add('CR3', 5.02, 21.72, { kind: 'lobby' });
  nav.add('CR2', 4.95, 16.25, { kind: 'lobby' });
  nav.add('CL3', -5.02, 21.72, { kind: 'lobby' });
  nav.add('CL2', -4.95, 16.25, { kind: 'lobby' });
  nav.add('B0', 0, 14.25, { kind: 'lobby' });

  const edges = [
    ['R3', 'B0'],
    ['B0', 'CR2'],
    ['B0', 'CL2'],
    ['CR2', 'CR3'],
    ['CR3', 'FR'],
    ['FR', 'F0'],
    ['CL2', 'CL3'],
    ['CL3', 'FL'],
    ['FL', 'F0'],
    ['F0', 'E'],
    ['FL', 'LFRONT'],
    ['FR', 'RFRONT'],
    ['FL', 'FR'],
  ];
  edges.forEach(([a, b]) => nav.connect(a, b));

  nav.lobbySpots = ['E', 'F0', 'FL', 'FR', 'LFRONT', 'RFRONT'];
  nav.publicSpots = ['E', 'FL', 'FR', 'LFRONT', 'RFRONT', 'B0', 'R0', 'R2', 'R4', 'R6', 'R8', 'R10'];
  nav.introEnds = ['FL', 'F0', 'FR'];
  return nav;
}
