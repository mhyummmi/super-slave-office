// 超級奴役所 — application entry: renderer, cameras, picking, roster polling and state wiring.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './office.css';

import {
  ROOM_DEFS,
  cloneDefaults,
  clamp,
  loadSettings,
  loadBindings,
  saveBindings,
  assignSeats,
  normalizeRoster,
  roomFrame,
  easeInOutCubic,
  easeInOutQuint,
  angleDamp,
  damp,
} from './config.js';
import { buildWorld } from './world.js';
import { buildRooms } from './rooms.js';
import { buildNav } from './navigation.js';
import { OfficeCrew } from './mice.js';
import { OfficeUI } from './ui.js';

const VERSION = '1.0.0';
const VIEWS = ['overview', 'fountain', 'lobby', 'room-0', 'room-1', 'room-2'];
const VIEW_KEYS = ['1', '2', '3', '4', '5', '6'];

const state = {
  ready: false,
  settings: loadSettings(),
  bindings: loadBindings(),
  roster: normalizeRoster(null),
  reducedMotion: false,
  introRunning: false,
  currentView: 'overview',
  selectedCharacter: null,
  lowPower: false,
};

let renderer, labelRenderer, scene, camera, composer, bloomPass, pmrem;
let world, rooms, nav, crew, ui;
let raycaster, pointer;
let W = 1;
let H = 1;
let flight = null;
let labelMinScale = 0.78;
const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
let lastHover = 0;
let hoverPending = null;
const signWorldPos = new THREE.Vector3();

// ── Camera poses ───────────────────────────────────────────────────────────
function computePose(key) {
  const aspect = camera.aspect;
  const target = new THREE.Vector3();
  const offset = new THREE.Vector3();
  let fit = 1;
  if (key === 'overview') {
    target.set(0, 1, 3);
    offset.set(0, 39, 60);
    fit = clamp(1.25 / aspect, 1, 2.6);
  } else if (key === 'fountain') {
    target.set(0, 1.45, 0.4);
    offset.set(0.0, 10.6, 15.6);
    fit = clamp(1.12 / aspect, 1, 2.3);
  } else if (key === 'lobby') {
    target.set(0, 2.6, 19.8);
    offset.set(0.0, 13.6, 16.2);
    fit = clamp(1.15 / aspect, 1, 2.4);
  } else if (key.startsWith('room-')) {
    const i = Number(key.slice(5));
    const f = rooms[i].frame;
    const u = f.u;
    target.set(f.center.x + u.x * 0.5, 1.6, f.center.z + u.z * 0.5);
    offset.set(-u.x * 19.0, 17.2, -u.z * 19.0);
    fit = clamp(1.22 / aspect, 1, 2.4);
  } else if (key.startsWith('mouse-')) {
    const i = Number(key.slice(6));
    const m = crew.mice[i];
    // orbit to the front of the supervisor so we see its face, slightly off-axis and above the glass rail
    const fx = Math.sin(m.yaw);
    const fz = Math.cos(m.yaw);
    const rx = Math.cos(m.yaw);
    const rz = -Math.sin(m.yaw);
    target.set(m.pos.x, 1.65, m.pos.z);
    offset.set(fx * 6.2 + rx * 1.8, 5.0, fz * 6.2 + rz * 1.8);
    fit = clamp(1.05 / aspect, 1, 1.9);
  } else {
    target.set(0, 1.0, 5.4);
    offset.set(6.0, 39.0, 60.0);
    fit = clamp(1.42 / aspect, 1, 3.05);
  }
  offset.multiplyScalar(fit);
  // On tall, narrow screens the info card becomes a bottom sheet: lift the subject into the upper half.
  if (aspect < 0.8 && key !== 'overview') {
    const visH = 2 * offset.length() * Math.tan((camera.fov * Math.PI) / 360);
    target.y -= visH * 0.2;
  }
  return { pos: target.clone().add(offset), target };
}

function applyCamera() {
  camera.position.copy(camPos);
  camera.lookAt(camTarget);
}

function setCameraImmediate(pose) {
  camPos.copy(pose.pos);
  camTarget.copy(pose.target);
  applyCamera();
}

function flyTo(key, opts = {}) {
  const pose = computePose(key);
  const instant = opts.instant || state.reducedMotion;
  state.currentView = key;
  if (instant) {
    flight = null;
    setCameraImmediate(pose);
    opts.onDone?.();
    return;
  }
  const dist = camPos.distanceTo(pose.pos);
  const dur = opts.duration ?? clamp(0.95 + dist / 62, 1.05, 1.75);
  flight = {
    fromPos: camPos.clone(),
    fromTarget: camTarget.clone(),
    toPos: pose.pos,
    toTarget: pose.target,
    start: performance.now() / 1000,
    dur,
    arc: opts.arc ?? Math.min(5.2, dist * 0.1),
    ease: opts.ease || easeInOutCubic,
    onDone: opts.onDone || null,
  };
}

function updateCamera(dt, now) {
  if (flight) {
    const u = clamp((now - flight.start) / flight.dur);
    const e = flight.ease(u);
    camPos.lerpVectors(flight.fromPos, flight.toPos, e);
    camPos.y += Math.sin(Math.PI * e) * flight.arc;
    camTarget.lerpVectors(flight.fromTarget, flight.toTarget, e);
    if (u >= 1) {
      camPos.copy(flight.toPos);
      camTarget.copy(flight.toTarget);
      const done = flight.onDone;
      flight = null;
      if (done) done();
    }
    applyCamera();
    return;
  }
  if (state.selectedCharacter !== null && state.currentView.startsWith('mouse-')) {
    const pose = computePose(state.currentView);
    if (state.reducedMotion) {
      setCameraImmediate(pose);
    } else {
      camPos.x = damp(camPos.x, pose.pos.x, 4.2, dt);
      camPos.y = damp(camPos.y, pose.pos.y, 4.2, dt);
      camPos.z = damp(camPos.z, pose.pos.z, 4.2, dt);
      camTarget.x = damp(camTarget.x, pose.target.x, 5.0, dt);
      camTarget.y = damp(camTarget.y, pose.target.y, 5.0, dt);
      camTarget.z = damp(camTarget.z, pose.target.z, 5.0, dt);
      applyCamera();
    }
  }
}

// ── Intro / navigation ─────────────────────────────────────────────────────
function beginIntro() {
  state.introRunning = true;
  state.currentView = 'overview';
  ui.showIntro();
  crew.startIntro();
  const endPose = computePose('overview');
  const startTarget = new THREE.Vector3(0, 3.2, 5.2);
  const startPos = startTarget.clone().add(new THREE.Vector3(21, 58, 94));
  camPos.copy(startPos);
  camTarget.copy(startTarget);
  applyCamera();
  flight = {
    fromPos: startPos.clone(),
    fromTarget: startTarget.clone(),
    toPos: endPose.pos,
    toTarget: endPose.target,
    start: performance.now() / 1000,
    dur: 5.8,
    arc: 2.2,
    ease: easeInOutQuint,
    onDone: () => {
      state.introRunning = false;
      ui.hideIntro(false);
      ui.syncSelection('overview', null);
    },
  };
}

function skipIntro() {
  if (!state.introRunning && !crew.introActive && ui.el.intro.hidden) return;
  state.introRunning = false;
  crew.skipIntro();
  ui.hideIntro(true);
  ui.syncSelection('overview', null);
  flyTo('overview', { duration: 0.75, arc: 0.6 });
}

function navigateTo(view) {
  if (!VIEWS.includes(view)) return;
  if (state.introRunning) {
    state.introRunning = false;
    crew.skipIntro();
    ui.hideIntro(true);
  }
  state.selectedCharacter = null;
  if (view === 'overview') {
    flight = null;
    flyTo('overview');
    ui.syncSelection('overview', null);
    ui.closeInfo();
    if (ui._closeCenter) ui._closeCenter();
  } else if (view.startsWith('room-')) {
    const i = Number(view.slice(5));
    flight = null;
    flyTo(view);
    ui.showRoom(i);
  } else {
    flight = null;
    flyTo(view);
    ui.syncSelection(view, null);
    ui.showInfo(view);
  }
  syncDebugView();
}

function focusCharacter(index) {
  const i = clamp(index, 0, 2);
  if (state.introRunning) {
    state.introRunning = false;
    crew.skipIntro();
    ui.hideIntro(true);
  }
  state.selectedCharacter = i;
  flight = null;
  flyTo(`mouse-${i}`);
  ui.showCharacter(i);
  syncDebugView();
}

function syncDebugView() {
  const app = document.getElementById('app');
  if (app) app.dataset.view = state.currentView;
}

// ── Picking ────────────────────────────────────────────────────────────────
let roomTargets = [];
function pickAt(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  // Characters always win over glass/walls in front of them.
  const charHits = raycaster.intersectObjects(crew.hitMeshes, false);
  if (charHits.length) {
    const obj = charHits[0].object;
    return { kind: 'character', index: obj.userData.index };
  }
  const targets = [...roomTargets, world.fountain, world.lobby];
  const hits = raycaster.intersectObjects(targets, true);
  for (const hit of hits) {
    let o = hit.object;
    while (o) {
      if (o.userData && o.userData.roomIndex !== undefined) {
        return { kind: 'room', index: o.userData.roomIndex };
      }
      if (o === world.fountain) return { kind: 'fountain' };
      if (o === world.lobby) return { kind: 'lobby' };
      o = o.parent;
    }
  }
  return null;
}

function handlePick(hit) {
  if (!hit) return;
  if (hit.kind === 'character') focusCharacter(hit.index);
  else if (hit.kind === 'room') navigateTo(`room-${hit.index}`);
  else navigateTo(hit.kind);
}

// ── Settings ───────────────────────────────────────────────────────────────
async function ensureFontsFor(settings) {
  if (!document.fonts || !document.fonts.load) return;
  const text = [settings.companyName, ...settings.supervisors.flatMap((s) => [s.name, s.title, s.roomName])].join('');
  const timeout = (ms) => new Promise((res) => setTimeout(res, ms));
  const loads = [
    document.fonts.load('900 64px "Chiron GoRound TC"', text).catch(() => {}),
    document.fonts.load('700 64px "Chiron GoRound TC"', text).catch(() => {}),
    document.fonts.load('600 24px "Space Grotesk"', text).catch(() => {}),
  ];
  await Promise.race([Promise.all(loads), timeout(1800)]);
}

async function applySettings(next, { initial = false } = {}) {
  await ensureFontsFor(next);
  state.settings = next;
  if (world && world.companySign) world.companySign.setText(next.companyName);
  if (rooms) {
    rooms.forEach((room, i) => room.setSign(next.supervisors[i].roomName));
    if (crew) {
      crew.mice.forEach((m, i) => {
        m.setIdentity({
          name: next.supervisors[i].name,
          title: next.supervisors[i].title,
          accent: ROOM_DEFS[i].accent,
        });
      });
    }
  }
  if (ui) {
    ui.applySettings(next);
    if (!initial) ui.closeSettings();
  }
}

// ── Roster polling ─────────────────────────────────────────────────────────
let rosterLoadedOnce = false;
function applySeats() {
  const { seats, overflow } = assignSeats(state.roster.sessions, state.bindings);
  state.seats = seats;
  if (crew) crew.applyRoster(seats);
  if (ui) ui.updateRoster(seats, state.roster.updatedAt, { overflow, all: state.roster.sessions });
}

function handleRoster(data) {
  state.roster = data;
  applySeats();
}

function pollRoster() {
  const script = document.createElement('script');
  script.src = `roster.js?t=${Date.now()}`;
  script.async = true;
  script.onload = () => {
    const raw = window.__LETS_OFFICE_ROSTER__;
    script.remove();
    rosterLoadedOnce = true;
    handleRoster(normalizeRoster(raw));
  };
  script.onerror = () => {
    script.remove();
    if (!rosterLoadedOnce) handleRoster(normalizeRoster(null));
  };
  document.head.appendChild(script);
}

// ── Boot ───────────────────────────────────────────────────────────────────
function showFatal(err) {
  console.error('[超級奴役所]', err);
  const loader = document.getElementById('loader');
  const note = document.getElementById('loader-note');
  if (loader) loader.classList.add('is-error');
  if (note) {
    note.textContent = '辦公室停電了：這個瀏覽器無法啟動 WebGL 3D 場景。請改用最新版 Chrome、Edge、Safari 或 Firefox，並確認已開啟硬體加速。';
  }
}

function setupRenderer() {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false,
  });
  renderer.setClearColor(0x05040f, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.id = 'scene-canvas';
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', '3D 夜班辦公室：三間半圓形辦公室、中央噴水池與接待大廳。可用下方房間導覽與右側主管名單操作。');
  const stage = document.getElementById('stage');
  stage.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.className = 'label-layer';
  labelRenderer.domElement.setAttribute('aria-hidden', 'true');
  stage.appendChild(labelRenderer.domElement);
  ui.el.labelLayer = labelRenderer.domElement;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, W / H, 0.5, 720);

  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envRT = pm.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.3;
  pm.dispose();
  pmrem = pm;

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), state.lowPower ? 0.32 : 0.42, 0.52, 0.9);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  raycaster = new THREE.Raycaster();
  raycaster.far = 400;
  pointer = new THREE.Vector2();

  resize(true);
}

function resize(initial = false) {
  W = Math.max(320, window.innerWidth);
  H = Math.max(320, window.innerHeight);
  const dprCap = state.lowPower ? 1.6 : 2;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  labelRenderer.setSize(W, H);
  composer.setPixelRatio(dpr);
  composer.setSize(W, H);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  labelMinScale = W < 720 ? 0.58 : 0.78;

  if (!rooms || !crew) return;
  if (flight) {
    if (state.currentView === 'overview' || state.currentView.startsWith('room-') || state.currentView === 'lobby' || state.currentView === 'fountain') {
      const pose = computePose(state.currentView);
      flight.toPos.copy(pose.pos);
      flight.toTarget.copy(pose.target);
    }
  } else if (!initial) {
    const pose = computePose(state.currentView);
    setCameraImmediate(pose);
  }
}

function bindPointer() {
  const canvas = renderer.domElement;
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const dt = performance.now() - down.t;
    down = null;
    if (moved > 8 || dt > 650) return;
    if (state.introRunning) {
      skipIntro();
      return;
    }
    if (ui.isSettingsOpen()) return;
    handlePick(pickAt(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointercancel', () => {
    down = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (state.introRunning) {
      canvas.style.cursor = 'default';
      return;
    }
    const now = performance.now();
    if (now - lastHover < 70) return;
    lastHover = now;
    const hit = pickAt(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', () => {
    canvas.style.cursor = 'default';
  });
}

function bindKeyboard() {
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
    if (typing) return;
    if (ui.isSettingsOpen()) return; // modal traps its own keys

    if (e.key === 'Escape') {
      if (state.introRunning) {
        e.preventDefault();
        skipIntro();
        return;
      }
      if (ui.isInfoOpen()) {
        e.preventDefault();
        ui.closeInfo();
        if (state.selectedCharacter !== null) {
          state.selectedCharacter = null;
          ui.syncSelection(state.currentView.startsWith('room-') || ['overview', 'lobby', 'fountain'].includes(state.currentView) ? state.currentView : 'overview', null);
        }
      }
      return;
    }
    if (state.introRunning) {
      if (e.key === 'Enter' || e.key === ' ') {
        // Let a focused button (e.g. skip) handle its own activation.
        if (tag !== 'button') {
          e.preventDefault();
          skipIntro();
        }
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const digitIdx = VIEW_KEYS.indexOf(e.key);
    if (digitIdx >= 0) {
      e.preventDefault();
      navigateTo(VIEWS[digitIdx]);
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const base = state.currentView.startsWith('mouse-') ? `room-${state.selectedCharacter ?? 0}` : state.currentView;
      let idx = VIEWS.indexOf(base);
      if (idx < 0) idx = 0;
      idx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + VIEWS.length) % VIEWS.length;
      navigateTo(VIEWS[idx]);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      navigateTo('overview');
    }
  });
}

function bindMotionQuery() {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  state.reducedMotion = mq.matches;
  const onChange = (ev) => {
    state.reducedMotion = ev.matches;
    if (crew) crew.setReducedMotion(ev.matches);
    if (ev.matches) {
      if (flight) {
        flight = null;
        const pose = computePose(state.currentView);
        setCameraImmediate(pose);
      }
      if (state.introRunning) {
        state.introRunning = false;
        crew.skipIntro();
        ui.hideIntro(true);
        ui.syncSelection('overview', null);
        state.currentView = 'overview';
        setCameraImmediate(computePose('overview'));
      }
    }
  };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
}

function collectRoomTargets() {
  roomTargets = [];
  rooms.forEach((room) => {
    roomTargets.push(room.floorMesh, room.wallMesh, ...room.glassMeshes, room.thresholdMesh, room.sign.sprite);
  });
}

function setupDebug() {
  window.__LETS_OFFICE__ = {
    version: VERSION,
    get ready() {
      return state.ready;
    },
    skipIntro,
    goTo: (view) => navigateTo(view),
    selectCharacter: (i) => focusCharacter(i),
    getState() {
      return {
        ready: state.ready,
        introRunning: state.introRunning,
        crewIntro: crew ? crew.introActive : false,
        currentView: state.currentView,
        selectedCharacter: state.selectedCharacter,
        reducedMotion: state.reducedMotion,
        statuses: crew
          ? crew.mice.map((m) => ({
              status: m.status,
              desired: m.desiredStatus,
              phase: m.phase,
              x: Number(m.pos.x.toFixed(2)),
              z: Number(m.pos.z.toFixed(2)),
              atNode: m.atNode,
              pathLen: m.path.length,
              labelStatus: m.el.dataset.status,
            }))
          : [],
        sessions: state.roster.sessions,
        settings: state.settings,
      };
    },
    screenPoint(kind, index = 0) {
      const v = new THREE.Vector3();
      if (kind === 'character') {
        const m = crew.mice[index];
        v.set(m.pos.x, 1.7, m.pos.z);
      } else if (kind === 'room') {
        const f = rooms[index].frame;
        v.set(f.center.x, 1.2, f.center.z);
      } else if (kind === 'fountain') {
        v.set(0, 1.4, 0);
      } else if (kind === 'lobby') {
        v.set(0, 1.4, 19.6);
      } else {
        v.set(0, 1.2, 2.5);
      }
      v.project(camera);
      return {
        x: (v.x * 0.5 + 0.5) * W,
        y: (-v.y * 0.5 + 0.5) * H,
        visible: v.z < 1 && v.z > -1,
      };
    },
    jumpMiceToWork() {
      if (!crew) return;
      crew.mice.forEach((m) => {
        if (m.desiredStatus === 'working') {
          m.teleportToNode(`work${m.index}`);
          m.beginWork();
        }
      });
    },
  };
}

function frameLoop() {
  requestAnimationFrame(frameLoop);
  const now = performance.now() / 1000;
  if (!state.lastT) state.lastT = now;
  const dt = Math.min(0.05, Math.max(0, now - state.lastT));
  state.lastT = now;
  state.elapsed = (state.elapsed || 0) + dt;
  const reduced = state.reducedMotion;
  const tv = reduced ? 0 : state.elapsed;

  if (crew) crew.update(dt, tv);
  if (world) world.update(tv, reduced ? 0 : dt, reduced);
  if (rooms) for (const r of rooms) r.update(tv);

  // company sign gently faces the camera around Y
  if (world && world.companySign) {
    const g = world.companySign.group;
    g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
  }

  updateCamera(dt, now);
  if (crew) crew.updateLabels(camera, labelMinScale);

  // floating room signs: hide while visiting their own room, fade out when the camera gets too close
  for (let i = 0; i < rooms.length; i++) {
    const sign = rooms[i].sign;
    const mat = sign.sprite.material;
    const focused = state.currentView === `room-${i}` || state.currentView === `mouse-${i}` || state.currentView === 'fountain';
    sign.sprite.getWorldPosition(signWorldPos);
    const dist = camera.position.distanceTo(signWorldPos);
    const near = clamp((dist - 13) / 9, 0, 1);
    const target = focused ? 0 : 0.96 * near;
    mat.opacity = state.reducedMotion ? target : damp(mat.opacity, target, 6, dt);
    sign.sprite.visible = mat.opacity > 0.012;
  }

  composer.render();
  labelRenderer.render(scene, camera);
  if (document.getElementById('app').dataset.view !== state.currentView) syncDebugView();
}

async function boot() {
  W = Math.max(320, window.innerWidth);
  H = Math.max(320, window.innerHeight);

  const mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  state.reducedMotion = !!(mq && mq.matches);
  const cores = navigator.hardwareConcurrency || 8;
  const mem = navigator.deviceMemory || 8;
  state.lowPower = state.reducedMotion || W < 760 || cores <= 4 || mem <= 4;

  // UI exists first so even fatal WebGL errors can be surfaced in the loader.
  ui = new OfficeUI({
    settings: state.settings,
    bindings: state.bindings,
    callbacks: {
      onNavigate: (view) => navigateTo(view),
      onSelectCharacter: (i) => focusCharacter(i),
      onSkipIntro: () => skipIntro(),
      onSettingsChange: async (next) => {
        await applySettings(next);
      },
      onBindingsChange: (next) => {
        state.bindings = next;
        saveBindings(next);
        if (ui) ui.bindings = next;
        applySeats();
        ui.toast('已更新負責嘅 session');
      },
    },
  });

  try {
    setupRenderer();
  } catch (err) {
    showFatal(err);
    return;
  }

  try {
    await ensureFontsFor(state.settings);

    world = buildWorld(scene, {
      lowPower: state.lowPower,
      companyName: state.settings.companyName,
    });

    rooms = buildRooms(scene, world);
    nav = buildNav(rooms);
    crew = new OfficeCrew({ scene, nav, rooms, reducedMotion: state.reducedMotion });
    crew.mice.forEach((m, i) => {
      m.setIdentity({
        name: state.settings.supervisors[i].name,
        title: state.settings.supervisors[i].title,
        accent: ROOM_DEFS[i].accent,
      });
    });
    rooms.forEach((room, i) => room.setSign(state.settings.supervisors[i].roomName));

    collectRoomTargets();
    bindPointer();
    bindKeyboard();
    bindMotionQuery();
    setupDebug();

    // initial camera before first frame
    state.currentView = 'overview';
    ui.syncSelection('overview', null);
    setCameraImmediate(computePose('overview'));
    resize(true);
    applyCamera();

    // reveal
    state.ready = true;
    ui.setLoaded();
    if (state.reducedMotion) {
      crew.skipIntro();
      state.introRunning = false;
      ui.hideIntro(true);
      state.currentView = 'overview';
      setCameraImmediate(computePose('overview'));
      ui.syncSelection('overview', null);
    } else {
      // small delay so the loader fade and intro title overlap gracefully
      setTimeout(() => {
        if (!state.ready) return;
        beginIntro();
      }, 180);
    }

    // roster polling every 2 s (plain script tag so file:// works)
    pollRoster();
    setInterval(pollRoster, 2000);

    state.lastT = performance.now() / 1000;
    requestAnimationFrame(frameLoop);
  } catch (err) {
    showFatal(err);
  }
}

window.addEventListener('resize', () => {
  if (state.ready) resize(false);
});
window.addEventListener('load', () => {
  if (state.ready) resize(false);
});

boot();
