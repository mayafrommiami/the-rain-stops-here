// Lighting: a richer, time-of-day and weather aware light rig.
//
//  - Light rig: hemisphere sky/ground, warm key sun (shadow caster), cool rim,
//    a low warm bounce fill, and an ambient tint. Every district starts from
//    its own environment colours (REGION_SPECS[id].environment) and palette,
//    then the clock and the weather front shift intensity, colour, fog,
//    background, sky glow and exposure: golden hour, blue hour, night, rain
//    and storm fronts each read differently without changing what a district is.
//  - Lantern accents: for the loaded district, every lamp gets an additive
//    halo sprite at its glass and a soft light pool on the ground below, and
//    every other bright emissive bead (fairy bulbs, crystals, gauges) joins one
//    Points glow cloud. They fade up at dusk and in rain, and stay out of the
//    way at midday.
//  - Mist shafts: a few slow additive smudges drifting high over the far side
//    of the district, tinted with the district's glow colour.
//  - Grade overlay: a DOM vignette + warm/cool wash over the canvas (cheap,
//    no post-processing pass, works under the orthographic camera) with
//    values that follow the same time/weather curves.
//  - Opening rain: the first evening at the Last Platform is a steady drizzle
//    until the 18:12 signal has been answered (presentation only).
import * as THREE from 'three';
import { weatherAt } from '../sim/clock.js';
import { REGIONS } from '../content/world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

// Keyframes over the hour of day. Intensities are multipliers on the rig's
// neutral values; colours are tints the district identity is blended toward.
const C = (hex) => new THREE.Color(hex);
const NIGHT = {
  key: 0.20, hemi: 0.64, rim: 0.82, amb: 0.56, expo: 0.96, fog: 1.22, lamp: 1.0, cool: 0.66,
  keyC: C(0x93a4e2), skyC: C(0x0e1634), horC: C(0x262f5c), glowC: C(0x7a86d0), rimC: C(0x7d95e8),
};
const TOD = [
  { h: 0.0, ...NIGHT },
  { h: 4.8, ...NIGHT },
  {
    h: 6.0, key: 0.78, hemi: 1.0, rim: 0.95, amb: 0.75, expo: 1.03, fog: 1.2, lamp: 0.4, cool: 0.28,
    keyC: C(0xffaa6a), skyC: C(0x3a4a88), horC: C(0xf2a47e), glowC: C(0xffc07e), rimC: C(0x9ab4ea),
  },
  {
    h: 8.0, key: 0.96, hemi: 1.05, rim: 1.04, amb: 0.9, expo: 1.06, fog: 1.0, lamp: 0.06, cool: 0.05,
    keyC: C(0xfff0d2), skyC: C(0x2f4f8a), horC: C(0xe8c9a8), glowC: C(0xffe6b0), rimC: C(0x9fc8de),
  },
  {
    h: 12.5, key: 1.0, hemi: 1.08, rim: 1.06, amb: 0.92, expo: 1.09, fog: 0.96, lamp: 0.0, cool: 0.0,
    keyC: C(0xfff4dc), skyC: C(0x2a5590), horC: C(0xe6d6b8), glowC: C(0xfff0c0), rimC: C(0x86c6e2),
  },
  {
    h: 16.2, key: 0.98, hemi: 1.04, rim: 1.04, amb: 0.9, expo: 1.06, fog: 1.02, lamp: 0.1, cool: 0.03,
    keyC: C(0xffe6b8), skyC: C(0x2e4f86), horC: C(0xf0c090), glowC: C(0xffe2a0), rimC: C(0x90c4dc),
  },
  {
    // Golden hour: where the opening (17:10 to 18:12) sits. A deeper amber key
    // against a cooler rim and a clearer fog so the warm/cool contrast pops.
    h: 17.5, key: 0.98, hemi: 1.0, rim: 1.12, amb: 0.82, expo: 1.08, fog: 1.06, lamp: 0.66, cool: 0.12,
    keyC: C(0xff9c52), skyC: C(0x38387e), horC: C(0xff9860), glowC: C(0xffc66e), rimC: C(0x8ea6ea),
  },
  {
    h: 18.4, key: 0.82, hemi: 0.9, rim: 1.12, amb: 0.74, expo: 1.03, fog: 1.12, lamp: 0.9, cool: 0.26,
    keyC: C(0xff8c4a), skyC: C(0x262a66), horC: C(0xe87a5c), glowC: C(0xffab64), rimC: C(0x8a9ce8),
  },
  {
    // Blue hour.
    h: 19.4, key: 0.48, hemi: 0.76, rim: 1.06, amb: 0.64, expo: 0.98, fog: 1.18, lamp: 1.0, cool: 0.44,
    keyC: C(0xc997c9), skyC: C(0x1a2154), horC: C(0x6a5a9c), glowC: C(0xc8a0e8), rimC: C(0x8fa6f0),
  },
  {
    h: 20.8, key: 0.26, hemi: 0.66, rim: 0.85, amb: 0.58, expo: 0.95, fog: 1.21, lamp: 1.0, cool: 0.62,
    keyC: C(0x93a4e2), skyC: C(0x0e1636), horC: C(0x2a3160), glowC: C(0x8a90d8), rimC: C(0x7d95e8),
  },
  { h: 22.5, ...NIGHT },
  { h: 24.0, ...NIGHT },
].map((k) => Object.freeze(k));

const COOL_WASH = C(0x93a9bd);
const STORM_WASH = C(0x7f93a3);
const WARM_BOUNCE = C(0xffb066);
const RAIN_WASH = C(0xdfeef5);
const RAIN_MIX = C(0x000000);

// Neutral rig values (the "clear midday" baseline the multipliers scale).
const BASE = { key: 3.1, hemi: 1.65, rim: 1.25, amb: 0.35, fill: 1.0 };

const NUM_FIELDS = ['key', 'hemi', 'rim', 'amb', 'expo', 'fog', 'lamp', 'cool'];
const COLOR_FIELDS = ['keyC', 'skyC', 'horC', 'glowC', 'rimC'];

// Scratch vectors for snapping the shadow camera to whole shadow-map texels.
const _shUp = new THREE.Vector3(0, 1, 0);
const _shZ = new THREE.Vector3();
const _shX = new THREE.Vector3();
const _shY = new THREE.Vector3();
const _shSnap = new THREE.Vector3();
const _sunDir = new THREE.Vector3();

// Quantise a world-space shadow centre to the shadow map's own texel lattice
// (in the light's view basis). three.js places the directional shadow camera
// at the light looking at the target, so moving the target by whole texels
// keeps every world point on the same shadow texel as the keeper walks: no
// sub-texel sliding, so thin leaning meshes (headstones, posts, rails) stop
// crawling and shimmering. The offset (ox, oy, oz) is the vector from the
// target up to the light and is left untouched, so the light direction is
// exactly the same as before.
function snapShadowTarget(tx, ty, tz, ox, oy, oz, shadow, out) {
  _shZ.set(ox, oy, oz);
  const len = _shZ.length() || 1;
  _shZ.multiplyScalar(1 / len);
  _shX.crossVectors(_shUp, _shZ);
  if (_shX.lengthSq() < 1e-8) _shX.set(1, 0, 0);
  _shX.normalize();
  _shY.crossVectors(_shZ, _shX);
  const cam = shadow.camera;
  const map = shadow.mapSize;
  const texelX = Math.max(1e-4, (cam.right - cam.left) / Math.max(1, map.x));
  const texelY = Math.max(1e-4, (cam.top - cam.bottom) / Math.max(1, map.y));
  // Project the target onto the light's view plane, round to texels, and add
  // the (sub-texel) correction back in world space.
  const lx = tx * _shX.x + ty * _shX.y + tz * _shX.z;
  const ly = tx * _shY.x + ty * _shY.y + tz * _shY.z;
  const dx = Math.round(lx / texelX) * texelX - lx;
  const dy = Math.round(ly / texelY) * texelY - ly;
  return out.set(
    tx + _shX.x * dx + _shY.x * dy,
    ty + _shX.y * dx + _shY.y * dy,
    tz + _shX.z * dx + _shY.z * dy,
  );
}

function sampleTod(hour, out) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < TOD.length - 2 && h >= TOD[i + 1].h) i += 1;
  const a = TOD[i];
  const b = TOD[i + 1];
  const t = clamp((h - a.h) / Math.max(1e-6, b.h - a.h), 0, 1);
  const s = t * t * (3 - 2 * t);
  for (const f of NUM_FIELDS) out[f] = a[f] + (b[f] - a[f]) * s;
  for (const f of COLOR_FIELDS) out[f].copy(a[f]).lerp(b[f], s);
  return out;
}

function makeTarget() {
  return {
    key: 1, hemi: 1, rim: 1, amb: 1, expo: 1, fog: 1, lamp: 0, cool: 0,
    keyC: new THREE.Color(), skyC: new THREE.Color(), horC: new THREE.Color(), glowC: new THREE.Color(), rimC: new THREE.Color(),
    keyI: BASE.key, hemiI: BASE.hemi, rimI: BASE.rim, ambI: BASE.amb, fillI: 0,
    exposure: 1.1, fogDensity: 0.012, sunEl: 0.2, sev: 0, stars: 0,
    keyCol: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), rimCol: new THREE.Color(),
    ambCol: new THREE.Color(), fillCol: new THREE.Color(), fogCol: new THREE.Color(), bgCol: new THREE.Color(),
    skyTop: new THREE.Color(), skyHor: new THREE.Color(), skyGlow: new THREE.Color(), moteCol: new THREE.Color(),
    gradeTint: [255, 205, 150], gradeA: 0.08, gradeEdge: [10, 8, 24], gradeB: 0.3,
  };
}

const copyTarget = (dst, src) => {
  for (const k of Object.keys(src)) {
    if (src[k] && src[k].isColor) dst[k].copy(src[k]);
    else if (Array.isArray(src[k])) { dst[k][0] = src[k][0]; dst[k][1] = src[k][1]; dst[k][2] = src[k][2]; }
    else dst[k] = src[k];
  }
};

export function createLighting(gameRenderer) {
  return new Lighting(gameRenderer);
}

class Lighting {
  constructor(gr) {
    this.gr = gr;
    this.regionId = null;
    this.identity = null;
    this.target = makeTarget();
    this.cur = makeTarget();
    this.tod = makeTarget();
    this.ready = false;
    this.active = true;
    this.accents = null;
    this.accentData = null;
    this.overlay = null;
    this.overlayKey = null;
    this.overlayDisplay = '';
    this.glowTex = null;
    this.poolGeo = null;
    this.shaftCol = new THREE.Color();
    this.beamCol = new THREE.Color();
    this.qualityName = gr.qualityName || 'medium';
  }

  // ---- textures / geometry shared by accents ------------------------------

  glowTexture() {
    if (this.glowTex) return this.glowTex;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    if (!g) return null;
    const grad = g.createRadialGradient(64, 64, 1, 64, 64, 63);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.22, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.24)');
    grad.addColorStop(0.8, 'rgba(255,255,255,0.05)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.glowTex = tex;
    return tex;
  }

  // ---- region identity ----------------------------------------------------

  /** Called from GameRenderer.applyPalette: adopt the district's own colours. */
  applyRegion(regionId, { snap = true } = {}) {
    const gr = this.gr;
    const region = gr.region;
    const env = region?.environment || null;
    const palette = REGIONS[regionId]?.palette || ['#D99164', '#464262', '#568064', '#B1BEB0', '#FFD286', '#9C392E'];
    const col = (c, fallback) => (c && c.isColor ? c.clone() : new THREE.Color(c ?? fallback));
    this.regionId = regionId;
    this.identity = {
      background: col(env?.background, palette[1]),
      fog: col(env?.fogColor, palette[3]),
      fogDensity: Math.max(0.0108, env?.fogDensity ?? 0.008) * (regionId === 'salt' ? 0.86 : regionId === 'engine' ? 0.9 : 1),
      exposure: env?.exposure ?? 1.12,
      sun: col(env?.sunColor, palette[4]),
      hemiSky: col(env?.hemiSky, palette[3]),
      hemiGround: col(env?.hemiGround, palette[1]),
      rim: new THREE.Color(palette[2]),
      glow: new THREE.Color(palette[4]),
      mist: new THREE.Color(palette[3]),
      warm: new THREE.Color(palette[0]),
      accent: new THREE.Color(palette[5]),
    };
    this.buildAccents();
    if (typeof document !== 'undefined') this.ensureOverlay();
    this.ready = false;
    // Compute targets from the current state/time and snap to them so a region
    // switch never animates from the previous district's light.
    this.computeTargets(gr.state);
    copyTarget(this.cur, this.target);
    this.apply();
    this.ready = true;
  }

  /** Rebuild (or drop) the lantern accents when the quality preset changes. */
  onQualityChange() {
    this.qualityName = this.gr.qualityName || 'medium';
    this.buildAccents();
  }

  setActive(active) {
    this.active = Boolean(active);
    if (this.accents) this.accents.visible = this.active && !this.gr.invariantMode;
    if (this.overlay) this.overlay.style.display = this.active && !this.gr.invariantMode ? 'block' : 'none';
  }

  // ---- lantern halos, pools, bead glows, mist shafts ----------------------

  clearAccents() {
    if (!this.accents) return;
    const gr = this.gr;
    this.accents.traverse((o) => {
      // Sprites share one module-level geometry in three.js, so only our own
      // meshes / point clouds get their geometry disposed.
      if (o.isMesh || o.isPoints) {
        if (o.geometry && o.geometry !== this.poolGeo) o.geometry.dispose?.();
      }
      if (o.isMesh || o.isSprite || o.isPoints) {
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material.dispose?.();
        }
      }
    });
    gr.scene.remove(this.accents);
    this.accents = null;
    this.accentData = null;
  }

  buildAccents() {
    const gr = this.gr;
    this.clearAccents();
    this.qualityName = gr.qualityName || 'medium';
    // Low quality keeps the light rig but skips the decorative glows.
    if (this.qualityName === 'low') return;
    const region = gr.region;
    const group = region?.group;
    const tex = this.glowTexture();
    if (!group || !tex) return;
    group.updateMatrixWorld(true);
    const q = this.qualityName === 'ultra' ? 1.25 : this.qualityName === 'high' ? 1.1 : 0.9;
    const surfaceY = region.surfaceY ?? 0.4;
    const accents = new THREE.Group();
    accents.name = 'Lighting accents';
    const lamps = [];
    const beads = [];
    const tmp = new THREE.Vector3();
    const seen = new Set();

    // Accents for the district's own group; on the Last Platform also for the
    // echo copies 43 m either side of the seam, so the warm halos and pools
    // stay in view when the camera crosses the seam. Each echo gets its own
    // child group that follows that echo's visibility.
    let host = accents;
    let echoRef = null;
    const echoHosts = [];
    const scan = (root) => {
      root.traverse((o) => {
        if (o.userData && o.userData.kind === 'lamp') {
          let glass = null;
          o.traverse((c) => { if (!glass && c.isMesh && c.material && c.material === o.userData.glass) glass = c; });
          if (glass) glass.getWorldPosition(tmp);
          else {
            o.getWorldPosition(tmp);
            tmp.y += o.children.length ? 0.1 : 0;
          }
          let color = 0xffd286;
          if (glass?.material?.emissive && (glass.material.emissive.r + glass.material.emissive.g + glass.material.emissive.b) > 0.1) color = glass.material.emissive.getHex();
          else if (o.userData.light?.color) color = o.userData.light.color.getHex();
          lamps.push({
            host, echo: echoRef,
            x: tmp.x, y: tmp.y, z: tmp.z,
            color: new THREE.Color(color),
            phase: Math.abs(o.position.x * 1.7 + o.position.z * 2.3) % 6.283,
            lit: Boolean(o.userData.light),
          });
          // Remember the glass material so its meshes are not counted as beads.
          if (glass?.material) seen.add(glass.material);
          return;
        }
        if (o.isMesh && o.material && o.material.isMeshStandardMaterial && o.material.emissive && o.material.emissiveIntensity >= 1.9) {
          const mat = o.material;
          // Lamp glass is already covered by the halo sprite; every other bright
          // bead (fairy bulbs, crystals, gauges) joins the Points glow cloud.
          if (seen.has(mat)) return;
          if (beads.filter((b) => b.host === host).length >= 140) return;
          o.getWorldPosition(tmp);
          beads.push({ host, x: tmp.x, y: tmp.y, z: tmp.z, color: mat.emissive.clone() });
        }
      });
    };
    scan(group);
    const echoes = region.id === 'station' && Array.isArray(gr.world?.stationEcho) ? gr.world.stationEcho : [];
    for (const echo of echoes) {
      if (!echo) continue;
      echo.updateMatrixWorld(true);
      // Give the echo slice the same cast shadows as the real tile: the
      // shadow camera follows the player, so the real meshes never cover the
      // echo side, and without its own casters the echo looked flat and
      // brighter than the real platform across the seam.
      echo.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.material) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!m || !m.isMeshStandardMaterial || m.transparent) return;
        if (o.geometry && o.geometry.type === 'PlaneGeometry' && m.side !== THREE.DoubleSide) return;
        o.castShadow = true;
      });
      const echoHost = new THREE.Group();
      echoHost.name = 'Echo accents';
      accents.add(echoHost);
      echoHosts.push({ echo, group: echoHost });
      host = echoHost;
      echoRef = echo;
      scan(echo);
    }
    host = accents;
    echoRef = null;

    const data = { lamps: [], beadsMat: null, beadMats: [], shafts: [], beams: [], echoHosts };
    if (!this.poolGeo) this.poolGeo = new THREE.PlaneGeometry(1, 1);

    // Halo sprites + ground light pools for each lantern.
    for (const lamp of lamps) {
      const haloMat = new THREE.SpriteMaterial({
        map: tex, color: lamp.color.clone(), transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(lamp.x, lamp.y, lamp.z);
      halo.scale.setScalar((lamp.lit ? 2.1 : 1.6) * q);
      halo.renderOrder = 6;
      lamp.host.add(halo);

      // A second, much wider and fainter sprite: a soft bloom that lifts the
      // lantern light off its post the way the plates' lamps glow.
      const wideMat = new THREE.SpriteMaterial({
        map: tex, color: lamp.color.clone(), transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      });
      const wide = new THREE.Sprite(wideMat);
      wide.position.set(lamp.x, lamp.y, lamp.z);
      wide.scale.setScalar((lamp.lit ? 4.6 : 3.4) * q);
      wide.renderOrder = 5;
      lamp.host.add(wide);

      const poolMat = new THREE.MeshBasicMaterial({
        map: tex, color: lamp.color.clone(), transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      const pool = new THREE.Mesh(this.poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lamp.x, surfaceY + 0.05, lamp.z);
      pool.scale.set(3.6 * q, 2.4 * q, 1);
      pool.renderOrder = 4;
      lamp.host.add(pool);
      data.lamps.push({ halo, pool, haloMat, poolMat, wide, wideMat, phase: lamp.phase, lit: lamp.lit, color: lamp.color, echo: lamp.echo || null });
    }

    // One Points cloud for every other bright bead, per host (the district and
    // each station echo), so echo beads share the echo's visibility.
    const beadHosts = [accents, ...echoHosts.map((e) => e.group)];
    const beadBatches = beadHosts.map((h) => ({ host: h, list: beads.filter((b) => b.host === h).slice(0, 140) }));
    for (const batch of beadBatches) {
      const list = batch.list;
      if (!list.length) continue;
      const pos = new Float32Array(list.length * 3);
      const col = new Float32Array(list.length * 3);
      for (let i = 0; i < list.length; i += 1) {
        pos[i * 3] = list[i].x; pos[i * 3 + 1] = list[i].y; pos[i * 3 + 2] = list[i].z;
        col[i * 3] = list[i].color.r; col[i * 3 + 1] = list[i].color.g; col[i * 3 + 2] = list[i].color.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        map: tex, size: 0.66 * q, sizeAttenuation: true, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, toneMapped: false, fog: false,
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      points.renderOrder = 6;
      batch.host.add(points);
      data.beadMats.push(mat);
      if (!data.beadsMat) data.beadsMat = mat;
    }

    // Mist shafts: soft additive smudges drifting high over the far side.
    const bounds = region.bounds || { minX: -18, maxX: 18, minZ: 1, maxZ: 10 };
    const shaftCount = this.qualityName === 'ultra' ? 5 : 4;
    for (let i = 0; i < shaftCount; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.poolGeo, mat);
      const k = (i + 0.5) / shaftCount;
      mesh.position.set(bounds.minX + (bounds.maxX - bounds.minX) * k + (i % 2 ? 1.2 : -0.8), surfaceY + 3.5 + (i % 3) * 0.8, bounds.minZ - 2.2 - (i % 2) * 1.4);
      mesh.rotation.set(-1.02, 0, (i % 2 ? 1 : -1) * (0.1 + 0.05 * i));
      mesh.scale.set(8.5 + (i % 2) * 2.0, 2.0 + (i % 3) * 0.45, 1);
      mesh.renderOrder = 3;
      accents.add(mesh);
      data.shafts.push({ mesh, mat, baseX: mesh.position.x, baseY: mesh.position.y, phase: i * 1.7, drift: 0.7 + i * 0.17 });
    }

    // Golden-hour sunbeams: soft warm blades of light slanting across the far
    // half of the district, the plates' late-evening shafts (driven by the
    // lamp/cool/storm curve in update so they vanish at midday and in rain).
    for (let i = 0; i < 4; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.poolGeo, mat);
      const k = (i + 0.5) / 4;
      mesh.position.set(
        bounds.minX + (bounds.maxX - bounds.minX) * k + (i % 2 ? -1.1 : 0.9),
        surfaceY + 4.2,
        bounds.minZ - 0.9 - (i % 2) * 1.1,
      );
      mesh.rotation.set(-0.86, 0, i % 2 ? -0.34 : -0.24);
      mesh.scale.set(2.6 + (i % 2) * 0.9, 10.5 + (i % 3) * 0.8, 1);
      mesh.renderOrder = 2;
      accents.add(mesh);
      data.beams.push({ mesh, mat, baseX: mesh.position.x, baseY: mesh.position.y, phase: i * 1.9, drift: 0.55 + i * 0.13 });
    }

    gr.scene.add(accents);
    accents.visible = this.active && !gr.invariantMode;
    this.accents = accents;
    this.accentData = data;
  }

  // ---- grade overlay -------------------------------------------------------

  ensureOverlay() {
    if (this.overlay || typeof document === 'undefined') return;
    const canvas = this.gr.canvas;
    const parent = canvas?.parentElement;
    if (!parent) return;
    try {
      if (typeof window !== 'undefined' && window.getComputedStyle(parent).position === 'static') return;
    } catch { return; }
    const el = document.createElement('div');
    el.id = 'light-grade';
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse 92% 55% at 50% -8%, rgba(var(--lt-t), var(--lt-g)) 0%, rgba(var(--lt-t), 0) 70%), radial-gradient(ellipse 86% 82% at 50% 45%, rgba(var(--lt-t), 0) 54%, rgba(var(--lt-t), var(--lt-a)) 84%, rgba(var(--lt-e), var(--lt-b)) 100%);';
    try {
      canvas.insertAdjacentElement('afterend', el);
      this.overlay = el;
    } catch {
      this.overlay = null;
    }
  }

  // ---- curves ----------------------------------------------------------------

  /** Presentation rain amount (0..~0.2), including the opening drizzle. */
  rainAmount(state, weather = weatherAt(state)) {
    const region = state?.player?.region || 'station';
    let amt = weather?.rain ?? 0;
    if (region === 'ward' || region === 'sound' || region === 'northIce') amt = Math.max(amt, 0.018);
    if (this.isOpeningRain(state)) amt = Math.max(amt, 0.17);
    return amt;
  }

  /** The first evening in the Last Platform is wet until the signal is answered. */
  isOpeningRain(state) {
    if (!state || !state.calendar) return false;
    const region = state.player?.region || 'station';
    if (region !== 'station') return false;
    if (state.engine?.finalCommitted) return false;
    return state.calendar.opening === true;
  }

  computeTargets(state) {
    const id = this.identity;
    const t = this.target;
    if (!id || !state) return t;
    const minute = Number.isFinite(state.calendar?.minute) ? state.calendar.minute : 17 * 60;
    const hour = (((minute / 60) % 24) + 24) % 24;
    const tod = sampleTod(hour, this.tod);
    const weather = weatherAt(state);
    const opening = this.isOpeningRain(state);
    const wSev = clamp(weather?.intensity ?? 0, 0, 1);
    const sev = clamp(Math.max(wSev, opening ? 0.38 : 0), 0, 1);
    const lamp = clamp(tod.lamp + 0.22 * sev, 0, 1.15);
    const cool = clamp(tod.cool + 0.2 * sev, 0, 1);
    const sunEl = clamp(Math.sin(((hour - 6) / 12) * Math.PI), 0, 1);
    // Districts whose own sky is already deep blue (Outer Sound, Drowned Ward,
    // Weather Engine, the lungworks...) keep their cobalt water under the warm
    // hour: the amber sun and wash are damped so blue never turns olive.
    const coolId = clamp((id.hemiSky.b - id.hemiSky.r) * 2.2, 0, 1);

    t.key = tod.key; t.hemi = tod.hemi; t.rim = tod.rim; t.amb = tod.amb; t.expo = tod.expo; t.fog = tod.fog;
    t.lamp = lamp; t.cool = cool; t.sev = sev; t.sunEl = sunEl;

    t.keyI = BASE.key * tod.key * (1 - 0.36 * sev);
    t.hemiI = BASE.hemi * tod.hemi * (1 - 0.10 * sev);
    t.rimI = BASE.rim * tod.rim * (1 + 0.2 * sev);
    t.ambI = BASE.amb * tod.amb * (1 + 0.12 * sev);
    t.fillI = BASE.fill * (0.18 + 0.95 * lamp) * 1.15;
    t.exposure = id.exposure * tod.expo * (1 - 0.12 * sev);
    t.fogDensity = id.fogDensity * tod.fog * (1 + 0.5 * sev);

    // Colours: start from the district's own identity and tilt with the hour.
    const keyMix = clamp((0.34 + 0.5 * cool + (tod.key < 0.8 ? 0.2 : 0)) * (1 - 0.5 * coolId), 0, 0.86);
    t.keyCol.copy(id.sun).lerp(tod.keyC, keyMix).lerp(COOL_WASH, 0.22 * sev);
    t.hemiSky.copy(id.hemiSky).lerp(tod.skyC, (0.42 + 0.36 * cool) * (1 - 0.3 * coolId)).lerp(COOL_WASH, 0.2 * sev);
    t.hemiGround.copy(id.hemiGround).lerp(tod.horC, 0.32 + 0.25 * cool).lerp(STORM_WASH, 0.16 * sev);
    t.rimCol.copy(id.rim).lerp(tod.rimC, 0.38 + 0.48 * cool);
    t.ambCol.copy(id.hemiGround).lerp(tod.skyC, 0.5 + 0.22 * cool);
    t.fillCol.copy(id.glow).lerp(WARM_BOUNCE, 0.45).lerp(COOL_WASH, 0.25 * sev);
    t.fogCol.copy(id.fog).lerp(tod.horC, (0.3 + 0.3 * cool) * (1 - 0.45 * coolId)).lerp(STORM_WASH, 0.34 * sev);
    t.bgCol.copy(id.background).lerp(tod.skyC, 0.5 + 0.15 * cool).lerp(STORM_WASH, 0.22 * sev);
    t.skyTop.copy(t.bgCol);
    t.skyHor.copy(id.fog).lerp(tod.horC, 0.58 * (1 - 0.5 * coolId)).lerp(STORM_WASH, 0.3 * sev);
    t.skyGlow.copy(id.glow).lerp(tod.glowC, 0.68).lerp(COOL_WASH, 0.2 * sev);
    t.moteCol.copy(id.glow).lerp(tod.glowC, 0.6);

    // Stars: only once true night has fallen, and dimmed by a storm.
    const nightW = hour >= 12 ? clamp((hour - 19.3) / 1.6, 0, 1) : clamp((5.1 - hour) / 1.3, 0, 1);
    t.stars = nightW * (1 - 0.6 * sev);

    // Grade overlay: a warm amber wash at golden hour/dusk, a very faint warm
    // neutral by day, a cool blue wash at night and in rain (never a grey).
    const warmW = clamp(1 - cool * 1.9, 0, 1) * clamp(lamp * 1.5, 0, 1) * (1 - 0.6 * coolId);
    const coolW = clamp(cool * 1.1 + sev * 0.25, 0, 1);
    const warmC = [255, 172, 98], neutralC = [255, 236, 206], coolC = [126, 148, 222];
    for (let i = 0; i < 3; i += 1) {
      const w = neutralC[i] + (warmC[i] - neutralC[i]) * warmW;
      t.gradeTint[i] = clamp(Math.round(w + (coolC[i] - w) * coolW), 0, 255);
    }
    t.gradeA = 0.035 + 0.07 * clamp(lamp, 0, 1) + 0.03 * sev;
    t.gradeEdge[0] = Math.round(10 + 6 * sev); t.gradeEdge[1] = Math.round(8 + 8 * sev); t.gradeEdge[2] = Math.round(24 + 10 * (1 - cool));
    t.gradeB = 0.22 + 0.12 * clamp(lamp, 0, 1) + 0.05 * sev;
    t._hour = hour;
    return t;
  }

  // ---- per-frame update ------------------------------------------------------

  /**
   * Called every frame from GameRenderer.update after the rain block.
   * Returns the presentation rain amount.
   */
  update(time, dt, state, weather, rainAmt, px, gy, pz) {
    const gr = this.gr;
    if (!this.ready || !this.identity) {
      this.computeTargets(state);
      copyTarget(this.cur, this.target);
      this.ready = true;
    } else {
      this.computeTargets(state);
    }
    const c = this.cur;
    const t = this.target;
    const step = dt > 0 ? Math.min(0.1, dt) : 0;
    if (step > 0) {
      for (const f of ['keyI', 'hemiI', 'rimI', 'ambI', 'fillI', 'exposure', 'fogDensity', 'lamp', 'cool', 'sev', 'sunEl', 'stars', 'gradeA', 'gradeB']) {
        c[f] = damp(c[f], t[f], f === 'sunEl' ? 1.2 : 3.2, step);
      }
      for (const f of ['keyCol', 'hemiSky', 'hemiGround', 'rimCol', 'ambCol', 'fillCol', 'fogCol', 'bgCol', 'skyTop', 'skyHor', 'skyGlow', 'moteCol']) {
        if (!c[f] || !c[f].isColor) c[f] = t[f].clone();
        else c[f].lerp(t[f], 1 - Math.exp(-2.6 * step));
      }
      for (const f of ['gradeTint', 'gradeEdge']) {
        if (!Array.isArray(c[f])) c[f] = [0, 0, 0];
        for (let i = 0; i < 3; i += 1) c[f][i] = damp(c[f][i], t[f][i], 2.4, step);
      }
    } else if (!c.keyCol) {
      copyTarget(c, t);
    }
    this.apply();

    // Sun / rim / fill positions follow the player; a low sun stretches the
    // throw so golden hour casts long shadows. Every directional light's
    // target follows the player too (GameRenderer.createLights puts each
    // target in the scene): a target left behind at the world origin turned
    // the light's direction into a function of where the keeper stood, so the
    // lighting drifted as she walked and jumped at the station loop seam.
    const L = gr.lights;
    if (L) {
      const el = clamp(c.sunEl, 0, 1);
      const reach = 1 + 0.42 * (1 - el);
      const kx = -10 * reach, kz = 10 * reach, ky = 6.5 + 12 * Math.max(el, 0.45);
      // Key light: centre snapped to shadow-map texels so the shadow grid is
      // world-fixed instead of sliding under the keeper's feet each frame.
      snapShadowTarget(px, gy, pz, kx, ky, kz, L.key.shadow, _shSnap);
      L.key.position.set(_shSnap.x + kx, _shSnap.y + ky, _shSnap.z + kz);
      L.key.target.position.copy(_shSnap);
      L.key.target.updateMatrixWorld();
      L.rim.position.set(px + 12, gy + 9, pz - 14);
      if (L.rim.target) {
        L.rim.target.position.set(px, gy, pz);
        L.rim.target.updateMatrixWorld();
      }
      if (L.fill) {
        L.fill.position.set(px + 8.5 * reach, gy + 4.2, pz + 7.5 * reach);
        L.fill.target.position.set(px, gy + 0.4, pz);
        L.fill.target.updateMatrixWorld();
      }
    }

    // Lantern accents: halos, pools, bead glows and mist shafts react to the
    // same lamp/cool curves as the rig.
    const data = this.accentData;
    if (data) {
      const lampK = clamp(c.lamp, 0, 1.1);
      const flick = 0.86 + Math.sin(time * 7.1) * 0.05 + Math.sin(time * 12.8) * 0.03;
      for (const d of data.lamps) {
        const pulse = 0.8 + 0.2 * Math.sin(time * 5.2 + d.phase * 3.1);
        d.haloMat.opacity = (d.lit ? 0.56 : 0.4) * lampK * flick * pulse;
        d.poolMat.opacity = (d.lit ? 0.38 : 0.26) * lampK * pulse;
        const hs = (d.lit ? 2.1 : 1.6) * (0.94 + 0.08 * pulse) * (0.9 + 0.1 * lampK);
        d.halo.scale.setScalar(hs);
        if (d.wide) {
          d.wideMat.opacity = (d.lit ? 0.13 : 0.08) * lampK * flick * pulse;
          d.wide.scale.setScalar((d.lit ? 4.6 : 3.4) * (0.94 + 0.08 * pulse));
        }
      }
      for (const bm of data.beadMats && data.beadMats.length ? data.beadMats : (data.beadsMat ? [data.beadsMat] : [])) bm.opacity = clamp(0.22 + 0.62 * lampK, 0, 0.9) * (0.9 + 0.1 * Math.sin(time * 2.1));
      if (data.echoHosts) for (const e of data.echoHosts) e.group.visible = e.echo.visible !== false;
      const shaftK = 0.022 + 0.042 * clamp(c.cool + 0.35 * c.sev + 0.3 * (1 - c.sunEl), 0, 1);
      this.shaftCol.copy(c.fogCol).lerp(c.skyGlow, 0.3);
      for (const s of data.shafts) {
        const drift = Math.sin(time * 0.07 + s.phase) * s.drift;
        s.mesh.position.x = s.baseX + drift;
        // Absolute (not incremental) so the smudge bobs a few centimetres
        // around its authored height instead of integrating a random walk.
        s.mesh.position.y = s.baseY + Math.sin(time * 0.11 + s.phase * 2) * 0.05;
        s.mat.opacity = shaftK * (0.7 + 0.3 * Math.sin(time * 0.23 + s.phase));
        s.mat.color.copy(this.shaftCol);
      }
      // Sunbeams: only while the sun is low and warm, and never in a storm.
      const beamK = clamp(c.lamp * 1.5 - 0.1, 0, 1) * clamp(1 - c.cool * 2.4, 0, 1) * clamp(1 - c.sev * 1.05, 0, 1);
      this.beamCol.copy(c.keyCol).lerp(c.skyGlow, 0.55);
      for (const b of data.beams) {
        b.mesh.position.x = b.baseX + Math.sin(time * 0.05 + b.phase) * b.drift;
        b.mesh.position.y = b.baseY + Math.sin(time * 0.09 + b.phase * 2) * 0.06;
        b.mat.opacity = beamK * 0.11 * (0.72 + 0.28 * Math.sin(time * 0.21 + b.phase));
        b.mat.color.copy(this.beamCol);
      }
    }

    // Overlay: compare rounded numbers first and only build strings / touch
    // the DOM when a value actually moves (no per-frame allocations).
    if (this.overlay) {
      const a = Math.round(c.gradeA * 100);
      const b = Math.round(c.gradeB * 100);
      const tr = Math.round(c.gradeTint[0]), tg = Math.round(c.gradeTint[1]), tb = Math.round(c.gradeTint[2]);
      const er = Math.round(c.gradeEdge[0]), eg = Math.round(c.gradeEdge[1]), eb = Math.round(c.gradeEdge[2]);
      const op = Math.round(clamp(0.72 + 0.28 * clamp(c.lamp, 0, 1), 0, 1) * 100);
      const glowA = Math.round(clamp(c.gradeA * 1.7 + 0.02, 0, 0.5) * 100);
      const prev = this.overlayKey;
      if (!prev || prev[0] !== tr || prev[1] !== tg || prev[2] !== tb || prev[3] !== a || prev[4] !== er || prev[5] !== eg || prev[6] !== eb || prev[7] !== b || prev[8] !== op || prev[9] !== glowA) {
        this.overlayKey = [tr, tg, tb, a, er, eg, eb, b, op, glowA];
        const st = this.overlay.style;
        st.setProperty('--lt-t', `${tr},${tg},${tb}`);
        st.setProperty('--lt-a', (a / 100).toFixed(2));
        st.setProperty('--lt-e', `${er},${eg},${eb}`);
        st.setProperty('--lt-b', (b / 100).toFixed(2));
        st.setProperty('--lt-g', (glowA / 100).toFixed(2));
        st.opacity = (op / 100).toFixed(2);
      }
      const vis = this.active && !gr.invariantMode ? 'block' : 'none';
      if (this.overlayDisplay !== vis) { this.overlayDisplay = vis; this.overlay.style.display = vis; }
    }
    return rainAmt;
  }

  /** Push the current (damped) light values into the three.js rig and sky. */
  apply() {
    const gr = this.gr;
    const c = this.cur;
    const L = gr.lights;
    if (!L) return;
    L.hemi.color.copy(c.hemiSky);
    L.hemi.groundColor.copy(c.hemiGround);
    L.hemi.intensity = c.hemiI;
    L.key.color.copy(c.keyCol);
    L.key.intensity = c.keyI;
    L.rim.color.copy(c.rimCol);
    L.rim.intensity = c.rimI;
    if (L.ambient) { L.ambient.color.copy(c.ambCol); L.ambient.intensity = c.ambI; }
    if (L.fill) { L.fill.color.copy(c.fillCol); L.fill.intensity = c.fillI; }

    const scene = gr.scene;
    if (scene.fog && scene.fog.isFogExp2) {
      scene.fog.color.copy(c.fogCol);
      scene.fog.density = clamp(c.fogDensity, 0.004, 0.024);
    }
    if (scene.background && scene.background.isColor) scene.background.copy(c.bgCol);
    if (gr.sky?.material?.uniforms) {
      const u = gr.sky.material.uniforms;
      u.uTop.value.copy(c.skyTop);
      u.uHorizon.value.copy(c.skyHor);
      u.uGlow.value.copy(c.skyGlow);
      if (u.uStars) u.uStars.value = c.stars ?? 0;
      if (u.uSunDir && L.key) {
        _sunDir.copy(L.key.position).sub(L.key.target.position);
        if (_sunDir.lengthSq() > 1e-6) u.uSunDir.value.copy(_sunDir.normalize());
      }
    }
    gr.renderer.toneMappingExposure = clamp(c.exposure, 0.72, 1.4);
    if (gr.motes?.material) {
      gr.motes.material.color.copy(c.moteCol);
      gr.motes.material.opacity = 0.36 + 0.42 * clamp(c.lamp, 0, 1);
    }
    if (gr.bokeh?.material) {
      gr.bokeh.material.color.copy(c.moteCol);
      gr.bokeh.material.opacity = 0.1 + 0.26 * clamp(c.lamp, 0, 1);
    }
    if (gr.rain?.material) {
      RAIN_MIX.copy(c.fogCol).lerp(RAIN_WASH, 0.55);
      gr.rain.material.color.copy(RAIN_MIX);
    }
  }

  dispose() {
    this.clearAccents();
    if (this.glowTex) { this.glowTex.dispose?.(); this.glowTex = null; }
    if (this.poolGeo) { this.poolGeo.dispose?.(); this.poolGeo = null; }
    if (this.overlay) { this.overlay.remove?.(); this.overlay = null; }
  }
}
