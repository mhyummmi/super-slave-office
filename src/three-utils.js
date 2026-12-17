// Small Three.js construction helpers shared by the world, rooms and mice.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const TAU = Math.PI * 2;
export const UP = new THREE.Vector3(0, 1, 0);

export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

export function canvasTexture(canvas, { srgb = true, anisotropy = 8, flipY = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.flipY = flipY;
  tex.needsUpdate = true;
  return tex;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function hexToRgba(hex, alpha = 1) {
  const c = new THREE.Color(hex);
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Boosted, un-tonemapped material for bloom-friendly neon tubes.
export function neonMaterial(hex, power = 2.2, opacity = 1) {
  const color = new THREE.Color(hex).multiplyScalar(power);
  const mat = new THREE.MeshBasicMaterial({
    color,
    toneMapped: false,
    transparent: opacity < 1,
    opacity,
    fog: false,
  });
  return mat;
}

export function stdMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.08, ...opts });
}

export function physMat(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.3,
    metalness: 0.15,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
    ...opts,
  });
}

export function addMesh(parent, geometry, material, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  if (opts.scale) {
    if (Array.isArray(opts.scale)) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    else mesh.scale.setScalar(opts.scale);
  }
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = opts.receive !== false;
  if (opts.name) mesh.name = opts.name;
  if (opts.order !== undefined) mesh.renderOrder = opts.order;
  parent.add(mesh);
  return mesh;
}

export function box(parent, w, h, d, material, x, y, z, opts = {}) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z, opts);
}

export function rbox(parent, w, h, d, r, material, x, y, z, opts = {}) {
  const radius = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  return addMesh(
    parent,
    new RoundedBoxGeometry(w, h, d, opts.seg || 3, Math.max(0.005, radius)),
    material,
    x,
    y,
    z,
    opts
  );
}

export function cylinder(parent, rt, rb, h, material, x, y, z, opts = {}) {
  return addMesh(parent, new THREE.CylinderGeometry(rt, rb, h, opts.seg || 24, 1, !!opts.open), material, x, y, z, opts);
}

export function sphere(parent, radius, material, x, y, z, opts = {}) {
  return addMesh(parent, new THREE.SphereGeometry(radius, opts.ws || 24, opts.hs || 16), material, x, y, z, opts);
}

export function torus(parent, radius, tube, material, x, y, z, opts = {}) {
  return addMesh(
    parent,
    new THREE.TorusGeometry(radius, tube, opts.rs || 10, opts.ts || 48, opts.arc || TAU),
    material,
    x,
    y,
    z,
    opts
  );
}

export function capsule(parent, radius, length, material, x, y, z, opts = {}) {
  return addMesh(parent, new THREE.CapsuleGeometry(radius, length, 5, 12), material, x, y, z, opts);
}

export function tubeFromPoints(points, radius, closed = false, tubular = 64, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, tubular, radius, radial, closed);
}

export function neonTube(parent, points, radius, color, power = 2.2, closed = false, tubular = 48, opacity = 1) {
  const geo = tubeFromPoints(points, radius, closed, tubular, 6);
  const mesh = new THREE.Mesh(geo, neonMaterial(color, power, opacity));
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

// Room-local arc helpers (x = r sinθ, z = r cosθ; θ=π points to local -Z, the doorway).
export function arcPoints(radius, y, theta0, theta1, segments = 32) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = theta0 + ((theta1 - theta0) * i) / segments;
    pts.push(new THREE.Vector3(radius * Math.sin(t), y, radius * Math.cos(t)));
  }
  return pts;
}

export function neonArc(parent, radius, y, theta0, theta1, color, tube = 0.055, power = 2.4, segments = 40) {
  const pts = arcPoints(radius, y, theta0, theta1, segments);
  return neonTube(parent, pts, tube, color, power, false, segments, 1);
}

export function arcStripGeometry(radius, y0, y1, theta0, theta1, segments = 40) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const t = theta0 + (theta1 - theta0) * f;
    const x = radius * Math.sin(t);
    const z = radius * Math.cos(t);
    positions.push(x, y0, z, x, y1, z);
    uvs.push(f, 0, f, 1);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function superellipseShape(rx, rz, n, cz, count = 160) {
  const shape = new THREE.Shape();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const e = 2 / n;
    const x = rx * Math.sign(c) * Math.abs(c) ** e;
    const z = cz + rz * Math.sign(s) * Math.abs(s) ** e;
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  shape.closePath();
  return shape;
}

export function softCircleTexture(size = 128, core = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,.45)') {
  const { canvas, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, core);
  g.addColorStop(0.28, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvasTexture(canvas, { anisotropy: 2 });
}

export function glowSprite(color, size, opacity = 0.55, tex = null) {
  const map = tex || softCircleTexture();
  const mat = new THREE.SpriteMaterial({
    map,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(size, size, 1);
  return sprite;
}

export function setShadow(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.isMesh || o.isLine || o.isPoints) {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.map && m.map.dispose) m.map.dispose();
        m.dispose();
      }
    }
  });
}
