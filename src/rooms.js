// The three semicircular offices: shells, neon, rooms signs, holograms and department props.
import * as THREE from 'three';
import {
  ROOM_DEFS,
  RING_RADIUS,
  ROOM_RADIUS,
  DOOR_HALF,
  WALL_HEIGHT,
  GLASS_HEIGHT,
  roomFrame,
  mulberry32,
} from './config.js';
import * as U from './three-utils.js';
import { drawRoomSign, drawWorkKeyboard, drawMonitor, drawRug, makeSignTexture } from './textures.js';

const TAU = Math.PI * 2;
const PI = Math.PI;

// Shared materials (kept module-level so rooms share GPU resources).
const MAT = {
  dark: new THREE.MeshStandardMaterial({ color: 0x1a1637, roughness: 0.4, metalness: 0.5 }),
  mid: new THREE.MeshStandardMaterial({ color: 0x2c2557, roughness: 0.45, metalness: 0.35 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xcfc6ef, roughness: 0.26, metalness: 0.88, emissive: 0x5b49b8, emissiveIntensity: 0.14 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf2cfa4, roughness: 0.24, metalness: 0.9, emissive: 0xb97325, emissiveIntensity: 0.12 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xfff0f8, roughness: 0.55, metalness: 0.04 }),
  pink: new THREE.MeshStandardMaterial({ color: 0xffa8d3, roughness: 0.62, metalness: 0.02 }),
  pinkSoft: new THREE.MeshStandardMaterial({ color: 0xffd3e8, roughness: 0.68 }),
  lavender: new THREE.MeshStandardMaterial({ color: 0xb9a8f2, roughness: 0.56, metalness: 0.05 }),
  violet: new THREE.MeshStandardMaterial({ color: 0x6c66d8, roughness: 0.42, metalness: 0.25 }),
  navy: new THREE.MeshStandardMaterial({ color: 0x1c2150, roughness: 0.5, metalness: 0.22 }),
  navyLight: new THREE.MeshStandardMaterial({ color: 0x2a3373, roughness: 0.46, metalness: 0.26 }),
  coral: new THREE.MeshStandardMaterial({ color: 0xff8a6e, roughness: 0.55, metalness: 0.04, emissive: 0xff5d45, emissiveIntensity: 0.1 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0xa6e6ff, roughness: 0.48, metalness: 0.06, emissive: 0x4bb9e8, emissiveIntensity: 0.12 }),
  white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xfbf2ff, roughness: 0.8 }),
  paperPink: new THREE.MeshStandardMaterial({ color: 0xffd9ec, roughness: 0.8 }),
  black: new THREE.MeshStandardMaterial({ color: 0x0c0a1c, roughness: 0.35, metalness: 0.4 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x0d0c22, roughness: 0.2, metalness: 0.35, emissive: 0x1a1648, emissiveIntensity: 0.4 }),
};

const glassSheenCache = { canvas: null };

function glassSheenTexture() {
  if (glassSheenCache.texture) return glassSheenCache.texture;
  const { canvas, ctx } = U.makeCanvas(64, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(-0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(-80, 150, 260, 26);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-80, 190, 260, 10);
  ctx.restore();
  glassSheenCache.texture = U.canvasTexture(canvas, { anisotropy: 4 });
  return glassSheenCache.texture;
}

// ── Wall artwork ───────────────────────────────────────────────────────────
function makeWallTexture(def, index) {
  const { canvas, ctx } = U.makeCanvas(1280, 320);
  const bg = ctx.createLinearGradient(0, 0, 1280, 320);
  bg.addColorStop(0, '#1b163d');
  bg.addColorStop(0.55, '#241a4e');
  bg.addColorStop(1, '#181233');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 320);

  // accent wash
  const glow = ctx.createRadialGradient(980, 170, 10, 980, 170, 360);
  glow.addColorStop(0, U.hexToRgba(def.accent, 0.3));
  glow.addColorStop(0.55, U.hexToRgba(def.accent, 0.08));
  glow.addColorStop(1, U.hexToRgba(def.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1280, 320);

  // panel seams
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (const x of [238, 468, 698, 928, 1120]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 320);
    ctx.stroke();
  }
  ctx.strokeStyle = U.hexToRgba(def.accent, 0.32);
  ctx.beginPath();
  ctx.moveTo(238, 0);
  ctx.lineTo(238, 320);
  ctx.stroke();

  // dot grid on the right
  for (let gx = 760; gx < 1260; gx += 26) {
    for (let gy = 40; gy < 290; gy += 26) {
      ctx.fillStyle = 'rgba(255,255,255,0.11)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // huge outlined room code
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 232px "Space Grotesk", sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = U.hexToRgba(def.accent, 0.62);
  ctx.fillStyle = U.hexToRgba(def.accent, 0.14);
  ctx.fillText(def.code, 1216, 248);
  ctx.strokeText(def.code, 1216, 248);
  ctx.restore();

  // eyebrow
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
  ctx.font = '600 20px "Space Grotesk", "Noto Sans TC", sans-serif';
  ctx.fillStyle = 'rgba(220, 212, 255, 0.82)';
  ctx.fillText(`SUPER SLAVE OFFICE  /  FLOOR 35  /  ROOM ${def.code}`, 52, 72);
  ctx.restore();

  // department name
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.font = '900 86px "Chiron GoRound TC", "Noto Sans TC", sans-serif';
  ctx.fillStyle = '#fff4fc';
  ctx.shadowColor = U.hexToRgba(def.accent, 0.9);
  ctx.shadowBlur = 26;
  ctx.fillText(def.dept, 52, 168);
  ctx.shadowBlur = 0;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
  ctx.font = '600 22px "Space Grotesk", "Noto Sans TC", sans-serif';
  ctx.fillStyle = def.accent2;
  ctx.fillText(def.deptEn, 56, 236);
  ctx.restore();

  // hazard stripes
  ctx.save();
  ctx.beginPath();
  ctx.rect(52, 276, 250, 22);
  ctx.clip();
  ctx.fillStyle = U.hexToRgba(def.accent, 0.6);
  for (let x = -40; x < 340; x += 34) {
    ctx.beginPath();
    ctx.moveTo(52 + x, 298);
    ctx.lineTo(52 + x + 18, 298);
    ctx.lineTo(52 + x + 36, 276);
    ctx.lineTo(52 + x + 18, 276);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // top neon line
  const lineGrad = ctx.createLinearGradient(0, 0, 1280, 0);
  lineGrad.addColorStop(0, U.hexToRgba(def.accent, 0.1));
  lineGrad.addColorStop(0.35, U.hexToRgba(def.accent, 0.9));
  lineGrad.addColorStop(0.7, U.hexToRgba(def.accent2, 0.7));
  lineGrad.addColorStop(1, U.hexToRgba(def.accent, 0.15));
  ctx.fillStyle = lineGrad;
  ctx.fillRect(0, 6, 1280, 5);

  return U.canvasTexture(canvas, { anisotropy: 8 });
}

// ── Room shell ─────────────────────────────────────────────────────────────
function semicircleShape(radius, segments = 72) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const t = PI / 2 + (PI * i) / segments;
    const x = radius * Math.sin(t);
    const z = radius * Math.cos(t);
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  shape.closePath();
  return shape;
}

function buildShell(room, def, index) {
  const g = room.group;
  const R = ROOM_RADIUS;
  const gap = DOOR_HALF / R;
  const sign = index % 2 === 0 ? 1 : -1;

  // slightly toy-like floor, tinted by room accent
  const floorColor = new THREE.Color('#2a214e').lerp(new THREE.Color(def.accent), 0.2);
  const floorGeo = new THREE.ShapeGeometry(semicircleShape(R), 16);
  floorGeo.rotateX(-PI / 2);
  {
    const pos = floorGeo.attributes.position;
    const uv = floorGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / (2 * R) + 0.5, pos.getZ(i) / (2 * R) + 0.5);
    }
    uv.needsUpdate = true;
  }
  const floorMat = new THREE.MeshPhysicalMaterial({
    color: floorColor,
    roughness: 0.3,
    metalness: 0.3,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.8,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = 0.052;
  floor.receiveShadow = true;
  floor.userData.roomIndex = index;
  g.add(floor);
  room.floorMesh = floor;

  // thin raised edge line along the arc base
  U.neonArc(g, R - 0.06, 0.085, PI / 2, PI - gap, def.accent, 0.022, 1.05, 30);
  U.neonArc(g, R - 0.06, 0.085, PI + gap, (3 * PI) / 2, def.accent, 0.022, 1.05, 30);

  // rug
  const rugCanvas = drawRug(def.glyph, def.accent, def.accent2);
  const rugTex = makeSignTexture(rugCanvas);
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 72),
    new THREE.MeshBasicMaterial({ map: rugTex, transparent: true, opacity: 0.96, depthWrite: false, toneMapped: true })
  );
  rug.rotation.x = -PI / 2;
  rug.position.set(0, 0.064, -3.35);
  rug.renderOrder = 1;
  g.add(rug);

  // back wall
  const wallInnerMat = new THREE.MeshStandardMaterial({
    map: makeWallTexture(def, index),
    emissiveMap: makeWallTexture(def, index),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.42,
    roughness: 0.5,
    metalness: 0.2,
  });
  const wallSideMat = new THREE.MeshStandardMaterial({ color: 0x211a44, roughness: 0.45, metalness: 0.35 });
  const wallTopMat = new THREE.MeshStandardMaterial({ color: 0x30265c, roughness: 0.35, metalness: 0.4, emissive: def.accent, emissiveIntensity: 0.14 });
  const wallH = WALL_HEIGHT + 0.16;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(R * 2 + 0.18, wallH, 0.3), [
    wallSideMat,
    wallSideMat,
    wallTopMat,
    wallSideMat,
    wallSideMat,
    wallInnerMat,
  ]);
  wall.position.set(0, wallH / 2 + 0.04, 0.17);
  wall.castShadow = true;
  wall.receiveShadow = true;
  wall.userData.roomIndex = index;
  g.add(wall);
  room.wallMesh = wall;

  // top of wall neon strip (signature: every wall top wears a neon tube)
  const topY = wallH + 0.16;
  U.neonTube(
    g,
    [new THREE.Vector3(-R - 0.05, topY, 0.06), new THREE.Vector3(-R * 0.4, topY, 0.06), new THREE.Vector3(R * 0.4, topY, 0.06), new THREE.Vector3(R + 0.05, topY, 0.06)],
    0.062,
    def.accent,
    1.65,
    false,
    24
  );
  U.box(g, R * 2 + 0.28, 0.05, 0.36, MAT.metal, 0, topY + 0.02, 0.17, { cast: false });
  // accent end caps on the wall
  for (const sx of [-1, 1]) {
    U.rbox(g, 0.16, wallH + 0.24, 0.38, 0.04, MAT.metal, sx * (R + 0.08), wallH / 2 + 0.04, 0.17, { seg: 2 });
    U.box(g, 0.035, wallH * 0.55, 0.04, U.neonMaterial(def.accent, 1.9), sx * (R - 0.16), 1.85, -0.02, { cast: false, receive: false });
  }

  // curved glass wall (two arcs, leaving the middle for the door)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6ddff').lerp(new THREE.Color(def.accent2), 0.35),
    map: glassSheenTexture(),
    transparent: true,
    opacity: 0.23,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.2,
    emissive: def.accent,
    emissiveIntensity: 0.03,
  });
  const glassGeos = [
    U.arcStripGeometry(R, 0.14, 0.14 + GLASS_HEIGHT, PI / 2, PI - gap, 36),
    U.arcStripGeometry(R, 0.14, 0.14 + GLASS_HEIGHT, PI + gap, (3 * PI) / 2, 36),
  ];
  room.glassMeshes = [];
  glassGeos.forEach((geo) => {
    const mesh = new THREE.Mesh(geo, glassMat);
    mesh.renderOrder = 6;
    mesh.userData.roomIndex = index;
    g.add(mesh);
    room.glassMeshes.push(mesh);
  });

  // frames + top rail
  const frameY = 0.15 + GLASS_HEIGHT + 0.03;
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2d8ff, roughness: 0.24, metalness: 0.86, emissive: def.accent, emissiveIntensity: 0.16 });
  const topArcA = U.neonTube(g, U.arcPoints(R, frameY, PI / 2, PI - gap, 36), 0.04, def.accent, 1.2, false, 36, 0.95);
  topArcA.material = new THREE.MeshStandardMaterial({ color: 0xe2d8ff, roughness: 0.24, metalness: 0.86, emissive: def.accent, emissiveIntensity: 0.4 });
  topArcA.castShadow = false;
  const topArcB = topArcA.clone();
  topArcB.geometry = U.tubeFromPoints(U.arcPoints(R, frameY, PI + gap, (3 * PI) / 2, 36), 0.04, false, 36, 6);
  g.add(topArcB);

  // bottom-of-glass neon strips (signature)
  U.neonArc(g, R + 0.012, 0.19, PI / 2, PI - gap, def.accent, 0.058, 1.85, 40);
  U.neonArc(g, R + 0.012, 0.19, PI + gap, (3 * PI) / 2, def.accent, 0.058, 1.85, 40);
  // a thinner secondary line just above
  U.neonArc(g, R + 0.012, 0.3, PI / 2 + 0.04, PI - gap - 0.04, def.accent2, 0.02, 1.3, 40);
  U.neonArc(g, R + 0.012, 0.3, PI + gap + 0.04, (3 * PI) / 2 - 0.04, def.accent2, 0.02, 1.3, 40);

  // vertical posts at arc ends and door jambs
  const postAngles = [PI / 2, PI - gap, PI + gap, (3 * PI) / 2];
  postAngles.forEach((th, i) => {
    const x = R * Math.sin(th);
    const z = R * Math.cos(th);
    const isDoor = i === 1 || i === 2;
    U.rbox(g, isDoor ? 0.13 : 0.16, 0.14 + GLASS_HEIGHT + 0.16, isDoor ? 0.13 : 0.16, 0.035, isDoor ? railMat : MAT.metal, x, (0.14 + GLASS_HEIGHT + 0.16) / 2 + 0.05, z, { seg: 2 });
    if (isDoor) {
      U.box(g, 0.04, GLASS_HEIGHT * 0.86, 0.05, U.neonMaterial(def.accent, 1.55), x + (i === 1 ? -0.075 : 0.075), 1.72, z - 0.075, { cast: false, receive: false });
      const halo = U.glowSprite(def.accent, 1.05, 0.35);
      halo.position.set(x, 3.46, z);
      g.add(halo);
    }
  });

  // door lintel + threshold
  const doorZ = -R * Math.cos(gap);
  U.rbox(g, 2 * DOOR_HALF + 0.42, 0.14, 0.18, 0.04, railMat, 0, frameY + 0.06, doorZ - 0.05, { seg: 2 });
  U.box(g, 2 * DOOR_HALF - 0.08, 0.03, 0.03, U.neonMaterial(def.accent, 2.0), 0, frameY - 0.02, doorZ - 0.14, { cast: false, receive: false });
  const threshold = U.box(
    g,
    2 * DOOR_HALF - 0.06,
    0.022,
    0.32,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(def.accent).multiplyScalar(1.5),
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
    0,
    0.085,
    -R + 0.1,
    { cast: false, receive: false }
  );
  threshold.userData.roomIndex = index;
  room.thresholdMesh = threshold;

  // open sliding door leaves (decorative glass fins tucked either side of the doorway)
  for (const s of [-1, 1]) {
    const a = PI + s * (gap + 0.16);
    const x = R * Math.sin(a) * 0.96;
    const z = R * Math.cos(a) * 0.96;
    const leaf = U.box(g, 0.05, 2.55, 0.8, glassMat, x, 1.45, z + 0.22, { ry: -s * 0.7, cast: false });
    leaf.renderOrder = 6;
    U.box(g, 0.035, 1.1, 0.035, MAT.gold, x - s * 0.04, 1.45, z + 0.22 + s * 0.15, { ry: -s * 0.7, cast: false });
  }

  // room sign (camera-facing sprite above the doorway)
  const canvas = U.makeCanvas(1024, 288);
  const texture = makeSignTexture(canvas.canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: true, fog: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(4.0, 1.125, 1);
  sprite.position.set(0, 4.55, -7.05);
  sprite.renderOrder = 3;
  g.add(sprite);
  room.sign = { canvas: canvas.canvas, ctx: canvas.ctx, texture, sprite, name: '' };
  room.setSign = (text) => {
    drawRoomSign(canvas.ctx, 1024, 288, {
      code: def.code,
      roomName: text,
      dept: def.dept,
      deptEn: def.deptEn,
      accent: def.accent,
      accent2: def.accent2,
    });
    texture.needsUpdate = true;
    room.sign.name = text;
  };

  // hologram pedestal + beam
  const ped = new THREE.Group();
  ped.position.set(0, 0.055, -1.78);
  g.add(ped);
  U.cylinder(ped, 0.64, 0.86, 0.26, MAT.dark, 0, 0.13, 0, { seg: 8 });
  U.cylinder(ped, 0.52, 0.58, 0.07, MAT.mid, 0, 0.3, 0, { seg: 28 });
  U.torus(ped, 0.63, 0.036, U.neonMaterial(def.accent, 2.2), 0, 0.27, 0, { rx: PI / 2, ts: 40, rs: 8, cast: false });
  U.cylinder(ped, 0.2, 0.32, 0.07, U.neonMaterial(def.accent2, 1.3), 0, 0.36, 0, { seg: 24, cast: false });
  const beamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(def.accent).multiplyScalar(0.85),
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const beam = U.addMesh(g, new THREE.CylinderGeometry(0.2, 0.58, 1.95, 24, 1, true), beamMat, 0, 1.36, -1.78, { cast: false, receive: false, order: 4 });
  beam.name = 'holo-beam';

  // glow sprite behind hologram
  const halo = U.glowSprite(def.accent, 4.2, 0.22);
  halo.position.set(0, 2.55, -1.78);
  g.add(halo);
  room.holoHalo = halo;

  // accent light inside the room
  const light = new THREE.PointLight(new THREE.Color(def.accent), 7.5, 11, 2);
  light.position.set(0, 2.7, -3.1);
  g.add(light);
  room.light = light;

  // floating work terminal keyboard
  const keyTex = makeSignTexture(drawWorkKeyboard(def.accent));
  const keyMat = new THREE.MeshBasicMaterial({
    map: keyTex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const workHolo = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.77), keyMat);
  workHolo.position.set(0, 1.48, -4.74);
  workHolo.rotation.x = 0.62;
  workHolo.renderOrder = 4;
  workHolo.visible = false;
  g.add(workHolo);
  room.workHolo = workHolo;
  // small projector pucks at the keyboard corners
  for (const sx of [-1.05, 1.05]) {
    U.torus(g, 0.075, 0.02, U.neonMaterial(def.accent, 1.8), sx, 1.17, -4.74, { rx: PI / 2, ts: 20, rs: 6, cast: false });
  }
}

// ── Holograms ──────────────────────────────────────────────────────────────
function holoLineMat(hex, power = 1.9, opacity = 0.95) {
  return new THREE.LineBasicMaterial({
    color: new THREE.Color(hex).multiplyScalar(power),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
}

function holoFaceMat(hex, opacity = 0.08) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(hex).multiplyScalar(1.1),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
}

function buildHoloLabor(root, def) {
  const A = def.accent;
  const A2 = def.accent2;
  const group = new THREE.Group();
  root.add(group);

  const cubeGeo = new THREE.BoxGeometry(1.28, 1.28, 1.28);
  const cage = new THREE.Group();
  group.add(cage);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(cubeGeo), holoLineMat(A, 1.9));
  cage.add(edges);
  const faces = new THREE.Mesh(cubeGeo, holoFaceMat(A, 0.045));
  cage.add(faces);
  // inner edge frame
  const innerEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.92, 0.92, 0.92)), holoLineMat(A2, 1.3, 0.55));
  cage.add(innerEdges);

  // heart
  const hs = new THREE.Shape();
  hs.moveTo(0, -0.36);
  hs.bezierCurveTo(-0.72, 0.1, -0.44, 0.64, 0, 0.26);
  hs.bezierCurveTo(0.44, 0.64, 0.72, 0.1, 0, -0.36);
  const heartGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.18, bevelEnabled: false, curveSegments: 12 });
  heartGeo.center();
  const heart = new THREE.Mesh(
    heartGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(A2), transparent: true, opacity: 0.46, toneMapped: true, side: THREE.DoubleSide, depthWrite: false, fog: false })
  );
  heart.scale.setScalar(0.86);
  group.add(heart);

  // orbit rings + satellites
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.015, 6, 64), U.neonMaterial(A2, 1.5, 0.8));
  ring1.rotation.x = 1.1;
  group.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.012, 6, 64), U.neonMaterial(A, 1.5, 0.65));
  ring2.rotation.x = 1.65;
  ring2.rotation.y = 0.5;
  group.add(ring2);
  const sats = [];
  for (let i = 0; i < 4; i++) {
    const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), U.neonMaterial(A2, 1.9));
    group.add(sat);
    sats.push(sat);
  }
  return {
    group,
    update(t) {
      group.rotation.y = t * 0.55;
      cage.rotation.x = Math.sin(t * 0.7) * 0.22;
      cage.rotation.z = Math.cos(t * 0.5) * 0.16;
      heart.rotation.y = -t * 0.9;
      heart.scale.setScalar(0.86 * (1 + Math.sin(t * 3.1) * 0.07));
      ring1.rotation.z = t * 0.6;
      ring2.rotation.z = -t * 0.42;
      sats.forEach((s, i) => {
        const a = t * 0.9 + (i / 4) * TAU;
        s.position.set(Math.cos(a) * 1.08, Math.sin(a * 1.3 + i) * 0.42, Math.sin(a) * 1.08);
        s.rotation.y = t * 2.4 + i;
      });
    },
  };
}

function buildHoloGlobe(root, def) {
  const A = def.accent;
  const A2 = def.accent2;
  const group = new THREE.Group();
  root.add(group);

  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 18, 12),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(A).multiplyScalar(1.5),
      wireframe: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  );
  group.add(globe);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 14), holoFaceMat(A2, 0.16));
  group.add(core);
  const coreWire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.55, 1)), holoLineMat(A2, 1.3, 0.5));
  group.add(coreWire);

  const rings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12 + i * 0.08, 0.014, 6, 72), U.neonMaterial(i === 1 ? A2 : A, 1.5, 0.8));
    ring.rotation.x = 1.2 + i * 0.35;
    ring.rotation.y = i * 0.7;
    group.add(ring);
    rings.push(ring);
  }
  const nodes = [];
  for (let i = 0; i < 7; i++) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), U.neonMaterial(i % 2 ? A2 : '#ffffff', 2.0));
    group.add(n);
    nodes.push(n);
  }
  // equalizer bars under the globe
  const bars = [];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.34, 0.05), U.neonMaterial(i % 2 ? A2 : A, 1.6, 0.8));
    const a = (i / 7) * TAU;
    b.position.set(Math.cos(a) * 0.86, -0.94, Math.sin(a) * 0.86);
    group.add(b);
    bars.push(b);
  }
  return {
    group,
    update(t) {
      group.rotation.y = t * 0.4;
      globe.rotation.y = t * 0.25;
      coreWire.rotation.y = -t * 0.6;
      coreWire.rotation.x = t * 0.3;
      rings.forEach((r, i) => {
        r.rotation.z = t * (0.35 + i * 0.16) * (i % 2 ? -1 : 1);
      });
      nodes.forEach((n, i) => {
        const a = t * 0.8 + (i / 7) * TAU;
        const phi = Math.sin(t * 0.5 + i * 1.7) * 0.9;
        n.position.set(Math.cos(a) * Math.cos(phi) * 1.22, Math.sin(phi) * 1.0, Math.sin(a) * Math.cos(phi) * 1.22);
      });
      bars.forEach((b, i) => {
        const k = 0.45 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.1));
        b.scale.y = k;
        b.position.y = -1.06 + k * 0.17;
      });
    },
  };
}

function starShape(points = 5, outer = 0.36, inner = 0.16) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * TAU - PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

function buildHoloShield(root, def) {
  const A = def.accent;
  const A2 = def.accent2;
  const group = new THREE.Group();
  root.add(group);

  const shield = new THREE.Shape();
  shield.moveTo(0, 0.96);
  shield.lineTo(0.64, 0.7);
  shield.quadraticCurveTo(0.72, 0.08, 0.44, -0.36);
  shield.quadraticCurveTo(0.22, -0.7, 0, -0.9);
  shield.quadraticCurveTo(-0.22, -0.7, -0.44, -0.36);
  shield.quadraticCurveTo(-0.72, 0.08, -0.64, 0.7);
  shield.closePath();
  const shieldGeo = new THREE.ShapeGeometry(shield, 20);
  const pts = shield.getPoints(48).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), holoLineMat(A, 1.9));
  group.add(outline);
  const fill = new THREE.Mesh(shieldGeo, holoFaceMat(A, 0.11));
  group.add(fill);
  const inner = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x * 0.74, p.y * 0.74, 0.02))), holoLineMat(A2, 1.3, 0.7));
  group.add(inner);

  const star = new THREE.Mesh(new THREE.ShapeGeometry(starShape(5, 0.33, 0.145), 4), holoFaceMat(A2, 0.62));
  star.position.z = 0.04;
  group.add(star);

  const rings = [];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.16 + i * 0.14, 0.016, 6, 72), U.neonMaterial(i ? A2 : A, 1.5, 0.8));
    ring.rotation.x = PI / 2;
    group.add(ring);
    rings.push(ring);
  }
  // scanning plane
  const scan = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.022, 6, 64), U.neonMaterial(A2, 1.8, 0.8));
  scan.rotation.x = PI / 2;
  group.add(scan);

  return {
    group,
    update(t) {
      group.rotation.y = Math.sin(t * 0.7) * 0.72;
      group.rotation.z = Math.sin(t * 0.45) * 0.05;
      star.rotation.z = Math.sin(t * 1.1) * 0.18;
      rings[0].position.y = Math.sin(t * 0.9) * 0.18;
      rings[1].position.y = Math.sin(t * 0.9 + 2.1) * 0.18;
      rings[0].rotation.z = t * 0.4;
      rings[1].rotation.z = -t * 0.3;
      const sy = Math.sin(t * 1.2) * 0.82;
      scan.position.y = sy;
      scan.scale.setScalar(0.78 + 0.22 * (1 - Math.abs(sy)));
      scan.material.opacity = 0.25 + 0.55 * (1 - Math.abs(sy));
    },
  };
}

// ── Props ──────────────────────────────────────────────────────────────────
function paperStack(parent, x, z, layers, rng, w = 0.56, d = 0.42) {
  let y = 0.0;
  for (let i = 0; i < layers; i++) {
    const h = 0.07 + rng() * 0.035;
    const mat = i % 3 === 1 ? MAT.paperPink : MAT.paper;
    U.rbox(parent, w + (rng() - 0.5) * 0.06, h, d + (rng() - 0.5) * 0.05, 0.018, mat, x + (rng() - 0.5) * 0.06, y + h / 2 + 0.01, z + (rng() - 0.5) * 0.05, { ry: (rng() - 0.5) * 0.35, seg: 1 });
    y += h;
  }
  return y;
}

function furnishYumi(g, def, room, world) {
  const A = def.accent;
  const A2 = def.accent2;
  const rng = mulberry32(101);

  // Bunk bed, left back
  const bed = new THREE.Group();
  bed.position.set(-4.95, 0.06, -1.62);
  bed.rotation.y = 0.07;
  g.add(bed);
  for (const sx of [-0.82, 0.82]) {
    for (const sz of [-1.36, 1.36]) U.cylinder(bed, 0.05, 0.055, 2.46, MAT.metal, sx, 1.23, sz, { seg: 8 });
  }
  for (const y of [0.5, 1.5]) {
    U.rbox(bed, 1.68, 0.08, 2.74, 0.04, MAT.metal, 0, y, 0, { seg: 2 });
    U.rbox(bed, 1.56, 0.19, 2.58, 0.085, MAT.cream, 0, y + 0.135, 0, {});
    U.rbox(bed, 1.5, 0.1, 1.42, 0.05, y > 1 ? MAT.pinkSoft : MAT.pink, 0, y + 0.25, 0.5, {});
    U.rbox(bed, 0.92, 0.15, 0.46, 0.07, MAT.pinkSoft, 0, y + 0.3, -1.02, {});
    // neon seam under each bunk
    U.box(bed, 1.58, 0.035, 0.04, U.neonMaterial(A, 1.9), 0, y - 0.03, 1.34, { cast: false, receive: false });
  }
  // guard rail on the top bunk
  U.cylinder(bed, 0.03, 0.03, 2.4, MAT.metal, 0.83, 2.0, 0, { rx: PI / 2, seg: 8 });
  for (const sz of [-1.1, -0.4, 0.35, 1.1]) U.cylinder(bed, 0.026, 0.026, 0.5, MAT.metal, 0.83, 1.76, sz, { seg: 8 });
  // ladder on the right
  for (const sz of [0.2, 0.9]) U.cylinder(bed, 0.028, 0.028, 2.38, MAT.metal, 0.93, 1.24, sz, { seg: 8 });
  for (let i = 0; i < 6; i++) U.cylinder(bed, 0.024, 0.024, 0.72, MAT.metal, 0.93, 0.32 + i * 0.38, 0.55, { rx: PI / 2, seg: 8 });
  // tiny heart pillow on top
  const hs = new THREE.Shape();
  hs.moveTo(0, -0.12);
  hs.bezierCurveTo(-0.26, 0.05, -0.16, 0.25, 0, 0.1);
  hs.bezierCurveTo(0.16, 0.25, 0.26, 0.05, 0, -0.12);
  const heartGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.1, bevelEnabled: false, curveSegments: 10 });
  heartGeo.center();
  U.addMesh(bed, heartGeo, MAT.pink, -0.32, 2.02, 0.45, { rx: -0.2, scale: 1.1 });

  // filing cabinet, right back
  const cab = new THREE.Group();
  cab.position.set(4.62, 0.06, -1.25);
  cab.rotation.y = -0.08;
  g.add(cab);
  U.rbox(cab, 1.62, 1.5, 0.8, 0.08, MAT.lavender, 0, 0.78, 0, {});
  for (let i = 0; i < 3; i++) {
    const dy = 0.33 + i * 0.46;
    U.rbox(cab, 1.44, 0.38, 0.06, 0.035, MAT.pinkSoft, 0, dy, -0.41, { seg: 2 });
    U.rbox(cab, 0.42, 0.055, 0.06, 0.025, MAT.gold, 0, dy + 0.05, -0.46, { seg: 2 });
    if (i === 1) U.rbox(cab, 0.34, 0.1, 0.02, 0.02, MAT.cream, 0, dy - 0.06, -0.45, { seg: 1 });
  }
  // paper stacks + lamp on top
  paperStack(cab, -0.38, 0.05, 4, rng, 0.55, 0.45);
  paperStack(cab, 0.28, -0.08, 3, rng, 0.5, 0.4);
  U.cylinder(cab, 0.13, 0.17, 0.06, MAT.gold, 0.3, 1.57, 0.22, { seg: 18 });
  U.cylinder(cab, 0.02, 0.025, 0.46, MAT.gold, 0.3, 1.83, 0.22, { seg: 8 });
  const shade = U.addMesh(cab, new THREE.ConeGeometry(0.24, 0.26, 20, 1, true), MAT.pinkSoft, 0.3, 2.08, 0.22, { cast: false });
  shade.material = new THREE.MeshStandardMaterial({ color: 0xffd0e6, roughness: 0.5, emissive: 0xff8fc8, emissiveIntensity: 0.7, side: THREE.DoubleSide });
  const lampGlow = U.glowSprite(0xffb0da, 1.3, 0.4);
  lampGlow.position.set(0.3, 2.02, 0.22);
  cab.add(lampGlow);
  // floor paper stacks beside the cabinet
  paperStack(g, 5.5, -2.5, 5, rng, 0.58, 0.44);
  paperStack(g, 4.7, -2.85, 3, rng, 0.52, 0.4);

  // 勞改滾輪 — the endless reform wheel, left front
  const wheelMount = new THREE.Group();
  wheelMount.position.set(-4.0, 0.06, -4.05);
  g.add(wheelMount);
  const spinner = new THREE.Group();
  spinner.position.set(0, 1.33, 0);
  spinner.rotation.y = PI / 2;
  wheelMount.add(spinner);
  U.torus(spinner, 0.98, 0.075, U.neonMaterial(A, 1.95), 0, 0, 0, { ts: 56, rs: 10, cast: false });
  U.torus(spinner, 1.11, 0.035, MAT.metal, 0, 0, 0, { ts: 56, rs: 8, cast: false });
  for (let i = 0; i < 6; i++) {
    const r = U.cylinder(spinner, 0.024, 0.024, 1.98, MAT.metal, 0, 0, 0, { seg: 8, rz: (i / 6) * PI, cast: false });
    r.castShadow = false;
  }
  U.cylinder(spinner, 0.15, 0.15, 0.22, MAT.mid, 0, 0, 0, { rz: PI / 2, seg: 16, cast: false });
  // little running pad inside the wheel
  U.cylinder(wheelMount, 0.22, 0.26, 0.05, MAT.pinkSoft, 0, 1.36, 0, { rz: PI / 2, seg: 18 });
  // A-frame supports
  for (const sx of [-0.24, 0.24]) {
    for (const sz of [-0.42, 0.42]) {
      U.rbox(wheelMount, 0.09, 1.5, 0.1, 0.03, MAT.mid, sx, 0.72, sz * 0.72, { rx: sz > 0 ? 0.34 : -0.34, seg: 2 });
    }
    U.cylinder(wheelMount, 0.06, 0.06, 0.6, MAT.metal, sx, 1.39, 0, { seg: 12 });
    U.rbox(wheelMount, 0.14, 0.08, 1.1, 0.03, MAT.metal, sx, 0.05, 0, { seg: 2 });
  }
  const wheelHalo = U.glowSprite(A, 2.8, 0.3);
  wheelHalo.position.set(0, 1.33, 0.05);
  wheelMount.add(wheelHalo);
  room.spinners = [{ mesh: spinner, speed: -1.35 }];

  // mop & bucket, right front
  const mop = new THREE.Group();
  mop.position.set(4.22, 0.06, -4.15);
  g.add(mop);
  const bucketMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe9ff, roughness: 0.3, metalness: 0.1, clearcoat: 0.7, emissive: 0x4da6d8, emissiveIntensity: 0.08 });
  U.cylinder(mop, 0.34, 0.27, 0.5, bucketMat, 0, 0.25, 0, { seg: 24, open: true });
  U.cylinder(mop, 0.27, 0.27, 0.03, MAT.dark, 0, 0.03, 0, { seg: 24 });
  U.cylinder(mop, 0.315, 0.3, 0.04, new THREE.MeshStandardMaterial({ color: 0x8fe2ff, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.8 }), 0, 0.42, 0, { seg: 24, cast: false });
  U.torus(mop, 0.35, 0.032, U.neonMaterial(A2, 1.5), 0, 0.5, 0, { rx: PI / 2, ts: 36, rs: 8, cast: false });
  const handle = U.cylinder(mop, 0.032, 0.036, 2.05, MAT.pinkSoft, 0.3, 1.09, -0.06, { rz: -0.38, rx: -0.1, seg: 10 });
  handle.castShadow = true;
  const mopHead = new THREE.Group();
  mopHead.position.set(0.67, 0.25, -0.2);
  mopHead.rotation.z = -0.38;
  mop.add(mopHead);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    U.capsule(mopHead, 0.055, 0.24, MAT.cream, Math.cos(a) * 0.13, 0.02, Math.sin(a) * 0.13, { rz: Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5, seg: 6 });
  }
  U.cylinder(mopHead, 0.1, 0.12, 0.12, MAT.pink, 0, 0.14, 0, { seg: 14 });

  // shackle chain on the wall
  const chain = new THREE.Group();
  chain.position.set(-3.05, 2.92, -0.03);
  g.add(chain);
  for (let i = 0; i < 6; i++) {
    U.torus(chain, 0.11 - i * 0.006, 0.028, MAT.gold, 0, -i * 0.19, 0, { ry: (i % 2) * (PI / 2), ts: 20, rs: 6 });
  }
  U.torus(chain, 0.2, 0.045, MAT.gold, 0, -1.32, 0, { ts: 32, rs: 8 });
  U.box(chain, 0.2, 0.1, 0.08, MAT.gold, 0, -1.52, 0, {});
}

function furnishIntel(g, def, room, world) {
  const A = def.accent;
  const A2 = def.accent2;
  const ledColors = ['#8fe8ff', '#b9a4ff', '#ff9ed2', '#ffe08a'];

  // Server racks against the back wall, left
  const racks = new THREE.Group();
  g.add(racks);
  for (let ri = 0; ri < 2; ri++) {
    const rx = -5.6 + ri * 1.28;
    const rack = new THREE.Group();
    rack.position.set(rx, 0.06, -1.08);
    racks.add(rack);
    U.rbox(rack, 1.16, 2.52, 0.82, 0.08, MAT.dark, 0, 1.27, 0, {});
    U.box(rack, 0.95, 2.15, 0.04, MAT.screen, 0, 1.3, -0.415, { cast: false });
    // LEDs
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        const c = ledColors[(row * 2 + col + ri) % ledColors.length];
        const on = (row * 3 + col + ri) % 4 !== 0;
        U.box(rack, 0.095, 0.05, 0.035, U.neonMaterial(c, on ? 1.9 : 0.5), -0.34 + col * 0.17, 0.62 + row * 0.26, -0.445, { cast: false, receive: false });
      }
      U.box(rack, 0.72, 0.02, 0.03, MAT.mid, 0, 0.84 + row * 0.26, -0.44, { cast: false });
    }
    // top fan + beacon trim
    U.torus(rack, 0.25, 0.045, MAT.metal, 0, 2.57, 0, { rx: PI / 2, ts: 32, rs: 8 });
    U.cylinder(rack, 0.2, 0.2, 0.03, MAT.mid, 0, 2.56, 0, { seg: 24, cast: false });
    U.box(rack, 1.04, 0.035, 0.04, U.neonMaterial(ri ? A2 : A, 2.2), 0, 2.49, -0.43, { cast: false, receive: false });
  }
  // antenna on top of the right rack
  U.cylinder(racks, 0.028, 0.04, 1.7, MAT.metal, -4.0, 3.45, -1.08, { seg: 8 });
  U.cylinder(racks, 0.018, 0.018, 0.5, MAT.metal, -4.0, 4.2, -1.08, { rz: 0.9, seg: 6 });
  const beaconMat = U.neonMaterial('#ff6f9f', 2.2);
  U.sphere(racks, 0.085, beaconMat, -3.72, 4.28, -1.08, { ws: 12, hs: 8, cast: false });
  const beaconHalo = U.glowSprite(0xff6f9f, 1.2, 0.5);
  beaconHalo.position.set(-3.72, 4.28, -1.08);
  racks.add(beaconHalo);
  room.blinker = { mat: beaconMat, halo: beaconHalo.material, phase: 0.4, speed: 2.2 };

  // monitor command desk, right back
  const desk = new THREE.Group();
  desk.position.set(4.55, 0.06, -2.05);
  desk.rotation.y = -0.36;
  g.add(desk);
  U.rbox(desk, 2.95, 0.11, 0.98, 0.06, MAT.lavender, 0, 1.0, 0, {});
  for (const sx of [-1.28, 1.28]) {
    U.rbox(desk, 0.09, 0.98, 0.82, 0.04, MAT.mid, sx, 0.5, 0, { seg: 2 });
    U.box(desk, 0.09, 0.035, 0.7, U.neonMaterial(A2, 1.5), sx, 0.06, 0, { cast: false, receive: false });
  }
  U.rbox(desk, 2.7, 0.05, 0.05, 0.02, MAT.metal, 0, 0.66, 0.34, { seg: 1 });
  // screens
  const monitors = [
    { x: 0, y: 1.56, z: -0.2, ry: 0, w: 1.08, h: 0.64, v: 0 },
    { x: -0.83, y: 1.51, z: -0.04, ry: 0.38, w: 0.86, h: 0.54, v: 1 },
    { x: 0.83, y: 1.51, z: -0.04, ry: -0.38, w: 0.86, h: 0.54, v: 2 },
  ];
  monitors.forEach((m) => {
    const mg = new THREE.Group();
    mg.position.set(m.x, m.y, m.z);
    mg.rotation.y = m.ry;
    desk.add(mg);
    U.rbox(mg, m.w + 0.11, m.h + 0.11, 0.07, 0.035, MAT.black, 0, 0, 0, { seg: 2 });
    const tex = makeSignTexture(drawMonitor(m.v, A2));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(m.w, m.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: true, fog: false }));
    scr.position.z = 0.04;
    mg.add(scr);
    U.rbox(mg, 0.08, 0.3, 0.07, 0.02, MAT.mid, 0, -m.h / 2 - 0.2, -0.01, { seg: 1 });
    U.rbox(mg, 0.4, 0.04, 0.26, 0.02, MAT.mid, 0, -m.h / 2 - 0.36, 0, { seg: 1 });
  });
  U.rbox(desk, 1.15, 0.045, 0.32, 0.025, MAT.mid, 0, 1.08, 0.24, { seg: 2 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) U.box(desk, 0.1, 0.012, 0.1, U.neonMaterial(i === 1 ? A2 : A, 0.9), -0.36 + i * 0.36, 1.108, 0.16 + j * 0.13, { cast: false });
  U.rbox(desk, 0.16, 0.05, 0.24, 0.03, MAT.black, 1.05, 1.09, 0.2, { seg: 2 });
  U.cylinder(desk, 0.085, 0.075, 0.19, MAT.pink, -0.95, 1.15, 0.17, { seg: 18 });
  U.torus(desk, 0.075, 0.02, MAT.pink, -0.86, 1.15, 0.17, { ts: 20, rs: 6 });
  // desk glow
  const deskGlow = U.glowSprite(A2, 2.6, 0.2);
  deskGlow.position.set(0, 1.65, 0.05);
  desk.add(deskGlow);

  // archive boxes + spy camera on tripod, left front
  const archive = new THREE.Group();
  archive.position.set(-4.3, 0.06, -4.15);
  g.add(archive);
  for (let i = 0; i < 3; i++) {
    U.rbox(archive, 0.82, 0.44, 0.62, 0.05, i % 2 ? MAT.lavender : MAT.cream, -0.3 + (i % 2) * 0.08, 0.23 + i * 0.45, (i % 2) * 0.06, { ry: (i - 1) * 0.16, seg: 2 });
    U.rbox(archive, 0.45, 0.14, 0.02, 0.02, MAT.violet, -0.3 + (i % 2) * 0.08, 0.23 + i * 0.45, -0.32 + (i % 2) * 0.06, { ry: (i - 1) * 0.16, seg: 1 });
  }
  // tripod
  const cam = new THREE.Group();
  cam.position.set(0.8, 0, -0.35);
  archive.add(cam);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    U.cylinder(cam, 0.03, 0.04, 1.55, MAT.metal, Math.cos(a) * 0.21, 0.72, Math.sin(a) * 0.21, { rx: Math.sin(a) * 0.34, rz: -Math.cos(a) * 0.34, seg: 8 });
  }
  U.sphere(cam, 0.09, MAT.metal, 0, 1.42, 0, { ws: 14, hs: 10 });
  const camHead = new THREE.Group();
  camHead.position.set(0, 1.62, 0);
  camHead.rotation.y = 0.5;
  cam.add(camHead);
  U.rbox(camHead, 0.44, 0.26, 0.32, 0.06, MAT.mid, 0, 0, 0, { seg: 2 });
  U.cylinder(camHead, 0.11, 0.13, 0.18, MAT.black, 0, 0, -0.24, { rx: PI / 2, seg: 20 });
  U.torus(camHead, 0.115, 0.02, U.neonMaterial(A2, 1.9), 0, 0, -0.335, { ts: 24, rs: 6, cast: false });
  U.sphere(camHead, 0.065, U.neonMaterial(A2, 1.8), 0, 0, -0.33, { ws: 10, hs: 8, cast: false });
  U.sphere(camHead, 0.04, U.neonMaterial('#ff6f9f', 2.2), 0.15, 0.1, 0.12, { ws: 8, hs: 6, cast: false });
  U.cylinder(camHead, 0.015, 0.015, 0.4, MAT.metal, 0.18, 0.16, 0.08, { seg: 6 });

  // coffee corner, right front
  const coffee = new THREE.Group();
  coffee.position.set(4.15, 0.06, -4.12);
  coffee.rotation.y = 0.28;
  g.add(coffee);
  U.rbox(coffee, 1.02, 0.07, 0.7, 0.04, MAT.cream, 0, 0.86, 0, { seg: 2 });
  U.rbox(coffee, 0.9, 0.05, 0.6, 0.03, MAT.lavender, 0, 0.32, 0, { seg: 2 });
  for (const sx of [-0.43, 0.43]) for (const sz of [-0.27, 0.27]) U.cylinder(coffee, 0.03, 0.03, 0.86, MAT.metal, sx, 0.43, sz, { seg: 8 });
  // espresso machine
  U.rbox(coffee, 0.5, 0.5, 0.42, 0.07, MAT.mid, -0.2, 1.14, 0, { seg: 2 });
  U.rbox(coffee, 0.54, 0.08, 0.46, 0.04, MAT.metal, -0.2, 1.42, 0, { seg: 2 });
  U.box(coffee, 0.42, 0.1, 0.04, MAT.black, -0.2, 1.19, -0.22, { cast: false });
  U.cylinder(coffee, 0.055, 0.045, 0.09, MAT.black, -0.3, 1.05, -0.27, { rx: PI / 2, seg: 12 });
  U.cylinder(coffee, 0.055, 0.045, 0.09, MAT.black, -0.1, 1.05, -0.27, { rx: PI / 2, seg: 12 });
  U.cylinder(coffee, 0.075, 0.06, 0.1, MAT.pink, -0.3, 0.95, -0.3, { seg: 14 });
  U.cylinder(coffee, 0.075, 0.06, 0.1, MAT.cream, -0.1, 0.95, -0.3, { seg: 14 });
  U.sphere(coffee, 0.05, U.neonMaterial('#ff7fae', 2.0), -0.2, 1.24, -0.225, { ws: 10, hs: 8, cast: false });
  // mugs on the lower shelf
  ['#ffd0e6', '#bfe9ff', '#ffe3a1', '#d8c6ff'].forEach((c, i) => {
    U.cylinder(coffee, 0.07, 0.06, 0.13, new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.05 }), -0.3 + i * 0.2, 0.415, -0.18 + (i % 2) * 0.06, { seg: 14 });
  });
  // steam motes
  const steam = U.glowSprite('#ffffff', 0.9, 0.16);
  steam.position.set(-0.2, 1.62, 0);
  coffee.add(steam);
  room.steam = steam;
}

function starGeoFlat(outer = 0.2, inner = 0.085) {
  return new THREE.ShapeGeometry(starShape(5, outer, inner), 2);
}

function furnishKeiji(g, def, room, world) {
  const A = def.accent;
  const A2 = def.accent2;

  // weight bench, left back
  const gym = new THREE.Group();
  gym.position.set(-4.85, 0.06, -1.85);
  gym.rotation.y = 0.12;
  g.add(gym);
  U.rbox(gym, 0.74, 0.15, 2.0, 0.07, MAT.navy, 0, 0.62, 0.15, {});
  U.rbox(gym, 0.74, 0.14, 0.95, 0.07, MAT.navyLight, 0, 0.83, 0.72, { rx: 0.28 });
  U.box(gym, 0.52, 0.03, 1.7, U.neonMaterial(A, 1.4), 0, 0.705, 0.18, { cast: false, receive: false });
  for (const sz of [-0.55, 0.85]) {
    U.rbox(gym, 0.72, 0.5, 0.09, 0.03, MAT.metal, 0, 0.3, sz, { seg: 2 });
    U.rbox(gym, 0.96, 0.07, 0.14, 0.03, MAT.metal, 0, 0.05, sz, { seg: 2 });
  }
  // squat rack with barbell
  for (const sx of [-0.66, 0.66]) {
    U.rbox(gym, 0.1, 1.18, 0.1, 0.03, MAT.metal, sx, 0.6, -0.72, { seg: 2 });
    U.rbox(gym, 0.34, 0.07, 0.16, 0.03, MAT.metal, sx, 0.05, -0.72, { seg: 2 });
    U.rbox(gym, 0.14, 0.12, 0.2, 0.035, MAT.navyLight, sx, 1.11, -0.72, { seg: 2 });
  }
  U.cylinder(gym, 0.035, 0.035, 2.05, MAT.metal, 0, 1.2, -0.72, { rz: PI / 2, seg: 12 });
  for (const sx of [-0.83, 0.83]) {
    U.cylinder(gym, 0.3, 0.3, 0.1, MAT.black, sx, 1.2, -0.72, { rz: PI / 2, seg: 28 });
    U.torus(gym, 0.28, 0.03, U.neonMaterial(A, 1.7), sx, 1.2, -0.72, { ry: PI / 2, ts: 32, rs: 6, cast: false });
  }
  // dumbbells on the floor
  for (let i = 0; i < 3; i++) {
    const dg = new THREE.Group();
    dg.position.set(0.95, 0.14, 0.45 + i * 0.28);
    dg.rotation.y = 0.3 - i * 0.2;
    gym.add(dg);
    U.cylinder(dg, 0.035, 0.035, 0.5, MAT.metal, 0, 0, 0, { rz: PI / 2, seg: 10 });
    for (const sx of [-0.27, 0.27]) U.cylinder(dg, 0.115 + i * 0.015, 0.115 + i * 0.015, 0.12, MAT.navyLight, sx, 0, 0, { rz: PI / 2, seg: 16 });
  }

  // locker, right back
  const locker = new THREE.Group();
  locker.position.set(4.88, 0.06, -1.12);
  locker.rotation.y = -0.08;
  g.add(locker);
  U.rbox(locker, 1.56, 2.46, 0.74, 0.08, MAT.navy, 0, 1.28, 0, {});
  U.rbox(locker, 0.68, 2.22, 0.05, 0.03, MAT.navyLight, -0.36, 1.28, -0.385, { seg: 2 });
  U.rbox(locker, 0.68, 2.22, 0.05, 0.03, MAT.navyLight, 0.36, 1.28, -0.385, { seg: 2 });
  for (const sx of [-0.36, 0.36]) {
    for (let i = 0; i < 4; i++) U.box(locker, 0.4, 0.028, 0.025, MAT.black, sx, 1.86 + i * 0.09, -0.415, { cast: false });
    U.rbox(locker, 0.045, 0.32, 0.05, 0.02, MAT.gold, sx + (sx < 0 ? 0.22 : -0.22), 1.25, -0.43, { seg: 2 });
  }
  const star = U.addMesh(locker, starGeoFlat(0.2, 0.085), MAT.gold, -0.36, 1.28, -0.425, { cast: false, rx: 0, ry: PI });
  star.material = MAT.gold;
  // "03" plate on the right door
  const { canvas: plateC, ctx: plateX } = U.makeCanvas(128, 128);
  plateX.fillStyle = '#ffd166';
  plateX.font = '700 86px "Space Grotesk", sans-serif';
  plateX.textAlign = 'center';
  plateX.textBaseline = 'middle';
  plateX.fillText('03', 64, 68);
  const plateTex = makeSignTexture(plateC);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, toneMapped: true, fog: false }));
  plate.position.set(0.36, 1.5, -0.418);
  plate.rotation.y = 0;
  locker.add(plate);
  // feet
  for (const sx of [-0.62, 0.62]) for (const sz of [-0.26, 0.26]) U.cylinder(locker, 0.055, 0.07, 0.12, MAT.gold, sx, 0.06, sz, { seg: 10 });
  // revolving patrol beacon on top
  const beaconBase = U.cylinder(locker, 0.22, 0.26, 0.08, MAT.metal, 0, 2.55, 0, { seg: 20 });
  void beaconBase;
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.84, 0);
  locker.add(beaconGroup);
  const beaconRed = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 10, 0, PI), holoFaceMat('#ff5f7a', 0.75));
  beaconRed.rotation.y = 0;
  beaconGroup.add(beaconRed);
  const beaconBlue = beaconRed.clone();
  beaconBlue.material = holoFaceMat('#6fa8ff', 0.7);
  beaconBlue.rotation.y = PI;
  beaconGroup.add(beaconBlue);
  const beaconGlow = U.glowSprite('#ff7a92', 1.7, 0.45);
  beaconGroup.add(beaconGlow);
  room.beacon = { group: beaconGroup, glow: beaconGlow.material };
  // security camera on the locker corner
  const secCam = new THREE.Group();
  secCam.position.set(0.72, 2.58, -0.38);
  secCam.rotation.y = -0.5;
  secCam.rotation.x = 0.22;
  locker.add(secCam);
  U.rbox(secCam, 0.34, 0.2, 0.24, 0.05, MAT.cream, 0, 0, 0, { seg: 2 });
  U.cylinder(secCam, 0.07, 0.085, 0.16, MAT.black, 0, -0.02, -0.18, { rx: PI / 2, seg: 16 });
  U.sphere(secCam, 0.045, U.neonMaterial('#ff6f8f', 2.2), 0.11, 0.075, -0.11, { ws: 8, hs: 6, cast: false });

  // traffic cones, left front
  const cones = new THREE.Group();
  cones.position.set(-4.38, 0.06, -4.12);
  g.add(cones);
  for (const [cx, cz, s] of [[-0.26, 0.12, 1], [0.3, -0.28, 0.92], [0.05, 0.48, 0.8]]) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    cg.scale.setScalar(s);
    cones.add(cg);
    U.rbox(cg, 0.56, 0.07, 0.56, 0.03, MAT.dark, 0, 0.035, 0, { seg: 2 });
    U.addMesh(cg, new THREE.ConeGeometry(0.27, 0.74, 22, 1), MAT.coral, 0, 0.44, 0, {});
    U.torus(cg, 0.155, 0.038, MAT.cream, 0, 0.44, 0, { rx: PI / 2, ts: 24, rs: 8, cast: false });
    U.torus(cg, 0.2, 0.03, MAT.cream, 0, 0.26, 0, { rx: PI / 2, ts: 24, rs: 8, cast: false });
  }

  // donut + evidence table, right front
  const table = new THREE.Group();
  table.position.set(4.22, 0.06, -4.14);
  g.add(table);
  U.cylinder(table, 0.6, 0.6, 0.07, MAT.cream, 0, 0.73, 0, { seg: 36 });
  U.torus(table, 0.6, 0.032, MAT.gold, 0, 0.73, 0, { rx: PI / 2, ts: 40, rs: 8 });
  U.cylinder(table, 0.06, 0.06, 0.68, MAT.metal, 0, 0.36, 0, { seg: 14 });
  U.cylinder(table, 0.34, 0.4, 0.06, MAT.metal, 0, 0.03, 0, { seg: 28 });
  // donut box
  const box = new THREE.Group();
  box.position.set(-0.1, 0.84, 0.02);
  box.rotation.y = 0.35;
  table.add(box);
  U.rbox(box, 0.54, 0.13, 0.4, 0.04, MAT.pinkSoft, 0, 0.065, 0, { seg: 2 });
  U.rbox(box, 0.56, 0.035, 0.42, 0.03, MAT.pink, 0, 0.2, 0.14, { rx: -0.9, seg: 2 });
  const icing = ['#ff8fc8', '#8a5a44', '#ffe6a8'];
  for (let i = 0; i < 3; i++) {
    const d = U.torus(box, 0.085, 0.045, new THREE.MeshStandardMaterial({ color: icing[i], roughness: 0.55, emissive: icing[i], emissiveIntensity: 0.12 }), -0.15 + i * 0.15, 0.17, -0.02 + (i % 2) * 0.07, { rx: PI / 2, ts: 22, rs: 10 });
    d.castShadow = false;
  }
  // handcuffs
  U.torus(table, 0.115, 0.028, MAT.gold, 0.34, 0.8, 0.2, { rx: PI / 2, ts: 24, rs: 8 });
  U.torus(table, 0.115, 0.028, MAT.gold, 0.5, 0.8, 0.04, { rx: PI / 2, ts: 24, rs: 8 });
  U.torus(table, 0.04, 0.02, MAT.gold, 0.42, 0.8, 0.12, { rx: PI / 2, ts: 14, rs: 6 });
  // coffee mug
  U.cylinder(table, 0.085, 0.075, 0.18, MAT.navyLight, -0.35, 0.86, -0.28, { seg: 18 });
  U.torus(table, 0.07, 0.022, MAT.navyLight, -0.26, 0.86, -0.28, { ts: 20, rs: 6 });
  // little "中級" desk sign
  const { canvas: sc, ctx: sx } = U.makeCanvas(256, 96);
  sx.fillStyle = '#ffd166';
  sx.font = '900 54px "Chiron GoRound TC", "Noto Sans TC", sans-serif';
  sx.textAlign = 'center';
  sx.textBaseline = 'middle';
  sx.fillText('中級監獄', 128, 50);
  const sTex = makeSignTexture(sc);
  const sMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.21), new THREE.MeshBasicMaterial({ map: sTex, transparent: true, side: THREE.DoubleSide, toneMapped: true, fog: false }));
  sMesh.position.set(0.05, 0.93, -0.32);
  sMesh.rotation.y = 0;
  table.add(sMesh);
  U.rbox(table, 0.6, 0.035, 0.07, 0.02, MAT.gold, 0.05, 0.795, -0.32, { seg: 1 });
}

// ── Public builder ─────────────────────────────────────────────────────────
export function buildRooms(scene, world) {
  const rooms = [];
  ROOM_DEFS.forEach((def, index) => {
    const frame = roomFrame(index);
    const group = new THREE.Group();
    group.position.set(frame.center.x, 0, frame.center.z);
    group.rotation.y = frame.rotY;
    group.name = `room-${index}`;
    scene.add(group);
    const room = { index, def, frame, group, spinners: [], glassMeshes: [] };
    buildShell(room, def, index);

    // hologram
    const holoRoot = new THREE.Group();
    holoRoot.position.set(0, 2.6, -1.78);
    group.add(holoRoot);
    let holo;
    if (index === 0) holo = buildHoloLabor(holoRoot, def);
    else if (index === 1) holo = buildHoloGlobe(holoRoot, def);
    else holo = buildHoloShield(holoRoot, def);
    room.holo = holo;

    // props
    if (index === 0) furnishYumi(group, def, room, world);
    else if (index === 1) furnishIntel(group, def, room, world);
    else furnishKeiji(group, def, room, world);

    room.update = (t) => {
      holo.update(t);
      for (const s of room.spinners) s.mesh.rotation.z = t * s.speed;
      if (room.blinker) {
        const k = Math.pow(0.5 + 0.5 * Math.sin(t * room.blinker.speed + room.blinker.phase), 5);
        room.blinker.mat.color.setRGB(0.5 + 1.8 * k, 0.25 + 0.55 * k, 0.4 + 0.75 * k);
        room.blinker.halo.opacity = 0.12 + 0.6 * k;
      }
      if (room.beacon) {
        room.beacon.group.rotation.y = t * 2.2;
        room.beacon.glow.opacity = 0.32 + 0.2 * Math.sin(t * 4.4);
      }
      if (room.steam) {
        room.steam.position.y = 1.62 + Math.sin(t * 1.8) * 0.08;
        room.steam.material.opacity = 0.11 + 0.07 * Math.sin(t * 1.3);
      }
      if (room.holoHalo) room.holoHalo.material.opacity = 0.2 + 0.05 * Math.sin(t * 2.2 + index);
      room.workHolo.material.opacity = 0.86 + 0.08 * Math.sin(t * 5.0 + index);
    };
    rooms.push(room);
  });
  return rooms;
}
