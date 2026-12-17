// Three Tom & Jerry–style mouse supervisors and their little office lives.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  MOUSE_LOOKS,
  ROOM_DEFS,
  angleDamp,
  angleLerp,
  damp,
  clamp,
} from './config.js';
import * as U from './three-utils.js';

const TAU = Math.PI * 2;
const PI = Math.PI;

function makeFurMaterial(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0.0,
    emissive: color,
    emissiveIntensity: 0.06,
    ...extra,
  });
}

function buildMouseModel(index, look) {
  const root = new THREE.Group();
  root.name = `mouse-${index}`;

  const furMat = makeFurMaterial(look.fur);
  const furDarkMat = makeFurMaterial(look.furDark);
  const bellyMat = makeFurMaterial(look.belly, { roughness: 0.74 });
  const earMat = makeFurMaterial(look.ear, { roughness: 0.7, emissive: look.ear, emissiveIntensity: 0.16 });
  const noseMat = new THREE.MeshStandardMaterial({ color: look.nose, roughness: 0.3, metalness: 0.05, emissive: look.nose, emissiveIntensity: 0.18 });
  const tailMat = makeFurMaterial(look.tail, { roughness: 0.62 });
  const clothMat = new THREE.MeshStandardMaterial({ color: look.accent, roughness: 0.55, emissive: look.accent, emissiveIntensity: 0.12 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x0b0918, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, roughness: 0.24, metalness: 0.85, emissive: 0xb06f1d, emissiveIntensity: 0.2 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1c2458, roughness: 0.45, metalness: 0.2 });
  const whiskerMat = new THREE.LineBasicMaterial({ color: index === 1 ? 0xd7cff5 : 0x4b3a63, transparent: true, opacity: 0.6 });
  const pawMat = makeFurMaterial(look.ear, { roughness: 0.75 });

  const upper = new THREE.Group();
  root.add(upper);

  // torso
  const torso = U.sphere(upper, 0.5, furMat, 0, 0.98, 0, { scale: [0.94, 1.22, 0.86], ws: 32, hs: 24 });
  torso.castShadow = true;
  U.sphere(upper, 0.38, bellyMat, 0, 0.94, 0.29, { scale: [0.84, 1.06, 0.56], ws: 24, hs: 18 });
  // tiny chest badge for the stylish officer
  if (index === 2) {
    const badge = U.addMesh(upper, new THREE.CircleGeometry(0.075, 20), goldMat, -0.25, 1.12, 0.47, { ry: -0.22, rx: 0.06, cast: false });
    badge.scale.set(1, 1, 1);
  }

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0.02);
  upper.add(head);
  const headMesh = U.sphere(head, 0.48, furMat, 0, 0, 0, { scale: [1.08, 0.95, 0.96], ws: 32, hs: 24 });
  headMesh.castShadow = true;
  U.sphere(head, 0.25, furMat, -0.29, -0.11, 0.22, { scale: [1, 0.82, 0.72], ws: 20, hs: 14 });
  U.sphere(head, 0.25, furMat, 0.29, -0.11, 0.22, { scale: [1, 0.82, 0.72], ws: 20, hs: 14 });
  // muzzle
  U.sphere(head, 0.27, bellyMat, 0, -0.11, 0.4, { scale: [1.06, 0.78, 0.82], ws: 24, hs: 16 });
  U.sphere(head, 0.095, noseMat, 0, -0.035, 0.665, { scale: [1.12, 0.86, 0.9], ws: 18, hs: 12 });
  // cheeks
  const cheekMat = new THREE.MeshBasicMaterial({ color: look.ear, transparent: true, opacity: 0.42, depthWrite: false });
  for (const sx of [-1, 1]) U.sphere(head, 0.095, cheekMat, sx * 0.35, -0.13, 0.33, { scale: [1, 0.62, 0.3], ws: 14, hs: 10, cast: false });
  // eyes
  const eyeL = U.sphere(head, 0.098, eyeMat, -0.2, 0.1, 0.4, { scale: [0.86, 1.06, 0.72], ws: 20, hs: 14, cast: false });
  const eyeR = U.sphere(head, 0.098, eyeMat, 0.2, 0.1, 0.4, { scale: [0.86, 1.06, 0.72], ws: 20, hs: 14, cast: false });
  U.sphere(head, 0.032, whiteMat, -0.175, 0.135, 0.468, { ws: 12, hs: 8, cast: false });
  U.sphere(head, 0.032, whiteMat, 0.225, 0.135, 0.468, { ws: 12, hs: 8, cast: false });
  // little brows
  for (const sx of [-1, 1]) {
    const brow = U.capsule(head, 0.018, 0.11, furDarkMat, sx * 0.2, 0.225, 0.42, { rz: PI / 2 - sx * 0.15, rx: -0.1, cast: false });
    brow.scale.z = 0.6;
  }
  // buck teeth
  U.rbox(head, 0.068, 0.105, 0.04, 0.015, whiteMat, -0.037, -0.225, 0.6, { seg: 2, cast: false });
  U.rbox(head, 0.068, 0.105, 0.04, 0.015, whiteMat, 0.037, -0.225, 0.6, { seg: 2, cast: false });
  // whiskers
  const whiskerGeo = new THREE.BufferGeometry();
  const wp = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const yEnd = -0.06 + (k - 1) * 0.085;
      wp.push(sx * 0.28, -0.1, 0.52, sx * (0.72 + (k === 1 ? 0.04 : 0)), yEnd, 0.44 + (k - 1) * 0.02);
    }
  }
  whiskerGeo.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  head.add(new THREE.LineSegments(whiskerGeo, whiskerMat));

  // ears
  const earL = new THREE.Group();
  earL.position.set(-0.36, 0.34, 0.0);
  head.add(earL);
  U.sphere(earL, 0.35, furMat, -0.17, 0.15, 0, { scale: [1, 1.02, 0.3], ws: 24, hs: 18 });
  U.sphere(earL, 0.235, earMat, -0.17, 0.15, 0.06, { scale: [1, 1.02, 0.24], ws: 20, hs: 14, cast: false });
  const earR = new THREE.Group();
  earR.position.set(0.36, 0.34, 0.0);
  head.add(earR);
  U.sphere(earR, 0.35, furMat, 0.17, 0.15, 0, { scale: [1, 1.02, 0.3], ws: 24, hs: 18 });
  U.sphere(earR, 0.235, earMat, 0.17, 0.15, 0.06, { scale: [1, 1.02, 0.24], ws: 20, hs: 14, cast: false });

  // accessories
  if (index === 0) {
    // pink bow
    const bow = new THREE.Group();
    bow.position.set(0.5, 0.56, 0.16);
    bow.rotation.z = -0.3;
    bow.rotation.y = 0.3;
    head.add(bow);
    U.sphere(bow, 0.15, clothMat, -0.15, 0, 0, { scale: [1, 0.72, 0.42], ws: 16, hs: 12 });
    U.sphere(bow, 0.15, clothMat, 0.15, 0, 0, { scale: [1, 0.72, 0.42], ws: 16, hs: 12 });
    U.sphere(bow, 0.075, bellyMat, 0, 0, 0.03, { ws: 14, hs: 10 });
  } else if (index === 1) {
    // round intel glasses
    for (const sx of [-1, 1]) {
      U.torus(head, 0.158, 0.022, goldMat, sx * 0.2, 0.1, 0.505, { ts: 32, rs: 8, cast: false });
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.15, 28),
        new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
      );
      lens.position.set(sx * 0.2, 0.1, 0.5);
      head.add(lens);
      // temple arm
      U.cylinder(head, 0.016, 0.016, 0.42, goldMat, sx * 0.37, 0.11, 0.3, { rx: 0.1, ry: sx * 0.62, seg: 6, cast: false });
    }
    U.box(head, 0.095, 0.028, 0.03, goldMat, 0, 0.11, 0.51, { cast: false });
    // tiny antenna headset
    U.cylinder(head, 0.022, 0.022, 0.22, goldMat, -0.47, 0.2, 0.05, { rz: 0.35, seg: 8, cast: false });
    U.sphere(head, 0.05, U.neonMaterial('#8fe6ff', 1.8), -0.52, 0.32, 0.05, { ws: 12, hs: 8, cast: false });
  } else {
    // little officer cap
    const cap = new THREE.Group();
    cap.position.set(0, 0.44, 0.04);
    cap.rotation.x = -0.1;
    head.add(cap);
    U.cylinder(cap, 0.27, 0.31, 0.2, navyMat, 0, 0.1, 0, { seg: 28 });
    U.cylinder(cap, 0.3, 0.3, 0.055, navyMat, 0, 0.015, 0.03, { seg: 28 });
    U.addMesh(cap, new THREE.CylinderGeometry(0.32, 0.32, 0.035, 28, 1, false, PI * 0.5, PI), navyMat, 0, 0.0, 0.12, { scale: [1, 1, 0.9], cast: false });
    U.torus(cap, 0.285, 0.028, goldMat, 0, 0.045, 0, { rx: PI / 2, ts: 36, rs: 8, cast: false });
    // badge
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), goldMat);
    badge.position.set(0, 0.12, 0.3);
    cap.add(badge);
    // top plate
    U.cylinder(cap, 0.3, 0.27, 0.04, navyMat, 0, 0.215, 0, { seg: 28 });
  }

  // arms
  const armL = new THREE.Group();
  armL.position.set(-0.5, 1.24, 0.04);
  upper.add(armL);
  U.capsule(armL, 0.1, 0.3, furMat, 0, -0.24, 0, { ws: 16, hs: 10 });
  U.sphere(armL, 0.13, bellyMat, 0, -0.5, 0.02, { ws: 18, hs: 12 });
  const armR = new THREE.Group();
  armR.position.set(0.5, 1.24, 0.04);
  upper.add(armR);
  U.capsule(armR, 0.1, 0.3, furMat, 0, -0.24, 0, { ws: 16, hs: 10 });
  U.sphere(armR, 0.13, bellyMat, 0, -0.5, 0.02, { ws: 18, hs: 12 });

  // legs
  const legL = new THREE.Group();
  legL.position.set(-0.24, 0.5, 0.0);
  root.add(legL);
  U.capsule(legL, 0.13, 0.2, furMat, 0, -0.2, 0, { ws: 16, hs: 10 });
  U.sphere(legL, 0.17, pawMat, 0, -0.43, 0.11, { scale: [0.74, 0.42, 1.32], ws: 18, hs: 12 });
  const legR = new THREE.Group();
  legR.position.set(0.24, 0.5, 0.0);
  root.add(legR);
  U.capsule(legR, 0.13, 0.2, furMat, 0, -0.2, 0, { ws: 16, hs: 10 });
  U.sphere(legR, 0.17, pawMat, 0, -0.43, 0.11, { scale: [0.74, 0.42, 1.32], ws: 18, hs: 12 });

  // tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.72, -0.4);
  upper.add(tail);
  const tailCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.14, -0.42),
      new THREE.Vector3(0.24, -0.4, -0.82),
      new THREE.Vector3(0.52, -0.3, -1.1),
      new THREE.Vector3(0.72, 0.0, -1.27),
    ],
    false,
    'centripetal'
  );
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.055, 8, false), tailMat);
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  U.sphere(tail, 0.06, tailMat, 0.72, 0.0, -1.27, { ws: 10, hs: 8 });
  // taper illusion: a thinner second segment near the tip is omitted for simplicity

  root.scale.setScalar(1.08);
  U.setShadow(root, true, false);
  // undo shadow flags for tiny bits that don't need it? keep all for cohesion.

  return { root, upper, head, earL, earR, armL, armR, legL, legR, tail, eyeL, eyeR, tailMat };
}

export class MouseActor {
  constructor(index, { scene, nav, rooms, crew }) {
    this.index = index;
    this.look = MOUSE_LOOKS[index];
    this.accent = ROOM_DEFS[index].accent;
    this.scene = scene;
    this.nav = nav;
    this.rooms = rooms;
    this.crew = crew;
    this.frame = rooms[index].frame;
    this.name = '';
    this.title = '';

    this.parts = buildMouseModel(index, this.look);
    this.root = this.parts.root;
    scene.add(this.root);

    // clickable hit volume
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 3.2, 12),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, transparent: true, opacity: 0 })
    );
    hit.position.y = 1.6;
    hit.renderOrder = -10;
    hit.userData = { type: 'character', index };
    this.root.add(hit);
    this.hitMesh = hit;

    // CSS2D nameplate
    const el = document.createElement('div');
    el.className = 'nameplate';
    el.dataset.status = 'unassigned';
    el.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('div');
    inner.className = 'np-inner';
    const titleEl = document.createElement('span');
    titleEl.className = 'np-title';
    const nameEl = document.createElement('span');
    nameEl.className = 'np-name';
    inner.append(titleEl, nameEl);
    el.append(inner);
    this.el = el;
    this.titleEl = titleEl;
    this.nameEl = nameEl;
    this.labelObj = new CSS2DObject(el);
    this.labelObj.position.set(0, 3.18, 0);
    this.root.add(this.labelObj);

    // state
    this.pos = { x: 0, z: 30.2 };
    this.yaw = PI;
    this.atNode = null;
    this.path = [];
    this.phase = 'idle-pause';
    this.status = 'unassigned';
    this.desiredStatus = 'unassigned';
    this.idleDest = null;
    this.pauseTimer = 1.5;
    this.stepPhase = 0;
    this.introDelay = 0;
    this.speed = 1.15;
    this.destX = 0;
    this.destZ = 0;
    this.moving = false;
    this.waitT = 0;
    this.rand = (index + 1) * 0.37;
    this.blinkPhase = index * 2.17;
    this.currentSpeed = 0;

    // pose smoothed values
    this.pose = {
      lean: 0,
      headX: 0,
      headY: 0,
      earL: 0.12,
      earR: -0.12,
      armLX: 0,
      armRX: 0,
      armLZ: -0.2,
      armRZ: 0.2,
      legL: 0,
      legR: 0,
      tailX: 0.15,
      tailY: 0,
      bob: 0,
      upperY: 0,
    };
  }

  setIdentity({ name, title, accent }) {
    this.name = name;
    this.title = title;
    this.accent = accent || this.accent;
    this.titleEl.textContent = title;
    this.nameEl.textContent = name;
    this.el.style.setProperty('--np-accent', this.accent);
  }

  snapTo(x, z, yaw = PI) {
    this.pos.x = x;
    this.pos.z = z;
    this.yaw = yaw;
    this.path = [];
    this.moving = false;
    this.applyTransform();
  }

  applyTransform() {
    this.root.position.set(this.pos.x, 0.035, this.pos.z);
    this.root.rotation.y = this.yaw;
  }

  setDesiredStatus(status) {
    this.desiredStatus = status;
    if (!this.crew.introActive) this.applyStatus(status);
  }

  applyLabel() {
    this.el.dataset.status = this.status;
  }

  applyStatus(status, force = false) {
    if (!force && status === this.status) {
      this.applyLabel();
      return;
    }
    this.status = status;
    this.applyLabel();
    if (this.crew.introActive) return;
    if (status === 'working') {
      if (this.phase === 'work') return;
      this.leaveWork();
      const target = `work${this.index}`;
      if (this.atNode === target && this.path.length === 0) {
        this.beginWork();
        return;
      }
      if (!this.planPathTo(target, 3.6, 'working-walk')) {
        this.teleportToNode(target);
        this.beginWork();
      }
    } else if (status === 'waiting') {
      if (this.phase === 'waiting' && this.path.length === 0) return;
      this.leaveWork();
      this.path = [];
      this.moving = false;
      this.phase = 'waiting';
      this.waitT = 0;
      this.idleDest = null;
    } else {
      // idle or unassigned: keep wandering if already wandering
      if (this.phase === 'idle-walk' || this.phase === 'idle-pause') return;
      this.leaveWork();
      this.path = [];
      this.moving = false;
      this.phase = 'idle-pause';
      this.pauseTimer = 0.8 + Math.random() * 1.6;
      this.idleDest = null;
    }
  }

  leaveWork() {
    this.rooms[this.index].workHolo.visible = false;
  }

  beginWork() {
    const node = this.nav.nodes.get(`work${this.index}`);
    this.pos.x = node.x;
    this.pos.z = node.z;
    this.atNode = `work${this.index}`;
    this.path = [];
    this.phase = 'work';
    this.idleDest = null;
    this.rooms[this.index].workHolo.visible = true;
  }

  teleportToNode(id) {
    const n = this.nav.nodes.get(id);
    if (!n) return;
    this.pos.x = n.x;
    this.pos.z = n.z;
    this.atNode = id;
    this.path = [];
  }

  planPathTo(goalId, speed, phase) {
    const startId = this.atNode && this.nav.nodes.has(this.atNode) ? this.atNode : this.nav.nearest(this.pos.x, this.pos.z, this.nav.lobbySpots);
    const ids = this.nav.path(startId, goalId);
    if (!ids) return false;
    const pts = [];
    const start = this.nav.nodes.get(startId);
    if (Math.hypot(this.pos.x - start.x, this.pos.z - start.z) > 0.12) {
      pts.push({ x: start.x, z: start.z, nodeId: startId });
    }
    for (let i = 1; i < ids.length; i++) {
      const n = this.nav.nodes.get(ids[i]);
      pts.push({ x: n.x, z: n.z, nodeId: ids[i] });
    }
    if (pts.length === 0) {
      // already standing on the destination node
      this.atNode = goalId;
      this.path = [];
      this.phase = phase === 'working-walk' ? 'working-arrive' : 'idle-pause';
      this.speed = speed;
      this.handleArrival(phase);
      return true;
    }
    this.path = pts;
    this.speed = speed;
    this.phase = phase;
    this.idleDest = phase === 'idle-walk' ? goalId : null;
    this.moving = true;
    return true;
  }

  scheduleIdlePause(min = 2.2, max = 5.5) {
    this.phase = 'idle-pause';
    this.pauseTimer = min + Math.random() * (max - min);
    this.idleDest = null;
  }

  pickIdleDestination() {
    if (this.crew.reducedMotion) {
      // No strolling when reduced motion is requested: stay where you are.
      this.scheduleIdlePause(9999, 9999);
      return;
    }
    const own = [`sL${this.index}`, `sR${this.index}`, `work${this.index}`];
    const pool = [...this.nav.publicSpots, ...own];
    const reserved = this.crew.reservedFor(this.index);
    const candidates = pool.filter((id) => {
      if (reserved.has(id)) return false;
      if (id === this.atNode) return false;
      const n = this.nav.nodes.get(id);
      if (!n) return false;
      for (const other of this.crew.mice) {
        if (other === this) continue;
        if (Math.hypot(other.pos.x - n.x, other.pos.z - n.z) < 1.5) return false;
      }
      return true;
    });
    if (!candidates.length) {
      this.scheduleIdlePause(1.2, 2.2);
      return;
    }
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (!this.planPathTo(pick, 1.15, 'idle-walk')) {
      this.scheduleIdlePause(1.0, 2.0);
    }
  }

  startIntro() {
    const dx = [-2.35, 0, 2.35][this.index];
    this.phase = 'intro';
    this.introDelay = [0.4, 0.15, 0.62][this.index];
    this.speed = 1.32;
    this.status = this.desiredStatus;
    this.applyLabel();
    const ends = this.nav.introEnds;
    const endNode = this.nav.nodes.get(ends[this.index]);
    this.path = [
      { x: dx, z: 27.55, nodeId: null },
      { x: dx * 0.9, z: 25.25, nodeId: null },
      { x: endNode.x, z: endNode.z, nodeId: ends[this.index] },
    ];
    this.atNode = null;
    this.idleDest = null;
  }

  placeAtIntroEnd() {
    const id = this.nav.introEnds[this.index];
    const n = this.nav.nodes.get(id);
    this.snapTo(n.x, n.z, PI);
    this.atNode = id;
    this.phase = 'idle-pause';
    this.pauseTimer = 1.2 + this.index * 0.5;
    this.idleDest = null;
  }

  handleArrival(fromPhase) {
    if (fromPhase === 'working-walk') {
      this.phase = 'work';
      this.beginWork();
    } else if (fromPhase === 'idle-walk') {
      this.phase = 'idle-pause';
      this.pauseTimer = 2.4 + Math.random() * 3.4;
    } else if (fromPhase === 'intro') {
      this.phase = 'intro-arrived';
    }
  }

  update(dt, t) {
    const crew = this.crew;
    this.moving = false;
    this.currentSpeed = 0;

    if (this.phase === 'intro' && this.introDelay > 0) {
      this.introDelay -= dt;
      this.animate(dt, t);
      this.applyTransform();
      return;
    }

    if (this.path.length > 0) {
      if (crew.reducedMotion) {
        // Reduced motion: no traversal animation, just arrive.
        const last = this.path[this.path.length - 1];
        this.pos.x = last.x;
        this.pos.z = last.z;
        if (last.nodeId) this.atNode = last.nodeId;
        this.path = [];
        const was = this.phase;
        this.handleArrival(was);
      } else {
        const target = this.path[0];
        let dx = target.x - this.pos.x;
        let dz = target.z - this.pos.z;
        let dist = Math.hypot(dx, dz);
        if (dist < 0.055) {
          this.pos.x = target.x;
          this.pos.z = target.z;
          if (target.nodeId) this.atNode = target.nodeId;
          this.path.shift();
          if (this.path.length === 0) {
            const was = this.phase;
            this.handleArrival(was);
          }
        } else {
          const step = Math.min(this.speed * dt, dist);
          // smooth steering near the final few centimetres
          this.pos.x += (dx / dist) * step;
          this.pos.z += (dz / dist) * step;
          const targetYaw = Math.atan2(dx, dz);
          this.yaw = angleDamp(this.yaw, targetYaw, 9, dt);
          this.moving = true;
          this.currentSpeed = this.speed;
          const stride = this.phase === 'working-walk' ? 6.1 : this.phase === 'intro' ? 6.0 : 7.4;
          this.stepPhase += step * stride;
        }
      }
    }

    if (this.phase === 'work') {
      const targetYaw = this.frame.faceYaw;
      this.yaw = angleDamp(this.yaw, targetYaw, 7, dt);
      this.moving = false;
    }
    if (this.phase === 'waiting') {
      this.waitT += dt;
    }
    if (this.phase === 'idle-pause') {
      const lookAround = this.idleDest === null;
      if (lookAround) {
        this.pauseTimer -= dt;
        if (this.pauseTimer <= 0) this.pickIdleDestination();
      }
    }

    this.animate(dt, t);
    this.applyTransform();
  }

  animate(dt, t) {
    const p = this.pose;
    const phase = this.phase;
    const moving = this.moving && !this.crew.reducedMotion;
    const tv = this.crew.reducedMotion ? 0 : t;
    const idx = this.index;

    let target = {
      lean: 0.02,
      headX: 0,
      headY: 0,
      earL: 0.12,
      earR: -0.12,
      armLX: 0,
      armRX: 0,
      armLZ: -0.2,
      armRZ: 0.2,
      tailX: 0.15,
      tailY: Math.sin(tv * 1.4 + idx) * 0.28,
      bob: 0,
      upperY: 0,
    };
    let lambda = 10;
    let swing = 0;

    if (phase === 'intro') {
      target.lean = 0.26;
      target.headX = 0.52;
      target.headY = Math.sin(tv * 0.7 + idx * 1.9) * 0.1;
      target.earL = 0.74;
      target.earR = -0.74;
      target.armLX = 0.08;
      target.armRX = 0.08;
      target.armLZ = -0.05;
      target.armRZ = 0.05;
      target.tailX = -0.3;
      target.tailY = Math.sin(tv * 1.0 + idx) * 0.14;
      target.upperY = -0.02;
      swing = moving ? 0.34 : 0;
      lambda = 6;
    } else if (phase === 'working-walk') {
      target.lean = 0.2;
      target.headX = -0.08;
      target.earL = 0.32;
      target.earR = -0.32;
      target.tailX = 0.55;
      target.tailY = Math.sin(tv * 9 + idx) * 0.35;
      target.bob = moving ? Math.abs(Math.sin(this.stepPhase)) * 0.09 : 0;
      swing = moving ? 0.95 : 0;
      lambda = 12;
    } else if (phase === 'work') {
      const typing = Math.sin(tv * 9.5 + idx * 2.1);
      target.lean = 0.09;
      target.headX = 0.22;
      target.headY = Math.sin(tv * 0.7 + idx) * 0.06;
      target.earL = 0.06;
      target.earR = -0.06;
      target.armLX = -1.04 + typing * 0.2;
      target.armRX = -1.04 - typing * 0.2;
      target.armLZ = 0.14;
      target.armRZ = -0.14;
      target.tailX = 0.2;
      target.tailY = Math.sin(tv * 2.2 + idx) * 0.4;
      target.bob = Math.sin(tv * 9.5 + idx) * 0.012;
      lambda = 14;
    } else if (phase === 'waiting') {
      target.lean = -0.03;
      target.headX = -0.14;
      target.headY = Math.sin(tv * 0.9 + idx) * 0.16;
      target.earL = 0.0;
      target.earR = 0.0;
      target.armLX = -0.5;
      target.armRX = -0.5;
      target.armLZ = 0.24;
      target.armRZ = -0.24;
      target.tailX = 0.35;
      target.tailY = Math.sin(tv * 7.5 + idx) * 0.55;
      target.bob = Math.sin(tv * 4.6 + idx) * 0.028;
      lambda = 12;
    } else if (phase === 'idle-walk') {
      target.lean = 0.05;
      target.headX = 0.02;
      target.headY = Math.sin(tv * 1.2 + idx) * 0.1;
      target.earL = 0.14;
      target.earR = -0.14;
      target.tailX = 0.26;
      target.tailY = Math.sin(tv * 4.5 + idx) * 0.42;
      target.bob = moving ? Math.abs(Math.sin(this.stepPhase)) * 0.055 : 0;
      swing = moving ? 0.62 : 0;
      lambda = 10;
    } else {
      // idle-pause / intro-arrived
      const pause = phase === 'intro-arrived';
      target.lean = pause ? 0.16 : 0.02;
      target.headX = pause ? 0.32 : Math.sin(tv * 0.4 + idx * 1.3) * 0.045;
      target.headY = pause ? 0 : Math.sin(tv * 0.58 + idx * 2.2) * 0.46;
      target.earL = pause ? 0.55 : 0.1;
      target.earR = pause ? -0.55 : -0.1;
      target.tailX = 0.16;
      target.tailY = Math.sin(tv * 1.6 + idx) * 0.32;
      target.bob = pause ? 0 : Math.sin(tv * 1.7 + idx) * 0.012;
      lambda = 7;
    }

    // Smooth body pose
    for (const k of ['lean', 'headX', 'headY', 'earL', 'earR', 'armLZ', 'armRZ', 'tailX']) {
      p[k] = damp(p[k], target[k], lambda, dt);
    }
    p.tailY = damp(p.tailY, target.tailY, 8, dt);
    p.bob = damp(p.bob, target.bob, 14, dt);
    p.upperY = damp(p.upperY, target.upperY, 8, dt);

    // limbs: either swing with the walk cycle or ease to the status pose
    if (swing > 0) {
      const s = Math.sin(this.stepPhase);
      p.legL = s * swing * 0.72;
      p.legR = -s * swing * 0.72;
      p.armLX = -s * swing * 0.9 + target.armLX * 0.6;
      p.armRX = s * swing * 0.9 + target.armRX * 0.6;
      // working walk leans into the stride; arms need extra pump
      if (phase === 'working-walk') {
        p.armLX = -s * 0.95;
        p.armRX = s * 0.95;
        p.armLZ = -0.16;
        p.armRZ = 0.16;
      }
    } else {
      p.armLX = damp(p.armLX, target.armLX, lambda, dt);
      p.armRX = damp(p.armRX, target.armRX, lambda, dt);
      p.legL = damp(p.legL, 0, 10, dt);
      p.legR = damp(p.legR, 0, 10, dt);
      if (phase === 'work' || phase === 'waiting') {
        p.armLX = target.armLX;
        p.armRX = target.armRX;
      }
    }

    const { upper, head, earL, earR, armL, armR, legL, legR, tail, eyeL, eyeR } = this.parts;
    upper.rotation.x = p.lean;
    upper.position.y = p.upperY + p.bob;
    head.rotation.x = p.headX;
    head.rotation.y = p.headY;
    earL.rotation.z = p.earL;
    earR.rotation.z = p.earR;
    armL.rotation.x = p.armLX;
    armR.rotation.x = p.armRX;
    armL.rotation.z = p.armLZ;
    armR.rotation.z = p.armRZ;
    legL.rotation.x = p.legL;
    legR.rotation.x = p.legR;
    tail.rotation.x = p.tailX;
    tail.rotation.y = p.tailY;

    // blink
    let blink = 1;
    if (!this.crew.reducedMotion) {
      const cyc = (tv * 0.62 + this.blinkPhase) % 3.4;
      if (cyc < 0.13) blink = 0.12;
    }
    eyeL.scale.y = 1.06 * blink;
    eyeR.scale.y = 1.06 * blink;
  }

  updateLabelScale(camera, minScale = 0.8) {
    const dist = camera.position.distanceTo(this.root.position);
    const s = clamp(52 / Math.max(dist, 8), minScale, 1.22);
    if (Math.abs(s - (this._labelScale || 0)) > 0.01) {
      this._labelScale = s;
      this.el.style.setProperty('--label-scale', s.toFixed(3));
    }
  }
}

export class OfficeCrew {
  constructor({ scene, nav, rooms, reducedMotion = false }) {
    this.scene = scene;
    this.nav = nav;
    this.rooms = rooms;
    this.reducedMotion = reducedMotion;
    this.introActive = true;
    this.mice = [];
    for (let i = 0; i < 3; i++) {
      const m = new MouseActor(i, { scene, nav, rooms, crew: this });
      this.mice.push(m);
    }
    this.hitMeshes = this.mice.map((m) => m.hitMesh);
    this.startPositions = [
      [-2.35, 30.15],
      [0, 30.15],
      [2.35, 30.15],
    ];
    this.resetToEntrance();
  }

  resetToEntrance() {
    this.introActive = true;
    this.mice.forEach((m, i) => {
      const [x, z] = this.startPositions[i];
      m.snapTo(x, z, PI);
      m.phase = 'intro';
      m.atNode = null;
      m.status = m.desiredStatus;
      m.applyLabel();
    });
  }

  startIntro() {
    this.resetToEntrance();
    for (const m of this.mice) m.startIntro();
  }

  finishIntroNow() {
    this.introActive = false;
    for (const m of this.mice) {
      if (m.phase === 'intro' || m.phase === 'intro-arrived') {
        m.placeAtIntroEnd();
      }
    }
    for (const m of this.mice) {
      m.phase = 'idle-pause';
      m.pauseTimer = 1.0 + Math.random() * 2.0;
      m.idleDest = null;
      m.status = m.desiredStatus;
      m.applyLabel();
      m.applyStatus(m.desiredStatus, true);
    }
  }

  skipIntro() {
    if (!this.introActive) return;
    for (const m of this.mice) m.placeAtIntroEnd();
    this.finishIntroNow();
  }

  applyRoster(sessions) {
    this.mice.forEach((m, i) => {
      const s = sessions && sessions[i];
      const status = s && s.status ? s.status : 'unassigned';
      m.setDesiredStatus(status);
    });
  }

  reservedFor(index) {
    const reserved = new Set();
    for (const m of this.mice) {
      if (m.index === index) {
        if (m.atNode) reserved.add(m.atNode);
        continue;
      }
      if (m.idleDest) reserved.add(m.idleDest);
      if (m.status === 'working') reserved.add(`work${m.index}`);
      if (m.atNode) reserved.add(m.atNode);
    }
    return reserved;
  }

  update(dt, t) {
    for (const m of this.mice) m.update(dt, t);
    if (this.introActive && this.mice.every((m) => m.phase !== 'intro')) {
      this.finishIntroNow();
    }
  }

  setReducedMotion(v) {
    this.reducedMotion = v;
  }

  updateLabels(camera, minScale) {
    for (const m of this.mice) m.updateLabelScale(camera, minScale);
  }
}
