// The world around the three offices: night sky, skyline, deck, fountain, lobby and sakura trees.
import * as THREE from 'three';
import {
  FLOOR,
  ROOM_DEFS,
  superellipsePoint,
  mulberry32,
} from './config.js';
import * as U from './three-utils.js';
import { drawCompanySign, makeFloorTexture, drawWelcomeMat, makeSignTexture } from './textures.js';

const TAU = Math.PI * 2;

// ── Sky, moon and stars ────────────────────────────────────────────────────
function buildSky(scene, world) {
  scene.background = new THREE.Color(0x05040f);
  scene.fog = new THREE.FogExp2(0x0c0824, 0.0042);

  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x030210) },
      uMid: { value: new THREE.Color(0x160c3e) },
      uHorizon: { value: new THREE.Color(0x5c2a6e) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.10, 0.20, h));
        col = mix(col, uTop, smoothstep(0.10, 0.62, h));
        float band = sin(d.x * 9.0 + d.z * 6.0 + h * 22.0) * 0.5 + 0.5;
        float band2 = sin(d.x * 17.0 - d.z * 11.0 - h * 31.0) * 0.5 + 0.5;
        float aur = smoothstep(0.04, 0.24, h) * (1.0 - smoothstep(0.28, 0.6, h));
        col += vec3(0.16, 0.045, 0.24) * band * band2 * aur * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(340, 32, 24), domeMat);
  dome.renderOrder = -30;
  dome.frustumCulled = false;
  scene.add(dome);

  // Stars
  const starTex = U.softCircleTexture(64);
  const count = 620;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const rng = mulberry32(424242);
  const palette = [new THREE.Color('#ffffff'), new THREE.Color('#ffd6ef'), new THREE.Color('#bfe5ff'), new THREE.Color('#ffe6b8')];
  for (let i = 0; i < count; i++) {
    const az = rng() * TAU;
    const y = 0.03 + rng() * 0.97;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const rad = 300;
    pos[i * 3] = Math.cos(az) * r * rad;
    pos[i * 3 + 1] = y * rad;
    pos[i * 3 + 2] = Math.sin(az) * r * rad;
    const c = palette[Math.floor(rng() * palette.length)];
    const b = 0.45 + rng() * 0.55;
    col[i * 3] = c.r * b;
    col[i * 3 + 1] = c.g * b;
    col[i * 3 + 2] = c.b * b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      size: 1.6,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
      sizeAttenuation: true,
    })
  );
  stars.frustumCulled = false;
  scene.add(stars);
  world.stars = stars;

  // Moon with a pastel halo
  const moonPos = new THREE.Vector3(-68, 78, -190);
  const halo = U.glowSprite(0xff8fd0, 120, 0.26, starTex);
  halo.position.copy(moonPos);
  scene.add(halo);
  const halo2 = U.glowSprite(0xc9b8ff, 56, 0.35, starTex);
  halo2.position.copy(moonPos);
  scene.add(halo2);
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(10.5, 64),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1fb').multiplyScalar(1.35), fog: false, toneMapped: false })
  );
  moon.position.copy(moonPos);
  moon.lookAt(0, 10, 0);
  scene.add(moon);
  // crescent cut-out (a soft shadow disc) for a more designed silhouette
  const bite = new THREE.Mesh(
    new THREE.CircleGeometry(9.2, 64),
    new THREE.MeshBasicMaterial({ color: 0x1a0f45, fog: false, toneMapped: false })
  );
  bite.position.copy(moonPos);
  bite.lookAt(0, 10, 0);
  bite.translateX(5.2);
  bite.translateY(2.4);
  bite.position.add(new THREE.Vector3(0, 0, 0.2));
  scene.add(bite);
  world.moon = { moon, bite, halo, halo2 };
}

// ── Night city ─────────────────────────────────────────────────────────────
function makeWindowTexture(seed, palette) {
  const { canvas, ctx } = U.makeCanvas(128, 256);
  const rng = mulberry32(seed);
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#0d0a24');
  bg.addColorStop(1, '#080614');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 256);

  const cols = 8;
  const rows = 20;
  const cw = 128 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const rowMood = rng();
    for (let c = 0; c < cols; c++) {
      const lit = rowMood > 0.18 && rng() < (rowMood > 0.78 ? 0.82 : 0.4);
      if (!lit) {
        ctx.fillStyle = 'rgba(120, 130, 200, 0.07)';
      } else {
        const p = palette[Math.floor(rng() * palette.length)];
        const a = 0.35 + rng() * 0.6;
        ctx.fillStyle = U.hexToRgba(p, a);
      }
      ctx.fillRect(c * cw + 2.5, r * rh + 2.2, cw - 5, rh - 4.6);
    }
  }
  // a couple of dark equipment floors
  ctx.fillStyle = 'rgba(4, 3, 14, 0.7)';
  ctx.fillRect(0, 256 * 0.42, 128, 10);
  return U.canvasTexture(canvas, { anisotropy: 4 });
}

function buildCity(scene, world) {
  const rng = mulberry32(88112233);
  const palettes = [
    ['#ffd39c', '#ffe9c8', '#ffb3c9', '#a9e6ff'],
    ['#9fe4ff', '#c9d4ff', '#ffd0ee', '#ffffff'],
    ['#ff9ed2', '#ffc6e4', '#ffe3a8', '#b7c9ff'],
    ['#c4b5ff', '#ffe4b8', '#a8ecff', '#ffd0e2'],
  ];
  const textures = palettes.map((p, i) => makeWindowTexture(700 + i * 37, p));
  const sideMats = textures.map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: 1.15,
        roughness: 0.75,
        metalness: 0.25,
        color: 0xffffff,
      })
  );
  const topMat = new THREE.MeshStandardMaterial({ color: 0x0b0a20, roughness: 0.8, metalness: 0.3 });
  const crownColors = ['#ff8fc8', '#8f9dff', '#8fe8ff', '#ffd166', '#c9a6ff'];
  const city = new THREE.Group();
  city.name = 'city';
  scene.add(city);
  world.blinkers = [];

  const glowTex = U.softCircleTexture(64);

  for (let i = 0; i < 34; i++) {
    const r = 43 + rng() * 96;
    const angle = (i / 34) * TAU + (rng() - 0.5) * 0.38;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const w = 4.6 + rng() * 6.4;
    const d = 4.6 + rng() * 6.4;
    const north = z < -14;
    let topY;
    if (r > 92) topY = -2 + rng() * 22;
    else if (north) topY = -5 + rng() * 17;
    else topY = -25 + rng() * 12;
    topY = Math.max(-28, Math.min(24, topY));
    const height = 135;
    const mat = sideMats[Math.floor(rng() * sideMats.length)];
    const tower = new THREE.Group();
    tower.position.set(x, topY, z);
    tower.rotation.y = (rng() - 0.5) * 0.7;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), [mat, mat, topMat, topMat, mat, mat]);
    body.position.y = -height / 2;
    tower.add(body);

    // stepped crown
    if (rng() < 0.55) {
      const cw = w * (0.45 + rng() * 0.2);
      const cd = d * (0.45 + rng() * 0.2);
      const ch = 4 + rng() * 10;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), [mat, mat, topMat, topMat, mat, mat]);
      cap.position.y = ch / 2;
      tower.add(cap);
    }

    // neon crown / vertical ribbon
    const neonColor = crownColors[Math.floor(rng() * crownColors.length)];
    if (rng() < 0.5) {
      const nm = U.neonMaterial(neonColor, 1.9, 1);
      const t = 0.16;
      const strips = [
        [w + 0.18, t, t, 0, 0.26, d / 2 + 0.04],
        [w + 0.18, t, t, 0, 0.26, -d / 2 - 0.04],
        [t, t, d + 0.18, w / 2 + 0.04, 0.26, 0],
        [t, t, d + 0.18, -w / 2 - 0.04, 0.26, 0],
      ];
      for (const [sw, sh, sd, sx, sy, sz] of strips) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), nm);
        strip.position.set(sx, sy, sz);
        tower.add(strip);
      }
    } else if (rng() < 0.65) {
      const nm = U.neonMaterial(neonColor, 1.6, 1);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, w * 2.2, 0.14), nm);
      strip.position.set(w / 2 + 0.02, 4, d / 2 + 0.02);
      tower.add(strip);
    }

    // antenna + blinking beacon
    if (rng() < 0.55) {
      const ah = 4 + rng() * 7;
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.14, ah, 6),
        new THREE.MeshStandardMaterial({ color: 0x2a2444, roughness: 0.5, metalness: 0.6 })
      );
      mast.position.y = ah / 2 + 0.2;
      tower.add(mast);
      const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5f8f').multiplyScalar(2.2), toneMapped: false, fog: false });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), beaconMat);
      beacon.position.y = ah + 0.3;
      tower.add(beacon);
      const halo = U.glowSprite(0xff6f9f, 3.6, 0.55, glowTex);
      halo.position.y = ah + 0.3;
      tower.add(halo);
      world.blinkers.push({ mat: beaconMat, halo: halo.material, phase: rng() * TAU, speed: 0.8 + rng() * 1.4 });
    }

    city.add(tower);
  }

  // Soft clouds drifting below the deck
  const cloudCanvas = U.makeCanvas(256, 128);
  {
    const { ctx } = cloudCanvas;
    for (const [cx, cy, r] of [
      [70, 74, 46],
      [120, 62, 54],
      [176, 72, 50],
      [215, 84, 34],
      [40, 88, 32],
      [145, 84, 62],
    ]) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.32)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
  const cloudTex = U.canvasTexture(cloudCanvas.canvas, { anisotropy: 2 });
  const cloudColors = ['#ff9fd4', '#b3b7ff', '#a9e4ff', '#e3b8ff'];
  const clouds = [];
  for (let i = 0; i < 14; i++) {
    const a = rng() * TAU;
    const r = 34 + rng() * 72;
    const mat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: cloudColors[i % cloudColors.length],
      transparent: true,
      opacity: 0.1 + rng() * 0.13,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    const s = 34 + rng() * 44;
    sp.scale.set(s * 1.7, s * 0.85, 1);
    sp.position.set(Math.cos(a) * r, -18 + rng() * 22, Math.sin(a) * r - 8);
    city.add(sp);
    clouds.push({ sprite: sp, baseX: sp.position.x, baseZ: sp.position.z, phase: rng() * TAU, drift: 0.5 + rng() * 1.2 });
  }
  world.clouds = clouds;

  // distant floating lanterns
  const lanterns = [];
  for (let i = 0; i < 16; i++) {
    const a = rng() * TAU;
    const r = 27 + rng() * 38;
    const sp = U.glowSprite(i % 3 === 0 ? 0xffb3d9 : i % 3 === 1 ? 0xa9d8ff : 0xffe1a6, 1.5 + rng() * 1.6, 0.5, glowTex);
    sp.position.set(Math.cos(a) * r, 3 + rng() * 15, Math.sin(a) * r);
    city.add(sp);
    lanterns.push({ sprite: sp, baseY: sp.position.y, phase: rng() * TAU });
  }
  world.lanterns = lanterns;
}

// ── Deck, railing, entrance bridge and arch ────────────────────────────────
function perimeterPoints(rx, rz, count, a0 = 0, a1 = TAU) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = a0 + ((a1 - a0) * i) / (count - (Math.abs(a1 - a0 - TAU) < 1e-6 ? 0 : 1));
    const p = superellipsePoint(a, rx, rz, FLOOR.cz);
    pts.push(new THREE.Vector3(p.x, 0, p.z));
  }
  return pts;
}

function ribbonGeometry(points, y0, y1) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    positions.push(p.x, y0, p.z, p.x, y1, p.z);
    uvs.push(i / (points.length - 1), 0, i / (points.length - 1), 1);
    if (i < points.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function buildDeck(scene, world) {
  const deck = new THREE.Group();
  deck.name = 'deck';
  scene.add(deck);

  const shape = U.superellipseShape(FLOOR.rx, FLOOR.rz, FLOOR.n, FLOOR.cz, 200);

  // slab
  const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.95, bevelEnabled: false, curveSegments: 4 });
  slabGeo.rotateX(-Math.PI / 2);
  slabGeo.translate(0, -0.93, 0);
  const slabTop = new THREE.MeshStandardMaterial({ color: 0x181330, roughness: 0.55, metalness: 0.3 });
  const slabSide = new THREE.MeshStandardMaterial({
    color: 0x1b1438,
    roughness: 0.34,
    metalness: 0.55,
    emissive: 0x3a1b63,
    emissiveIntensity: 0.4,
  });
  const slab = new THREE.Mesh(slabGeo, [slabTop, slabSide]);
  slab.receiveShadow = true;
  deck.add(slab);

  // top floor
  const floorGeo = new THREE.ShapeGeometry(shape);
  floorGeo.rotateX(-Math.PI / 2);
  {
    const pos = floorGeo.attributes.position;
    const uv = floorGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      uv.setXY(i, (x + FLOOR.rx) / (2 * FLOOR.rx), (z - (FLOOR.cz - FLOOR.rz)) / (2 * FLOOR.rz));
    }
    uv.needsUpdate = true;
  }
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: makeFloorTexture(),
    color: 0xffffff,
    roughness: 0.33,
    metalness: 0.3,
    clearcoat: 0.85,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.9,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = 0.03;
  floor.receiveShadow = true;
  floor.name = 'floor';
  deck.add(floor);
  world.floor = floor;

  // inlay neon ring around the fountain
  const ringMatPink = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff9ed4').multiplyScalar(1.5),
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const ring1 = new THREE.Mesh(new THREE.RingGeometry(5.47, 5.63, 128), ringMatPink);
  ring1.rotation.x = -Math.PI / 2;
  ring1.position.y = 0.04;
  deck.add(ring1);
  const ring2 = new THREE.Mesh(
    new THREE.RingGeometry(5.86, 5.93, 128),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#a9e8ff').multiplyScalar(1.2),
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.y = 0.04;
  deck.add(ring2);
  world.scanRing = { mat: ringMatPink, base: 0.5 };

  // glowing door guide strips
  world.doorStrips = [];
  ROOM_DEFS.forEach((def) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(def.accent).multiplyScalar(1.7),
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.25), mat);
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = -(Math.PI / 2 + def.angle);
    const rr = 6.34;
    strip.position.set(Math.cos(def.angle) * rr, 0.042, Math.sin(def.angle) * rr);
    deck.add(strip);
    world.doorStrips.push({ mat, base: 0.55, phase: def.angle });
  });

  // entrance gap & perimeter rail
  const gap = 0.075;
  const rxRail = FLOOR.rx - 0.22;
  const rzRail = FLOOR.rz - 0.22;
  const aStart = Math.PI / 2 + gap;
  const aEnd = Math.PI / 2 + TAU - gap;
  const railPts = perimeterPoints(rxRail, rzRail, 150, aStart, aEnd);
  const railGroup = new THREE.Group();
  deck.add(railGroup);

  const topRailPts = railPts.map((p) => new THREE.Vector3(p.x, 1.08, p.z));
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xd8c9ff,
    roughness: 0.24,
    metalness: 0.85,
    emissive: 0x6f5bff,
    emissiveIntensity: 0.22,
  });
  const topRail = new THREE.Mesh(U.tubeFromPoints(topRailPts, 0.05, false, 220, 6), railMat);
  railGroup.add(topRail);
  const bottomRail = U.neonTube(railGroup, railPts.map((p) => new THREE.Vector3(p.x, 0.13, p.z)), 0.045, '#ff8fc8', 1.7, false, 220);
  bottomRail.castShadow = false;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9ccff,
    transparent: true,
    opacity: 0.075,
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.2,
  });
  const glassRibbon = new THREE.Mesh(ribbonGeometry(railPts, 0.16, 1.04), glassMat);
  glassRibbon.renderOrder = 2;
  railGroup.add(glassRibbon);

  for (let i = 0; i < railPts.length; i += 9) {
    const p = railPts[i];
    U.cylinder(railGroup, 0.035, 0.045, 1.07, railMat, p.x, 0.54, p.z, { seg: 8, cast: false });
  }

  // entrance bridge
  const bridge = new THREE.Group();
  deck.add(bridge);
  const bridgeFloor = U.box(
    bridge,
    8.6,
    0.24,
    3.6,
    new THREE.MeshPhysicalMaterial({ color: 0x201946, roughness: 0.32, metalness: 0.35, clearcoat: 0.7, envMapIntensity: 0.8 }),
    0,
    -0.1,
    29.55
  );
  bridgeFloor.receiveShadow = true;
  // bridge neon edges
  for (const sx of [-4.25, 4.25]) {
    U.box(bridge, 0.08, 0.05, 3.5, U.neonMaterial('#ff8fc8', 1.9), sx, 0.035, 29.55, { cast: false, receive: false });
  }
  for (let i = 0; i < 4; i++) {
    U.box(bridge, 3.8, 0.03, 0.07, U.neonMaterial('#a5e8ff', 1.1), 0, 0.035, 28.4 + i * 0.85, {
      cast: false,
      receive: false,
      scale: [1 - i * 0.12, 1, 1],
    });
  }

  // welcome mat
  const matCanvas = drawWelcomeMat();
  const matTex = makeSignTexture(matCanvas);
  const welcomeMat = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.98),
    new THREE.MeshBasicMaterial({
      map: matTex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  );
  welcomeMat.rotation.x = -Math.PI / 2;
  welcomeMat.position.set(0, 0.05, 25.9);
  deck.add(welcomeMat);

  // entrance gate pillars + floating arch
  const gatePts = [superellipsePoint(Math.PI / 2 - gap, FLOOR.rx - 0.05, FLOOR.rz - 0.05, FLOOR.cz), superellipsePoint(Math.PI / 2 + gap, FLOOR.rx - 0.05, FLOOR.rz - 0.05, FLOOR.cz)];
  const gateZ = gatePts[0].z;
  const gateX = Math.abs(gatePts[0].x) + 0.25;
  const pearl = new THREE.MeshPhysicalMaterial({
    color: 0xffeef9,
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.8,
    emissive: 0xff7cbb,
    emissiveIntensity: 0.18,
  });
  for (const sx of [-gateX, gateX]) {
    U.cylinder(deck, 0.2, 0.3, 3.5, pearl, sx, 1.75, gateZ, { seg: 20 });
    for (const yy of [0.28, 1.1, 2.15, 3.42]) U.torus(deck, 0.26, 0.045, U.neonMaterial('#ff8fc8', 2.1), sx, yy, gateZ, { rx: Math.PI / 2, ts: 28, rs: 8 });
    const orb = U.sphere(deck, 0.24, U.neonMaterial('#ffe4f4', 2.2), sx, 3.72, gateZ, { ws: 20, hs: 14, cast: false });
    orb.castShadow = false;
    const halo = U.glowSprite(0xff9fda, 2.6, 0.6);
    halo.position.set(sx, 3.72, gateZ);
    deck.add(halo);
  }
  const archPts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const a = Math.PI * (1 - t);
    archPts.push(new THREE.Vector3(Math.cos(a) * gateX, 3.5 + Math.sin(a) * 1.35, gateZ));
  }
  U.neonTube(deck, archPts, 0.075, '#ff8fc8', 2.15, false, 48);
  U.neonTube(deck, archPts.map((p) => new THREE.Vector3(p.x, p.y - 0.15, p.z - 0.02)), 0.03, '#ffe6a8', 1.5, false, 48);

  world.deck = deck;
}

// ── Central fountain ───────────────────────────────────────────────────────
function makeWaterMaterial(colorA, colorB) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uA: { value: new THREE.Color(colorA) },
      uB: { value: new THREE.Color(colorB) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uA;
      uniform vec3 uB;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float a = atan(vUv.y - 0.5, vUv.x - 0.5);
        float ripple = sin(d * 34.0 - uTime * 2.6 + sin(a * 5.0 + uTime * 0.6) * 1.2);
        float ripple2 = sin(d * 17.0 - uTime * 1.4 + a * 3.0);
        float foam = smoothstep(0.35, 0.95, ripple * 0.5 + 0.5) * 0.32 + 0.12;
        vec3 col = mix(uA, uB, clamp(0.5 + 0.5 * sin(a + uTime * 0.35 + d * 3.0), 0.0, 1.0));
        col = col * 0.62 + vec3(0.2, 0.17, 0.26) * foam + vec3(0.08, 0.07, 0.12) * max(ripple2, 0.0);
        float alpha = smoothstep(1.0, 0.86, d) * (0.8 + 0.1 * ripple2);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function buildFountain(scene, world) {
  const fountain = new THREE.Group();
  fountain.name = 'fountain';
  scene.add(fountain);
  world.fountain = fountain;

  const pearl = new THREE.MeshPhysicalMaterial({
    color: 0xfff0fa,
    roughness: 0.3,
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.2,
    emissive: 0xff86c4,
    emissiveIntensity: 0.045,
    envMapIntensity: 0.8,
  });
  const deep = new THREE.MeshStandardMaterial({ color: 0x241c46, roughness: 0.32, metalness: 0.45 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd8a6, roughness: 0.22, metalness: 0.9 });
  const pinkNeon = U.neonMaterial('#ff8fc8', 1.6);
  const cyanNeon = U.neonMaterial('#93e9ff', 1.45);

  // basin
  U.cylinder(fountain, 3.22, 3.38, 0.55, pearl, 0, 0.275, 0, { seg: 72 });
  U.torus(fountain, 3.16, 0.12, pearl, 0, 0.56, 0, { rx: Math.PI / 2, ts: 96, rs: 12 });
  U.torus(fountain, 3.22, 0.055, pinkNeon, 0, 0.66, 0, { rx: Math.PI / 2, ts: 96, rs: 8, cast: false });
  const innerWall = U.addMesh(
    fountain,
    new THREE.CylinderGeometry(2.9, 2.9, 0.44, 64, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x2a204e, roughness: 0.35, metalness: 0.4, side: THREE.DoubleSide }),
    0,
    0.34,
    0,
    { cast: false }
  );
  innerWall.receiveShadow = true;
  // glowing floor ring inside basin
  U.torus(fountain, 2.75, 0.035, cyanNeon, 0, 0.2, 0, { rx: Math.PI / 2, ts: 80, rs: 6, cast: false });

  // water
  const waterMat = makeWaterMaterial('#ff8fc8', '#7fdcff');
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5.84, 5.84), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.57;
  water.renderOrder = 3;
  fountain.add(water);

  // pedestal
  U.cylinder(fountain, 0.52, 0.86, 1.15, pearl, 0, 1.06, 0, { seg: 32 });
  U.torus(fountain, 0.66, 0.07, gold, 0, 1.66, 0, { rx: Math.PI / 2, ts: 40, rs: 8 });
  // upper bowl (lathe)
  const bowlPts = [
    new THREE.Vector2(0.38, 0.0),
    new THREE.Vector2(0.82, 0.08),
    new THREE.Vector2(1.18, 0.26),
    new THREE.Vector2(1.46, 0.46),
    new THREE.Vector2(1.54, 0.54),
    new THREE.Vector2(1.48, 0.56),
    new THREE.Vector2(1.22, 0.34),
    new THREE.Vector2(0.78, 0.18),
    new THREE.Vector2(0.32, 0.12),
  ];
  const bowl = U.addMesh(fountain, new THREE.LatheGeometry(bowlPts, 56), pearl, 0, 1.85, 0, {});
  bowl.material.side = THREE.DoubleSide;
  U.torus(fountain, 1.5, 0.055, pinkNeon, 0, 2.41, 0, { rx: Math.PI / 2, ts: 72, rs: 8, cast: false });
  const waterMat2 = makeWaterMaterial('#ffd0ea', '#a6efff');
  const water2 = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), waterMat2);
  water2.rotation.x = -Math.PI / 2;
  water2.position.y = 2.395;
  water2.renderOrder = 3;
  fountain.add(water2);
  U.cylinder(fountain, 0.12, 0.2, 0.24, gold, 0, 2.44, 0, { seg: 16 });

  // koi fish
  const koi = [];
  const koiColors = ['#ff9d6e', '#fff0f5', '#ffd36e'];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const c = koiColors[i];
    U.sphere(g, 0.17, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.05, emissive: c, emissiveIntensity: 0.28 }), 0, 0, 0, { scale: [0.72, 0.5, 1.55], cast: false });
    U.addMesh(g, new THREE.ConeGeometry(0.12, 0.26, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, transparent: true, opacity: 0.82, emissive: c, emissiveIntensity: 0.2 }), 0, 0, -0.34, { rx: -Math.PI / 2, scale: [1, 1, 0.35], cast: false });
    U.sphere(g, 0.06, new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffc7de', emissiveIntensity: 0.4 }), 0.11, 0.015, 0.22, { cast: false });
    g.scale.setScalar(1.15);
    fountain.add(g);
    koi.push({ group: g, radius: 1.45 + i * 0.42, speed: 0.42 - i * 0.11, phase: i * 2.1 + 0.4, dir: i % 2 ? -1 : 1 });
  }

  // floating petals / lily pads
  for (let i = 0; i < 6; i++) {
    const a = i * 1.13 + 0.4;
    const rr = 1.2 + (i % 3) * 0.55;
    const pad = U.addMesh(
      fountain,
      new THREE.CircleGeometry(0.16 + (i % 2) * 0.05, 14),
      new THREE.MeshStandardMaterial({ color: i % 2 ? '#ffb4d6' : '#ffd9ea', emissive: '#ff86c2', emissiveIntensity: 0.32, roughness: 0.6, side: THREE.DoubleSide }),
      Math.cos(a) * rr,
      0.59,
      Math.sin(a) * rr * 0.85,
      { rx: -Math.PI / 2, rz: a, cast: false }
    );
    pad.scale.set(1, 0.72, 1);
  }

  // spray particles
  const COUNT = 330;
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const parts = [];
  const cA = new THREE.Color('#fff7fd');
  const cB = new THREE.Color('#ffa9dc');
  const cC = new THREE.Color('#a9efff');
  const rng = mulberry32(998811);
  const resetParticle = (p, scatter) => {
    if (rng() < 0.55) {
      p.x = (rng() - 0.5) * 0.16;
      p.y = 2.52;
      p.z = (rng() - 0.5) * 0.16;
      const a = rng() * TAU;
      const sp = rng() * 0.5;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 3.0 + rng() * 1.5;
      p.life = 0;
      p.max = 1.5 + rng() * 0.8;
    } else {
      const a = Math.floor(rng() * 6) * (TAU / 6) + (rng() - 0.5) * 0.5;
      const rr = 1.42 + rng() * 0.12;
      p.x = Math.cos(a) * rr;
      p.y = 2.42;
      p.z = Math.sin(a) * rr;
      const sp = 0.7 + rng() * 0.7;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 1.25 + rng() * 1.0;
      p.life = 0;
      p.max = 1.3 + rng() * 0.7;
    }
    if (scatter) p.life = rng() * p.max;
  };
  for (let i = 0; i < COUNT; i++) {
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, delay: rng() * 1.2 };
    resetParticle(p, true);
    p.life -= p.delay;
    parts.push(p);
    const c = i % 3 === 0 ? cC : i % 3 === 1 ? cB : cA;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sprayGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const spray = new THREE.Points(
    sprayGeo,
    new THREE.PointsMaterial({
      size: 0.125,
      map: U.softCircleTexture(64),
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      sizeAttenuation: true,
      fog: false,
    })
  );
  spray.frustumCulled = false;
  fountain.add(spray);

  const update = (t, dt) => {
    waterMat.uniforms.uTime.value = t;
    waterMat2.uniforms.uTime.value = t;
    for (const k of koi) {
      const a = k.phase + t * k.speed * k.dir;
      k.group.position.set(Math.cos(a) * k.radius, 0.595 + Math.sin(t * 2.4 + k.phase) * 0.015, Math.sin(a) * k.radius * 0.92);
      k.group.rotation.y = -a + (k.dir > 0 ? 0 : Math.PI);
    }
    for (let i = 0; i < COUNT; i++) {
      const p = parts[i];
      p.life += dt;
      if (p.life < 0) {
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        continue;
      }
      if (p.life > p.max || p.y < 0.57) {
        resetParticle(p, false);
      } else {
        p.vy -= 4.8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
    }
    sprayGeo.attributes.position.needsUpdate = true;
  };
  world.updaters.push({ fn: update, needsDt: true });
}

// ── Reception lobby ────────────────────────────────────────────────────────
function annularSector(r0, r1, a0, a1, cx, cz, segments = 40) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = a0 + ((a1 - a0) * i) / segments;
    const x = cx + r1 * Math.cos(a);
    const z = cz + r1 * Math.sin(a);
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  for (let i = segments; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / segments;
    const x = cx + r0 * Math.cos(a);
    const z = cz + r0 * Math.sin(a);
    shape.lineTo(x, -z);
  }
  shape.closePath();
  return shape;
}

function makeSofa(color, accent, cushion) {
  const g = new THREE.Group();
  const velvet = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.02 });
  const velvetDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.82), roughness: 0.82 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.62, emissive: accent, emissiveIntensity: 0.08 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8c4a2, roughness: 0.28, metalness: 0.85 });
  const base = U.rbox(g, 3.3, 0.34, 1.08, 0.14, velvetDark, 0, 0.33, 0, {});
  base.castShadow = true;
  U.rbox(g, 3.12, 0.24, 0.92, 0.11, cushion, 0, 0.6, 0.05, {});
  for (const cx of [-1.0, 0, 1.0]) U.rbox(g, 0.96, 0.18, 0.86, 0.09, cushion, cx, 0.76, 0.08, {});
  U.rbox(g, 3.3, 0.9, 0.34, 0.15, velvet, 0, 0.95, -0.42, { rx: -0.12 });
  U.rbox(g, 0.32, 0.74, 1.02, 0.13, velvet, -1.56, 0.7, 0.0, {});
  U.rbox(g, 0.32, 0.74, 1.02, 0.13, velvet, 1.56, 0.7, 0.0, {});
  // pillows
  U.rbox(g, 0.56, 0.5, 0.18, 0.09, accentMat, -0.86, 0.98, -0.14, { rx: -0.25, rz: 0.14 });
  U.rbox(g, 0.52, 0.46, 0.17, 0.085, accentMat, 0.82, 0.96, -0.14, { rx: -0.3, rz: -0.16 });
  // legs
  for (const sx of [-1.42, 1.42]) for (const sz of [-0.4, 0.4]) U.cylinder(g, 0.045, 0.06, 0.2, gold, sx, 0.1, sz, { seg: 10 });
  // neon underglow
  U.box(g, 3.0, 0.04, 0.05, U.neonMaterial(accent, 1.8), 0, 0.14, 0.56, { cast: false, receive: false });
  return g;
}

function buildLobby(scene, world) {
  const lobby = new THREE.Group();
  lobby.name = 'lobby';
  scene.add(lobby);
  world.lobby = lobby;

  // reception counter arc (local group at world 0, 0, 16.6; θ from +Z toward +X)
  const cGroup = new THREE.Group();
  cGroup.position.set(0, 0, 16.6);
  lobby.add(cGroup);
  const sector = annularSector(3.25, 4.35, 38, 142, 0, 16.6, 44);
  const counterGeo = new THREE.ExtrudeGeometry(sector, { depth: 1.05, bevelEnabled: false, curveSegments: 6 });
  counterGeo.rotateX(-Math.PI / 2);
  const cream = new THREE.MeshPhysicalMaterial({
    color: 0xf3cfe3,
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.7,
    clearcoatRoughness: 0.24,
    emissive: 0xff7cbc,
    emissiveIntensity: 0.03,
  });
  const counter = new THREE.Mesh(counterGeo, cream);
  counter.castShadow = true;
  counter.receiveShadow = true;
  cGroup.add(counter);

  // counter top slab
  const topSector = annularSector(3.14, 4.47, 38, 142, 0, 16.6, 44);
  const topGeo = new THREE.ExtrudeGeometry(topSector, { depth: 0.1, bevelEnabled: false, curveSegments: 6 });
  topGeo.rotateX(-Math.PI / 2);
  const topMat = new THREE.MeshPhysicalMaterial({
    color: 0xeec2dc,
    roughness: 0.18,
    metalness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.8,
  });
  const top = new THREE.Mesh(topGeo, topMat);
  top.position.y = 1.05;
  top.castShadow = true;
  top.receiveShadow = true;
  cGroup.add(top);

  // fluted ribs on the front
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xfff4fb, roughness: 0.44, metalness: 0.08 });
  const ribMat2 = new THREE.MeshStandardMaterial({ color: 0xffc7e3, roughness: 0.46, metalness: 0.08 });
  const ribCount = 26;
  for (let i = 0; i < ribCount; i++) {
    const a = -0.86 + (1.72 * i) / (ribCount - 1);
    const r = 4.37;
    const rib = U.rbox(cGroup, 0.105, 0.82, 0.06, 0.025, i % 2 ? ribMat : ribMat2, r * Math.sin(a), 0.56, r * Math.cos(a), { seg: 2 });
    rib.rotation.y = a;
    rib.castShadow = false;
  }
  // neon rings along the counter
  U.neonArc(cGroup, 4.4, 0.11, -0.9, 0.9, '#ff8fc8', 0.045, 1.5, 44);
  U.neonArc(cGroup, 4.47, 1.1, -0.9, 0.9, '#ffb9dd', 0.028, 0.95, 44);
  // a dim light band on the inner face
  U.neonArc(cGroup, 3.2, 0.96, -0.84, 0.84, '#a9e8ff', 0.022, 0.85, 36);

  // reception items on top (local y = 1.15)
  const ry = 1.16;
  // holo terminal
  const termGroup = new THREE.Group();
  const aTerm = -0.52;
  termGroup.position.set(3.82 * Math.sin(aTerm), ry, 3.82 * Math.cos(aTerm));
  termGroup.rotation.y = aTerm + 0.25;
  cGroup.add(termGroup);
  U.cylinder(termGroup, 0.1, 0.16, 0.12, new THREE.MeshStandardMaterial({ color: 0x2a2148, roughness: 0.3, metalness: 0.6 }), 0, 0.06, 0, { seg: 16 });
  U.cylinder(termGroup, 0.035, 0.045, 0.36, new THREE.MeshStandardMaterial({ color: 0xe8c4a2, roughness: 0.25, metalness: 0.85 }), 0, 0.28, 0, { seg: 10 });
  const termCanvas = U.makeCanvas(512, 320);
  {
    const { ctx } = termCanvas;
    const bg = ctx.createLinearGradient(0, 0, 512, 320);
    bg.addColorStop(0, 'rgba(24, 15, 52, 0.95)');
    bg.addColorStop(1, 'rgba(58, 28, 86, 0.9)');
    ctx.fillStyle = bg;
    U.roundRect(ctx, 8, 8, 496, 304, 30);
    ctx.fill();
    ctx.strokeStyle = '#ff9fd2';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ffd6ec';
    ctx.font = '600 26px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('RECEPTION // 接待中', 42, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '700 56px "Chiron GoRound TC", "Noto Sans TC", sans-serif';
    ctx.fillText('請在此等候', 42, 146);
    ctx.fillStyle = 'rgba(190, 230, 255, 0.75)';
    ctx.font = '500 24px "Space Grotesk", sans-serif';
    ctx.fillText('ALL SLAVES ARE BUSY AT THE MOMENT', 42, 206);
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 5; i++) ctx.fillRect(42 + i * 34, 244, 22, 22);
  }
  const termTex = makeSignTexture(termCanvas.canvas);
  const termScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 0.66),
    new THREE.MeshBasicMaterial({ map: termTex, transparent: true, toneMapped: false, side: THREE.DoubleSide, fog: false })
  );
  termScreen.position.set(0, 0.86, 0.02);
  termScreen.rotation.x = -0.12;
  termGroup.add(termScreen);

  // bell
  const aBell = 0.52;
  const bellGroup = new THREE.Group();
  bellGroup.position.set(3.82 * Math.sin(aBell), ry, 3.82 * Math.cos(aBell));
  cGroup.add(bellGroup);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd08a, roughness: 0.2, metalness: 0.92 });
  U.addMesh(bellGroup, new THREE.SphereGeometry(0.2, 20, 12, 0, TAU, 0, Math.PI / 2), gold, 0, 0.02, 0, { scale: [1, 0.85, 1] });
  U.cylinder(bellGroup, 0.22, 0.22, 0.04, gold, 0, 0.02, 0, { seg: 24 });
  U.sphere(bellGroup, 0.05, gold, 0, 0.2, 0, { ws: 12, hs: 8 });
  // tiny plant
  const aPlant = 0.05;
  const pot = new THREE.Group();
  pot.position.set(3.95 * Math.sin(aPlant), ry, 3.95 * Math.cos(aPlant));
  cGroup.add(pot);
  U.cylinder(pot, 0.15, 0.11, 0.24, new THREE.MeshStandardMaterial({ color: 0xffd9ea, roughness: 0.5 }), 0, 0.12, 0, { seg: 16 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x86e6c0, roughness: 0.6, emissive: 0x3daf8b, emissiveIntensity: 0.1 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    U.sphere(pot, 0.12, leafMat, Math.cos(a) * 0.1, 0.36 + (i % 2) * 0.06, Math.sin(a) * 0.1, { scale: [0.6, 1, 0.35], ws: 10, hs: 8 });
  }

  // company sign (floating holo sign above counter)
  const signCanvas = U.makeCanvas(1536, 448);
  drawCompanySign(signCanvas.ctx, 1536, 448, world._companyName || '超級奴役所');
  const signTex = makeSignTexture(signCanvas.canvas);
  const signMat = new THREE.MeshBasicMaterial({
    map: signTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: true,
    fog: false,
  });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 2.28), signMat);
  signMesh.renderOrder = 5;
  const signGroup = new THREE.Group();
  signGroup.position.set(0, 6.1, 16.9);
  signGroup.add(signMesh);
  const signHalo = U.glowSprite(0xff8fc8, 9.6, 0.1);
  signHalo.position.set(0, 0, -0.4);
  signGroup.add(signHalo);
  lobby.add(signGroup);
  world.companySign = {
    group: signGroup,
    mesh: signMesh,
    canvas: signCanvas.canvas,
    ctx: signCanvas.ctx,
    texture: signTex,
    setText(text) {
      drawCompanySign(signCanvas.ctx, 1536, 448, text);
      signTex.needsUpdate = true;
    },
  };

  // sofas + coffee tables on both sides of the foyer
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0xf8d7ea, roughness: 0.8 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0xffe8f3, roughness: 0.85 });
  const sofaL = makeSofa(0xf0c4df, 0xff8fc8, 0xffe6f2);
  sofaL.position.set(-8.85, 0, 20.3);
  sofaL.rotation.y = Math.PI / 2;
  lobby.add(sofaL);
  const sofaR = makeSofa(0xf0c4df, 0x8f9dff, 0xffe6f2);
  sofaR.position.set(8.85, 0, 20.3);
  sofaR.rotation.y = -Math.PI / 2;
  lobby.add(sofaR);
  void sofaMat;
  void cushionMat;

  const glassTop = new THREE.MeshPhysicalMaterial({ color: 0xffd9ee, roughness: 0.12, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.72, envMapIntensity: 1.3 });
  for (const sx of [-6.55, 6.55]) {
    const tg = new THREE.Group();
    tg.position.set(sx, 0, 20.3);
    lobby.add(tg);
    U.cylinder(tg, 0.62, 0.62, 0.06, glassTop, 0, 0.56, 0, { seg: 32 });
    U.torus(tg, 0.62, 0.028, gold, 0, 0.56, 0, { rx: Math.PI / 2, ts: 36, rs: 6 });
    U.cylinder(tg, 0.07, 0.07, 0.52, gold, 0, 0.27, 0, { seg: 12 });
    U.cylinder(tg, 0.3, 0.36, 0.05, gold, 0, 0.025, 0, { seg: 24 });
    // tiny vase with blossoms
    U.cylinder(tg, 0.07, 0.1, 0.2, new THREE.MeshStandardMaterial({ color: 0xbfe9ff, roughness: 0.25, metalness: 0.2 }), 0.16, 0.7, 0.05, { seg: 14 });
    for (let i = 0; i < 3; i++) {
      U.sphere(tg, 0.085, new THREE.MeshStandardMaterial({ color: i ? 0xffb3d6 : 0xffe2f0, roughness: 0.6, emissive: 0xff86c2, emissiveIntensity: 0.16 }), 0.16 + Math.cos(i * 2.1) * 0.09, 0.88 + i * 0.035, 0.05 + Math.sin(i * 2.1) * 0.09, { ws: 12, hs: 8 });
    }
  }

  // small floor lamp orbs beside the sofas
  for (const [sx, sz] of [[-10.9, 18.2], [10.9, 18.2], [-10.9, 22.3], [10.9, 22.3]]) {
    U.cylinder(lobby, 0.05, 0.09, 1.35, railMetal(), sx, 0.68, sz, { seg: 10, cast: false });
    const orb = U.sphere(lobby, 0.19, U.neonMaterial('#ffe0f1', 1.9), sx, 1.48, sz, { ws: 16, hs: 12, cast: false });
    orb.castShadow = false;
    const halo = U.glowSprite(0xffa4d8, 1.9, 0.42);
    halo.position.set(sx, 1.48, sz);
    lobby.add(halo);
  }
}

function railMetal() {
  return new THREE.MeshStandardMaterial({ color: 0xd8c9ff, roughness: 0.24, metalness: 0.85, emissive: 0x6f5bff, emissiveIntensity: 0.2 });
}

// ── Sakura trees and drifting petals ───────────────────────────────────────
function makeSakura(scale, seed) {
  const g = new THREE.Group();
  const rng = mulberry32(seed);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7b567c, roughness: 0.72, metalness: 0.05 });
  const trunk = U.cylinder(g, 0.2, 0.34, 2.0, trunkMat, 0, 1.0, 0, { seg: 12 });
  trunk.rotation.z = 0.06;
  const branch1 = U.cylinder(g, 0.11, 0.17, 1.45, trunkMat, -0.4, 2.25, 0.05, { seg: 10, rz: 0.72, rx: 0.12, cast: true });
  branch1.castShadow = true;
  U.cylinder(g, 0.1, 0.16, 1.3, trunkMat, 0.42, 2.3, -0.05, { seg: 10, rz: -0.68, rx: -0.14, cast: true });
  U.cylinder(g, 0.07, 0.12, 1.0, trunkMat, 0.08, 2.7, 0.25, { seg: 8, rx: -0.55, rz: 0.08 });

  const pinks = ['#ff9cc9', '#ffb7d9', '#ffd4e8', '#ff8fc0', '#ffe2f0'];
  const clusters = [
    [-1.05, 2.95, 0.1, 0.78],
    [-0.5, 3.25, 0.35, 0.74],
    [0.15, 3.45, -0.1, 0.86],
    [0.85, 3.15, 0.15, 0.76],
    [1.25, 2.8, -0.1, 0.62],
    [-0.1, 2.95, 0.7, 0.66],
    [0.45, 3.0, -0.62, 0.68],
    [-0.72, 2.72, -0.45, 0.6],
    [0.1, 3.82, 0.12, 0.58],
  ];
  for (const [x, y, z, r] of clusters) {
    const col = pinks[Math.floor(rng() * pinks.length)];
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72, metalness: 0, emissive: col, emissiveIntensity: 0.24 });
    const blob = U.addMesh(g, new THREE.IcosahedronGeometry(r, 1), m, x, y, z, { scale: [1.12, 0.9, 1.05] });
    blob.rotation.set(rng() * 3, rng() * 3, rng() * 3);
  }
  // hanging glow lanterns
  for (const [x, z, len] of [[-0.7, 0.45, 0.5], [0.8, 0.4, 0.35], [0.1, -0.6, 0.42]]) {
    U.cylinder(g, 0.012, 0.012, len, trunkMat, x, 2.72 - len / 2, z, { seg: 6, cast: false });
    const orb = U.sphere(g, 0.1, U.neonMaterial('#ffe2b0', 2.0), x, 2.7 - len, z, { ws: 12, hs: 10, cast: false });
    orb.castShadow = false;
    const halo = U.glowSprite(0xffc98a, 1.05, 0.45);
    halo.position.set(x, 2.7 - len, z);
    g.add(halo);
  }
  const halo = U.glowSprite(0xff7fc0, 3.6, 0.22);
  halo.position.set(0, 3.0, 0);
  g.add(halo);
  g.scale.setScalar(scale);
  return g;
}

function makePlanter(scene, world, x, z, scale, seed, accent = '#ff8fc8') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xffeef8, roughness: 0.34, metalness: 0.1, clearcoat: 0.6, emissive: accent, emissiveIntensity: 0.08 });
  U.cylinder(g, 1.18 * scale, 1.34 * scale, 0.5, pearl, 0, 0.25, 0, { seg: 28 });
  U.cylinder(g, 1.06 * scale, 1.06 * scale, 0.08, new THREE.MeshStandardMaterial({ color: 0x2a1f3e, roughness: 0.9 }), 0, 0.49, 0, { seg: 24 });
  U.torus(g, 1.2 * scale, 0.04, U.neonMaterial(accent, 1.8), 0, 0.42, 0, { rx: Math.PI / 2, ts: 44, rs: 6, cast: false });
  const tree = makeSakura(scale, seed);
  tree.position.y = 0.46;
  g.add(tree);
  // fallen petals on the rim
  const rng = mulberry32(seed + 3);
  for (let i = 0; i < 9; i++) {
    const a = rng() * TAU;
    const rr = 0.55 + rng() * 0.5;
    U.addMesh(g, new THREE.CircleGeometry(0.07, 8), new THREE.MeshBasicMaterial({ color: '#ffc2de', transparent: true, opacity: 0.85, side: THREE.DoubleSide }), Math.cos(a) * rr * scale, 0.545, Math.sin(a) * rr * scale, { rx: -Math.PI / 2, rz: rng() * 3, cast: false });
  }
  return g;
}

function buildTrees(scene, world) {
  makePlanter(scene, world, -13.5, 24.7, 1.0, 901, '#ff8fc8');
  makePlanter(scene, world, 13.5, 24.7, 1.0, 902, '#8f9dff');
  // trees in the gaps between rooms, behind the offices
  const backA = -Math.PI / 6;
  const backB = (7 * Math.PI) / 6;
  makePlanter(scene, world, Math.cos(backA) * 21.7, Math.sin(backA) * 21.7, 1.2, 903, '#ffd166');
  makePlanter(scene, world, Math.cos(backB) * 21.7, Math.sin(backB) * 21.7, 1.2, 904, '#ff8fc8');

  // drifting petals
  const COUNT = 90;
  const rng = mulberry32(5150);
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const seeds = [];
  const c1 = new THREE.Color('#ffb7da');
  const c2 = new THREE.Color('#ffe0ef');
  for (let i = 0; i < COUNT; i++) {
    const d = {
      x: (rng() - 0.5) * 34,
      z: 18 + (rng() - 0.5) * 22,
      y: 0.5 + rng() * 6,
      fall: 0.18 + rng() * 0.28,
      sway: 0.4 + rng() * 0.9,
      phase: rng() * TAU,
      drift: 0.2 + rng() * 0.5,
    };
    seeds.push(d);
    pos[i * 3] = d.x;
    pos[i * 3 + 1] = d.y;
    pos[i * 3 + 2] = d.z;
    const c = i % 2 ? c1 : c2;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const petals = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.22,
      map: U.softCircleTexture(48),
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false,
      sizeAttenuation: true,
      fog: false,
    })
  );
  petals.frustumCulled = false;
  scene.add(petals);
  world.petals = petals;
  world.updaters.push({
    fn: (t) => {
      const p = geo.attributes.position.array;
      for (let i = 0; i < COUNT; i++) {
        const d = seeds[i];
        p[i * 3] = d.x + Math.sin(t * d.sway + d.phase) * 1.1 + t * d.drift * 0.4;
        p[i * 3 + 1] = ((d.y - t * d.fall) % 6.4 + 6.4) % 6.4 + 0.25;
        p[i * 3 + 2] = d.z + Math.cos(t * d.sway * 0.8 + d.phase) * 0.7;
      }
      geo.attributes.position.needsUpdate = true;
    },
    needsDt: false,
  });
}

function addAmbientLights(scene, world) {
  const hemi = new THREE.HemisphereLight(0xbcd0ff, 0xff9bd0, 0.5);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe8fb, 1.25);
  key.position.set(-15, 36, 24);
  key.target.position.set(0, 0, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(world.lowPower ? 1024 : 2048, world.lowPower ? 1024 : 2048);
  key.shadow.camera.left = -27;
  key.shadow.camera.right = 27;
  key.shadow.camera.top = 30;
  key.shadow.camera.bottom = -24;
  key.shadow.camera.near = 5;
  key.shadow.camera.far = 95;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = 3;
  scene.add(key);
  scene.add(key.target);
  world.keyLight = key;

  const rim = new THREE.DirectionalLight(0x7fdcff, 0.45);
  rim.position.set(22, 18, -24);
  rim.target.position.set(0, 1, 0);
  scene.add(rim);
  scene.add(rim.target);

  const lobbyLight = new THREE.PointLight(0xff9fd4, 4.5, 16, 2);
  lobbyLight.position.set(0, 4.6, 19.5);
  scene.add(lobbyLight);
  const fountainLight = new THREE.PointLight(0x93e6ff, 6, 14, 2);
  fountainLight.position.set(0, 2.2, 0.2);
  scene.add(fountainLight);
  const entryLight = new THREE.PointLight(0xffc2e4, 5, 12, 2);
  entryLight.position.set(0, 3.2, 26.2);
  scene.add(entryLight);
  world.lobbyLight = lobbyLight;
  world.fountainLight = fountainLight;
}

export function buildWorld(scene, opts = {}) {
  const world = {
    lowPower: !!opts.lowPower,
    updaters: [],
    blinkers: [],
    _companyName: opts.companyName || '超級奴役所',
  };
  addAmbientLights(scene, world);
  buildSky(scene, world);
  buildCity(scene, world);
  buildDeck(scene, world);
  buildFountain(scene, world);
  buildLobby(scene, world);
  buildTrees(scene, world);

  world.update = (t, dt, reduced) => {
    for (const u of world.updaters) u.fn(t, dt);
    // neon breathing
    const pulse = 0.86 + 0.14 * Math.sin(t * 1.8);
    if (world.scanRing) world.scanRing.mat.opacity = world.scanRing.base * pulse;
    for (const d of world.doorStrips) d.mat.opacity = d.base * (0.72 + 0.28 * Math.sin(t * 1.5 + d.phase));
    for (const b of world.blinkers) {
      const k = Math.pow(0.5 + 0.5 * Math.sin(t * b.speed + b.phase), 6);
      b.mat.color.setRGB(0.9 + 2.2 * k, 0.25 + 0.7 * k, 0.42 + 1.1 * k);
      b.halo.opacity = 0.18 + 0.62 * k;
    }
    for (const c of world.clouds) {
      c.sprite.position.x = c.baseX + Math.sin(t * 0.05 + c.phase) * c.drift * 3.2;
    }
    for (const l of world.lanterns) {
      l.sprite.position.y = l.baseY + Math.sin(t * 0.5 + l.phase) * 0.5;
    }
    if (world.companySign) {
      world.companySign.group.position.y = 6.1 + Math.sin(t * 0.9) * 0.09;
    }
  };
  return world;
}
