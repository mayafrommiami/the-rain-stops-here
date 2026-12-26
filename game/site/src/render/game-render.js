import * as THREE from 'three';
import { createPurl, createResident, createCreature, createPainterlyMaterials, createLamp, createPlant } from './asset-kit.js';
import { ANCHOR_FALLBACKS } from '../content/anchors.js';
import { REGIONS, CROPS } from '../content/world.js';
import { invariantAt } from '../sim/invariant.js';
import { weatherAt } from '../sim/clock.js';
import { OpenWorld, WORLD_LAYOUT } from './open-world.js';
import { createLighting } from './lighting.js';
import { ripeGlowFor, ripeGlowPhase, ripeNightDim, RIPE_GLOW_TAU } from './ripe-glow.js';
import { growInSpring, growthTween, STARTER_SQUARES } from './world-wilds.js';

// Crop grow-in timing: a planted seed takes about a second to spring up from
// its soil mound, and a watering step tweens for about half a second.
const CROP_GROW_SECONDS = 1.05;
const CROP_TWEEN_SECONDS = 0.6;

const QUALITY = {
  low: { dpr: 0.85, rain: 420, shadows: 1024, particles: 80 },
  medium: { dpr: 1.2, rain: 760, shadows: 1536, particles: 150 },
  high: { dpr: 1.5, rain: 1100, shadows: 2048, particles: 240 },
  ultra: { dpr: 2, rain: 1600, shadows: 3072, particles: 360 },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const damp = (current, target, lambda, dt) => current + (target - current) * (1 - Math.exp(-lambda * dt));

// Scratch objects for the foreground-occluder fade (see updateOccluders).
const _occDir = new THREE.Vector3();
const _occChest = new THREE.Vector3();
const _occHit = new THREE.Vector3();
const _occCorner = new THREE.Vector3();
const _occCaster = new THREE.Raycaster();

// Slab test of the sight-line segment (origin + t*delta, t in 0..1) against an
// axis-aligned box: picks which foreground candidates the ray test must look
// at. The play camera sits ~42 m out, so the line runs a long diagonal down
// from the south sky to the keeper.
function rayHitsBox(ox, oy, oz, dx, dy, dz, box) {
  let tmin = 0.02, tmax = 0.995;
  for (const [o0, d0, lo, hi] of [[ox, dx, box.min.x, box.max.x], [oy, dy, box.min.y, box.max.y], [oz, dz, box.min.z, box.max.z]]) {
    if (Math.abs(d0) < 1e-9) {
      if (o0 < lo || o0 > hi) return false;
      continue;
    }
    let t1 = (lo - o0) / d0, t2 = (hi - o0) / d0;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return false;
  }
  return true;
}

export class GameRenderer {
  constructor(canvas, state, options = {}) {
    this.canvas = canvas;
    this.state = state;
    this.reducedMotion = Boolean(state.settings.reducedMotion);
    this.qualityName = state.settings.quality || 'medium';
    this.quality = QUALITY[this.qualityName] || QUALITY.medium;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
      preserveDrawingBuffer: options.preserveDrawingBuffer || false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 0.75, this.quality.dpr));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#243953');
    this.scene.fog = new THREE.FogExp2('#607f92', 0.012);
    this.camera = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.1, 160);
    this.cameraOffset = new THREE.Vector3(0.48, 0.82, 1).normalize().multiplyScalar(42);
    this.focus = new THREE.Vector3(0, 0, 2);
    this.cameraTarget = new THREE.Vector3(0, 0, 2);
    this.cameraSpan = 11.8;
    this.baseSpan = 11.8;
    this.cameraReady = false;
    this.time = 0;
    this.regionId = null;
    this.region = null;
    this.anchors = {};
    this.world = null;
    this.heroGroup = new THREE.Group();
    this.scene.add(this.heroGroup);
    this.rootActors = new THREE.Group();
    this.rootActors.name = 'Residents in the open world';
    this.scene.add(this.rootActors);
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);
    this.purl = null;
    this.residents = new Map();
    this.farmGroup = new THREE.Group();
    this.heroGroup.add(this.farmGroup);
    // Last seen crop per plot, so refreshFarm can tell a fresh planting (springy
    // grow-in from a seed mound) from a watering bump (growth tween).
    this.cropSeen = new Map();
    this.markerGroup = new THREE.Group();
    this.heroGroup.add(this.markerGroup);
    this.rain = null;
    this.motes = null;
    this.bokeh = null;
    this.invariantRoot = new THREE.Group();
    this.invariantRoot.visible = false;
    this.scene.add(this.invariantRoot);
    this.invariantMode = false;
    this.invariantParts = null;
    this.planGhost = null;
    this.targetMarker = null;
    this.materials = createPainterlyMaterials();
    this.lights = this.createLights();
    this.lighting = createLighting(this);
    this.createSkyAndAtmosphere();
    this.createRain();
    this.createMotes();
    this.createTargetMarker();
    this.createSeedPodMesh();
    this.purlGlow = this.createPurlGlow();
    this.scene.add(this.purlGlow);
    this.createInvariantRoom();
    this.width = 1;
    this.height = 1;
    this._lastStateRefs = {};
    this.resize(window.innerWidth, window.innerHeight);
    this.setPurl();
    this.world = new OpenWorld(this.scene, state, { quality: this.qualityName });
    this.world.normalizePlayerPosition(state);
    this.anchors = this.world.anchors;
    this.loadRegion(state.player.region || this.world.regionAt(state.player.x, state.player.z) || 'station', state);
  }

  createLights() {
    const hemi = new THREE.HemisphereLight('#b9d5e4', '#3e2f45', 1.65);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight('#ffd29b', 3.1);
    key.position.set(-10, 16, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(this.quality.shadows, this.quality.shadows);
    key.shadow.camera.left = -28;
    key.shadow.camera.right = 28;
    key.shadow.camera.top = 24;
    key.shadow.camera.bottom = -24;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 70;
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.04;
    key.target.position.set(0, 0, 2);
    this.scene.add(key, key.target);
    const rim = new THREE.DirectionalLight('#7cc9dd', 1.25);
    rim.position.set(12, 8, -14);
    // A directional light shines from its position toward its target, so the
    // rim target has to live in the scene and follow the keeper (see
    // lighting.js). Left at three.js's default world origin it swung the cool
    // rim light around as the player walked and snapped it across the station
    // loop seam, which is what made the light "change when walking left".
    rim.target.position.set(0, 0, 2);
    this.scene.add(rim, rim.target);
    const ambient = new THREE.AmbientLight('#745876', 0.35);
    this.scene.add(ambient);
    // Low warm bounce fill (no shadows): the lantern-lit side of the street.
    // lighting.js drives its colour and intensity with the clock and weather.
    const fill = new THREE.DirectionalLight('#ffd9a0', 0.5);
    fill.position.set(8, 4.2, 8);
    fill.castShadow = false;
    this.scene.add(fill, fill.target);
    return { hemi, key, rim, ambient, fill };
  }

  createSkyAndAtmosphere() {
    const skyGeo = new THREE.SphereGeometry(95, 32, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#1d2b50') },
        uHorizon: { value: new THREE.Color('#d58f75') },
        uGlow: { value: new THREE.Color('#ffd799') },
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.44, 0.79, 0.44).normalize() },
        uStars: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      // Painted sky: a warm horizon into a deep top, a soft sun halo on the
      // side the key light comes from, two drifting layers of value-noise
      // clouds tinted by the horizon glow, and pinprick stars once night has
      // fallen (uStars and uSunDir are driven by lighting.js from the clock,
      // the weather front and the live key-light direction).
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uGlow;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uStars;
        varying vec3 vDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * valueNoise(p);
            p = p * 2.03 + vec2(17.1, 9.2);
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec3 d = normalize(vDir);
          float h = smoothstep(-0.06, 0.62, d.y);
          vec3 col = mix(uHorizon, uTop, h);
          // Sun: a broad warm halo and a brighter heart, on the key-light side.
          vec3 sun = normalize(uSunDir);
          float sd = max(dot(d, sun), 0.0);
          col += uGlow * pow(sd, 6.0) * 0.30;
          col += uGlow * pow(sd, 60.0) * 0.55;
          // Horizon glow band.
          float hb = (d.y - 0.07) * 8.0;
          col += uGlow * exp(-hb * hb) * 0.22;
          // Painted cloud layers: warm low down near the horizon and the sun,
          // cool higher up, with a bright painted rim on the densest cover.
          float up = smoothstep(0.015, 0.22, d.y);
          if (up > 0.001) {
            vec2 uv = d.xz / (d.y + 0.34);
            float n1 = fbm(uv * vec2(0.85, 1.25) + vec2(uTime * 0.010, 0.0));
            float n2 = fbm(uv * vec2(1.9, 2.35) + vec2(uTime * 0.016 + 4.7, 2.3));
            float cover = smoothstep(0.47, 0.80, n1 * 0.74 + n2 * 0.36) * up;
            float low = 1.0 - smoothstep(0.06, 0.55, d.y);
            vec3 warmCloud = mix(uGlow, uHorizon, 0.42);
            vec3 coolCloud = mix(uHorizon, uTop, 0.55);
            vec3 cc = mix(coolCloud, warmCloud, clamp(low * 0.85 + pow(sd, 2.0) * 0.8, 0.0, 1.0));
            cc += uGlow * smoothstep(0.62, 0.85, n1 * 0.6 + n2 * 0.55) * 0.18;
            col = mix(col, cc, cover * 0.78);
          }
          // Stars: faint pinpricks at night, hidden near the horizon.
          if (uStars > 0.01) {
            vec2 sp = d.xz / (d.y + 0.6) * 42.0;
            vec2 cell = floor(sp);
            vec2 f = fract(sp) - 0.5;
            float rnd = hash21(cell);
            float tw = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 2.2) + rnd * 31.0);
            float star = step(0.991, rnd) * smoothstep(0.38, 0.04, length(f)) * tw;
            col += vec3(0.82, 0.90, 1.0) * star * uStars * smoothstep(0.05, 0.30, d.y) * 0.85;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.renderOrder = -100;
    this.scene.add(this.sky);
  }

  createRain() {
    const count = this.quality.rain;
    const positions = new Float32Array(count * 2 * 3);
    const phases = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = (Math.sin(i * 91.73) * 43758.5453 % 1) * 46 - 23;
      const z = (Math.sin(i * 47.11 + 3.1) * 15731.743 % 1) * 34 - 13;
      const y = ((i * 0.6180339) % 1) * 16;
      const len = 0.45 + ((i * 0.37) % 1) * 0.75;
      positions[i * 6] = x; positions[i * 6 + 1] = y; positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x + 0.09; positions[i * 6 + 4] = y - len; positions[i * 6 + 5] = z + 0.05;
      phases[i * 2] = (i % 97) / 97;
      phases[i * 2 + 1] = phases[i * 2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
    const mat = new THREE.LineBasicMaterial({
      color: '#b7d9e2', transparent: true, opacity: 0.34, depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.rain = new THREE.LineSegments(geo, mat);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 30;
    this.scene.add(this.rain);
  }

  createMotes() {
    const count = this.quality.particles;
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p[i * 3] = Math.sin(i * 12.9898) * 18;
      p[i * 3 + 1] = 0.5 + ((Math.sin(i * 31.1) * 0.5 + 0.5) * 4.2);
      p[i * 3 + 2] = Math.cos(i * 7.233) * 12 + 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    // Soft round glows (the lighting rig's shared halo texture) instead of
    // square points, so the dust reads as painted light at play distance.
    const glow = this.lighting?.glowTexture?.() || null;
    const mat = new THREE.PointsMaterial({
      color: '#ffd780', size: 0.1, transparent: true, opacity: 0.68,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
      map: glow, alphaTest: glow ? 0.01 : 0, toneMapped: false,
    });
    this.motes = new THREE.Points(geo, mat);
    this.scene.add(this.motes);

    // Soft drifting bokeh: a few larger, slower motes that catch the light at
    // golden hour and dusk, like the plates' floating pollen and dust blooms.
    const bokehCount = Math.max(12, Math.round(count * 0.22));
    const bp = new Float32Array(bokehCount * 3);
    for (let i = 0; i < bokehCount; i++) {
      bp[i * 3] = Math.sin(i * 9.421 + 1.7) * 15;
      bp[i * 3 + 1] = 0.45 + ((Math.sin(i * 17.3 + 0.6) * 0.5 + 0.5) * 3.4);
      bp[i * 3 + 2] = Math.cos(i * 5.117 + 0.4) * 10 + 0.5;
    }
    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    const bmat = new THREE.PointsMaterial({
      color: '#ffdf9e', size: 0.42, transparent: true, opacity: 0.22,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
      map: glow, alphaTest: glow ? 0.01 : 0, toneMapped: false,
    });
    this.bokeh = new THREE.Points(bgeo, bmat);
    this.bokeh.renderOrder = 8;
    this.scene.add(this.bokeh);
  }

  createTargetMarker() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.22, 24),
      new THREE.MeshBasicMaterial({ color: '#ffe1a2', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    this.targetMarker = ring;
    this.scene.add(ring);
  }

  createSeedPodMesh() {
    // A windblown pocket-bean pod: a little striped seed with a papery wing
    // and a leaf sprout, rolled along the track-side lane during the Evade
    // moment. One visible object so the Space cue has something to dodge.
    const g = new THREE.Group();
    g.name = 'Rolling seed-pod';
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#a86a3c', roughness: 0.82 }),
    );
    body.scale.set(1.16, 0.84, 0.92);
    body.position.y = 0.16;
    body.castShadow = true;
    g.add(body);
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.017, 6, 18),
      new THREE.MeshStandardMaterial({ color: '#6e3f22', roughness: 0.85 }),
    );
    seam.rotation.x = Math.PI / 2;
    seam.position.y = 0.16;
    seam.scale.set(1.16, 0.92, 1);
    g.add(seam);
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.24, 5),
      new THREE.MeshStandardMaterial({ color: '#86a95e', roughness: 0.8 }),
    );
    leaf.position.set(0.09, 0.33, -0.03);
    leaf.rotation.z = -0.62;
    g.add(leaf);
    const wing = new THREE.Mesh(
      new THREE.PlaneGeometry(0.25, 0.15),
      new THREE.MeshStandardMaterial({ color: '#e7d4a6', side: THREE.DoubleSide, roughness: 0.92 }),
    );
    wing.position.set(-0.12, 0.22, -0.07);
    wing.rotation.set(0.4, 0.6, 0.32);
    g.add(wing);
    g.visible = false;
    this.seedPodMesh = g;
    this.scene.add(g);
  }

  createPurlGlow() {
    // A soft painted warm pool and feathered ring under the keeper, so the
    // small figure reads against dark gutters, wet brick and night air.
    const group = new THREE.Group();
    group.name = 'Purl ground glow';
    let texture = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
      grad.addColorStop(0, 'rgba(255,240,205,0.34)');
      grad.addColorStop(0.38, 'rgba(255,232,178,0.14)');
      grad.addColorStop(0.56, 'rgba(255,228,170,0.07)');
      grad.addColorStop(0.66, 'rgba(255,230,176,0.30)');
      grad.addColorStop(0.74, 'rgba(255,226,164,0.16)');
      grad.addColorStop(0.9, 'rgba(255,220,150,0.03)');
      grad.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 32),
      new THREE.MeshBasicMaterial({
        map: texture, color: texture ? 0xffffff : 0xffe2a8, transparent: true,
        opacity: 0.85, depthWrite: false, toneMapped: false,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.renderOrder = 1;
    group.add(disc);
    group.visible = false;
    return group;
  }

  setPurl() {
    if (this.purl) this.scene.remove(this.purl);
    this.purl = createPurl();
    // Purl draws in the transparent pass after the ghosted house, so when the
    // Kettle room fades to let her be seen behind or inside it, the stacked
    // translucent roof/wall layers cannot wash her out. Opaque scene depth
    // still hides her behind solid props and the solid house exactly as
    // before. Each material is cloned so the shared asset-kit materials used
    // on her pack, flag and boots are never switched to transparent globally.
    const purlMats = new Map();
    this.purl.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const one = (m) => {
        if (!purlMats.has(m)) {
          const c = m.clone();
          c.transparent = true;
          c.opacity = m.opacity ?? 1;
          c.depthWrite = true;
          c.depthTest = true;
          purlMats.set(m, c);
        }
        return purlMats.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      o.renderOrder = 30;
    });
    this.scene.add(this.purl);
  }

  loadRegion(regionId, state = this.state) {
    if (!this.world) return;
    this.regionId = regionId;
    this.region = this.world.getRegion(regionId) || this.world.getRegion('station');
    this.anchors = this.world.anchors;
    this.applyPalette(this.regionId);
    this.world.updateAccess(state, true);
    this.updateRegionLights(this.regionId);
    this.refreshResidents(state);
    this.refreshFarm(state);
    this.refreshStationProps(state);
    this.baseSpan = this.region.camera?.span || 10.1;
    const groundY = this.world.groundHeightAt(state.player.x, state.player.z);
    this.cameraTarget.set(state.player.x + 0.8, groundY + 0.25, state.player.z - 1.1);
    if (!this.cameraReady) {
      this.focus.copy(this.cameraTarget);
      this.cameraSpan = this.baseSpan;
      this.cameraReady = true;
    }
    this.canvas.dataset.region = this.regionId;
  }

  // Every district carries its own point-lit lanterns, braziers and jars, but
  // only the district the player is standing in needs them on: three.js
  // evaluates every visible point light for every lit pixel, and the ten
  // districts together hold around thirty, which cost roughly half of the
  // frame rate in the station. Lights elsewhere stay built and keep their
  // authored intensity; they are simply switched off until that district loads.
  updateRegionLights(activeId) {
    if (!this.world?.regions) return;
    for (const [id, region] of this.world.regions) {
      const on = id === activeId;
      region.group?.traverse?.((o) => {
        if (o.isPointLight || o.isSpotLight) o.visible = on;
      });
    }
  }

  focusRegion(regionId, state = this.state, { teleport = true } = {}) {
    if (!this.world) return;
    const spawn = this.world.spawn(regionId);
    if (teleport) {
      state.player.region = regionId;
      state.player.x = spawn.x;
      state.player.z = spawn.z;
      state.player.yaw = 0;
    }
    this.moveTarget = null;
    this.loadRegion(regionId, state);
    this.cameraReady = false;
    const groundY = this.world.groundHeightAt(state.player.x, state.player.z);
    this.cameraTarget.set(state.player.x + 0.8, groundY + 0.25, state.player.z - 1.1);
    this.focus.copy(this.cameraTarget);
    this.cameraSpan = this.baseSpan;
    this.applyCamera(0);
  }

  anchor(regionId, anchorId) {
    return this.world?.anchor(regionId, anchorId) || null;
  }

  applyPalette(regionId) {
    const palette = REGIONS[regionId]?.palette || ['#D99164', '#464262', '#568064', '#B1BEB0', '#FFD286', '#9C392E'];
    // lighting.js adopts the district's own environment + palette as its
    // identity and immediately snaps the rig, fog, sky, exposure and lantern
    // accents to the current clock and weather for this region.
    if (this.lighting) {
      this.lighting.applyRegion(regionId);
      return;
    }
    this.scene.background = new THREE.Color(palette[1]);
    this.scene.fog = new THREE.FogExp2(palette[3], regionId === 'salt' ? 0.009 : regionId === 'engine' ? 0.008 : 0.013);
    this.sky.material.uniforms.uTop.value.set(palette[1]);
    this.sky.material.uniforms.uHorizon.value.set(palette[0]);
    this.sky.material.uniforms.uGlow.value.set(palette[4]);
    this.lights.hemi.color.set(palette[3]);
    this.lights.hemi.groundColor.set(palette[1]);
    this.lights.key.color.set(palette[4]);
    this.lights.rim.color.set(palette[2]);
    this.motes.material.color.set(palette[4]);
  }

  refreshResidents(state) {
    for (const [id, group] of this.residents) {
      group.parent?.remove(group);
      group.traverse?.((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material?.dispose?.();
        }
      });
      this.residents.delete(id);
    }
    // Every resident lives in the same continuous world and is placed at a
    // verified clear offset beside their authored workstation.
    const placements = [
      { id: 'ilex', region: 'station', at: [-5.6, 6.1], show: state.station.hatchKnocked || state.station.kettleHeated },
      {
        id: 'fen', region: state.residents.fen.state === 'resident' ? 'station' : 'ward',
        at: state.residents.fen.state === 'resident' ? [12.0, 3.2] : [-7.4, 5.0],
        show: state.residents.fen.active || state.story.II.cursor >= 1,
      },
      {
        id: 'rill', region: state.residents.rill.state === 'resident' ? 'station' : 'canopy',
        at: state.residents.rill.state === 'resident' ? [-5.2, 8.5] : [12.8, 7.2],
        show: state.residents.rill.trust > 0 || state.story.III.cursor >= 1,
      },
      { id: 'sedge', region: 'orchard', at: [8.2, 5.8], show: state.story.IV.cursor >= 1 || state.orchard.sedgePresent },
      {
        id: 'spindle', region: state.story.V.cursor >= 4 ? 'station' : 'ward',
        at: state.story.V.cursor >= 4 ? [-3.4, 3.85] : [-11.5, 5.0],
        show: state.story.I.cursor >= 2 || state.clues.invitation,
      },
      // Oru is authored directly by the Weather Engine region as a living
      // filament colony, so no second humanoid-style resident is layered on it.
    ];
    for (const item of placements) {
      if (!item.show) continue;
      const group = createResident(item.id);
      const layout = WORLD_LAYOUT[item.region];
      const ground = this.world.surfaceHeights[item.region] ?? 0.4;
      group.position.set(layout.x + item.at[0], ground, layout.z + item.at[1]);
      group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      group.userData.residentId = item.id;
      group.userData.region = item.region;
      this.rootActors.add(group);
      this.residents.set(item.id, group);
    }
  }

  refreshFarm(state) {
    while (this.farmGroup.children.length) {
      const child = this.farmGroup.children[0];
      this.farmGroup.remove(child);
      // Ripe glow parts share textures/geometry with every other ripe bed, so
      // only their per-bed materials and cloned crop materials are released.
      child.userData.ripeGlow?.dispose?.();
      child.userData.careGlow?.dispose?.();
      child.traverse?.((o) => {
        if (o.isMesh && !o.userData.sharedGeometry) o.geometry?.dispose?.();
      });
    }
    const stationBase = WORLD_LAYOUT.station;
    const stationSurface = this.world?.surfaceHeights?.station ?? 0.56;
    const brickMat = this.materials.brick || this.materials.brickDark || new THREE.MeshStandardMaterial({ color: '#8c4f40', roughness: 0.86 });
    const rimMat = this.materials.brass || new THREE.MeshStandardMaterial({ color: '#b98744', roughness: 0.45, metalness: 0.3 });
    const addPlanterBase = (centerZ, visible) => {
      const base = new THREE.Group();
      base.position.set(7.85 + stationBase.x, stationSurface, centerZ + stationBase.z);
      base.visible = visible;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.42, 3.7), brickMat);
      slab.position.y = 0.21;
      slab.castShadow = true; slab.receiveShadow = true;
      base.add(slab);
      const rimMatDark = this.materials.brickDark || brickMat;
      for (const [w, d, x, z] of [[4.5, 0.28, 0, -1.85], [4.5, 0.28, 0, 1.85], [0.28, 3.42, -2.12, 0], [0.28, 3.42, 2.12, 0]]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), rimMatDark);
        rim.position.set(x, 0.3, z);
        rim.castShadow = true; rim.receiveShadow = true;
        base.add(rim);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.06, d * 0.72), this.materials.stonePale || brickMat);
        cap.position.set(x, 0.44, z);
        cap.castShadow = true;
        base.add(cap);
      }
      for (const [dx, dz] of [[-2.1, -1.82], [2.1, -1.82], [-2.1, 1.82], [2.1, 1.82]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.72, 8), rimMat);
        post.position.set(dx, 0.36, dz);
        post.castShadow = true;
        base.add(post);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), rimMat);
        cap.position.set(dx, 0.79, dz);
        base.add(cap);
      }
      this.farmGroup.add(base);
    };
    addPlanterBase(4.05, true);
    addPlanterBase(7.6, state.plots.some((p) => p.index >= 4 && p.unlocked));
    // Snapshot of what each plot held before this rebuild, then record what it
    // holds now: missing -> crop is a fresh planting (grow-in), same crop with
    // higher growth is a watering bump (tween), unchanged is settled.
    const prevSeen = this.cropSeen instanceof Map ? this.cropSeen : new Map();
    const nextSeen = new Map();
    // The very first build (renderer start / first region load) is the baseline:
    // crops already in the ground simply stand there. Every later rebuild knows
    // which plots were empty or shorter a moment ago.
    const baseline = !this.cropBaselineDone;
    this.cropBaselineDone = true;
    for (const plot of state.plots) {
      if (!plot.unlocked) continue;
      const group = new THREE.Group();
      group.position.set(plot.x + stationBase.x, stationSurface, plot.z + stationBase.z);
      group.userData.plotId = plot.id;
      // Soil tile. Each starter plot follows its own bed build (see
      // region-kit "Starter garden beds"): the live tile is a shallow inset
      // under the painted soil, shaped to match so it never pokes out of the
      // framed, pebble-kerbed, round or mounded beds. The second row (index
      // 4 and up) keeps the plain rectangular tile.
      const starter = STARTER_SQUARES[plot.index];
      const soilMat = this.materials.soil || new THREE.MeshStandardMaterial({ color: '#5b3b2c', roughness: 0.94 });
      let soilGeo;
      let soilY = 0.47;
      if (starter?.pattern === 'rows') { soilGeo = new THREE.BoxGeometry(1.24, 0.06, 1.04); soilY = 0.475; }
      else if (starter?.pattern === 'criss') { soilGeo = new THREE.BoxGeometry(1.32, 0.06, 1.12); soilY = 0.475; }
      else if (starter?.pattern === 'ring') { soilGeo = new THREE.CylinderGeometry(0.56, 0.61, 0.06, 20); soilY = 0.49; }
      else if (starter?.pattern === 'mound') { soilGeo = new THREE.CylinderGeometry(0.36, 0.42, 0.05, 16); soilY = 0.49; }
      else soilGeo = new THREE.BoxGeometry(1.44, 0.08, 1.24);
      const soil = new THREE.Mesh(soilGeo, soilMat);
      soil.receiveShadow = true;
      soil.position.y = soilY;
      soil.castShadow = true;
      group.add(soil);
      // Where the crop sits and where its ripe glow pool floats depend on how
      // tall this plot's own bed is (the tomato mound is two tiers high).
      const bedCropY = starter?.pattern === 'mound' ? 0.705 : 0.51;
      const bedGlowY = starter?.pattern === 'mound' ? 0.725
        : starter?.pattern === 'ring' ? 0.572
          : starter?.pattern === 'criss' ? 0.562
            : starter?.pattern === 'rows' ? 0.572
              : 0.568;
      group.userData.cropY = bedCropY;
      group.userData.glowY = bedGlowY;
      // What this square held a moment ago (crop, growth, and whether a pour
      // landed today) so a rebuild can tell a planting, a natural growth tick
      // and the player's own watering apart. Only agronomy's waterPlot and the
      // row pour write lastWateredDay, so that field is the watering signal.
      const old = prevSeen.get(plot.id);
      nextSeen.set(plot.id, {
        cropId: plot.plant?.cropId || null,
        growth: plot.plant?.growth || 0,
        wateredDay: plot.lastWateredDay ?? null,
      });
      const wateredNow = !baseline && Boolean(old)
        && old.wateredDay !== (plot.lastWateredDay ?? null) && plot.lastWateredDay === state.calendar.day;
      if (plot.plant) {
        const crop = CROPS[plot.plant.cropId];
        const g = plot.plant.growth;
        const kindMap = {
          pocket_bean: 'bean', small_carrot: 'carrot', glass_tomato: 'tomato', tin_potato: 'bean',
          lantern_pear: 'pear', rain_radish: 'radish', loom_reed: 'reed', ink_cap: 'moss',
          mirror_cress: 'bean', bell_pepper: 'bell', cloud_cotton: 'bell', brine_plum: 'plum',
          storm_pea: 'pea', lull_moss: 'moss', hinge_blossom: 'hinge', last_bell: 'lastbell',
        };
        const cropPlant = createPlant(kindMap[plot.plant.cropId] || 'bean', {
          materials: this.materials,
          growth: 0.28 + Math.min(1, g) * 0.9,
          seed: plot.index * 13 + state.calendar.day,
        });
        cropPlant.position.y = group.userData.cropY ?? 0.51;
        cropPlant.rotation.y = plot.index * 1.37;
        cropPlant.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        group.add(cropPlant);
        group.userData.cropPlant = cropPlant;
        const ripeGlow = this.addRipeGlow(group, cropPlant, plot, plot.plant.cropId, g);
        if (ripeGlow) group.userData.ripeGlow = ripeGlow;
        group.userData.cropName = crop?.name || '';
        // Grow-in / growth-tween bookkeeping (reduced motion snaps to final).
        let anim = { mode: 'settled', t0: null };
        if (!baseline && !old) anim = { mode: 'grow', t0: null };
        else if (!baseline && old && old.cropId !== plot.plant.cropId) anim = { mode: 'grow', t0: null };
        else if (!baseline && old && g > old.growth + 1e-4) anim = { mode: 'tween', t0: null, from: old.growth, to: g };
        group.userData.cropAnim = anim;
        // A fresh planting or the player's own pour strikes a brief glow on
        // the square: the visible answer to the seed dropping in or the water
        // landing. The pour is keyed on lastWateredDay, not on the growth
        // tween, so a minute-tick growth step never sparkles like watered.
        if (!baseline && anim.mode === 'grow') {
          const careGlow = this.addCareGlow(group, 'plant');
          if (careGlow) group.userData.careGlow = careGlow;
        } else if (wateredNow) {
          const careGlow = this.addCareGlow(group, 'water');
          if (careGlow) group.userData.careGlow = careGlow;
        }
        if (anim.mode === 'grow' && !this.reducedMotion) {
          // A kicked-up soil mound the shoot breaks through, then leaves behind.
          const moundMat = this.materials.soil || new THREE.MeshStandardMaterial({ color: '#5b3b2c', roughness: 0.94 });
          const mound = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7), moundMat);
          mound.position.set(0, (group.userData.cropY ?? 0.51) - 0.005, 0);
          mound.scale.set(1.25, 0.42, 1.05);
          mound.castShadow = false; mound.receiveShadow = true;
          group.add(mound);
          group.userData.cropMound = mound;
          // Start the crop as a tiny seed nub; the spring does the rest.
          cropPlant.scale.set(0.28, 0.05, 0.28);
        } else if (anim.mode === 'tween' && !this.reducedMotion) {
          const ratio = (0.42 + 0.58 * Math.min(1, anim.from)) / (0.42 + 0.58 * Math.min(1, g));
          cropPlant.scale.set(0.9 + (ratio - 1) * 0.35, Math.max(0.25, ratio), 0.9 + (ratio - 1) * 0.35);
        }
      } else if (wateredNow) {
        // A fallow square the can just touched still gets the answer: the
        // same aqua burst, no plant required.
        const careGlow = this.addCareGlow(group, 'water');
        if (careGlow) group.userData.careGlow = careGlow;
      }
      this.farmGroup.add(group);
    }
    this.cropSeen = nextSeen;
    // Six-handed persistent plant.
    const plantWasOpen = this.plantOpenSeen;
    this.plantOpenSeen = Boolean(state.plant.open);
    const pa = this.world?.anchor('station', 'plant') || { x: 1.84, z: 3.42 };
    const root = new THREE.Group();
    root.position.set(pa.x, stationSurface, pa.z);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.24, 0.14, 12),
      this.materials.soil || new THREE.MeshStandardMaterial({ color: '#5b3b2c', roughness: 0.94 }),
    );
    pot.position.y = 0.07;
    pot.castShadow = true; pot.receiveShadow = true;
    root.add(pot);
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group();
      arm.rotation.y = i / 6 * Math.PI * 2 + 0.1;
      const frond = createPlant(i % 2 ? 'goldbean' : 'bean', {
        materials: this.materials,
        growth: state.plant.open ? 1.02 + (i % 2) * 0.1 : 0.72 + (i % 3) * 0.05,
        seed: 100 + i,
      });
      frond.position.set(0.04, 0.12, 0);
      frond.rotation.z = state.plant.open ? -0.58 - (i % 3) * 0.07 : -0.08 - (i % 2) * 0.07;
      frond.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      arm.add(frond);
      root.add(arm);
    }
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(state.plant.open ? 0.105 : 0.07, 12, 9),
      new THREE.MeshBasicMaterial({ color: state.plant.open ? '#ffc65c' : '#9a7d4b' }),
    );
    heart.position.set(0, state.plant.open ? 0.62 : 0.45, 0);
    root.add(heart);
    if (state.plant.open) {
      const light = new THREE.PointLight('#ffbc4d', 2.4, 6.5, 1.8);
      light.position.set(0, 0.9, 0.2);
      root.add(light);
      root.userData.light = light;
    }
    root.userData.kind = 'sixhand';
    // The first water opens the six hands: give that moment its own glow too.
    if (!baseline && !plantWasOpen && state.plant.open && state.plant.firstCause) {
      const careGlow = this.addCareGlow(root, state.plant.firstCause === 'cup' ? 'water' : 'plant');
      if (careGlow) root.userData.careGlow = careGlow;
    }
    this.farmGroup.add(root);
  }

  // Shared painted textures and one unit quad for every ripe crop's glow.
  // Built once per renderer (the four textures are tinted per bed by material
  // colour), and independent of the main painterly material set.
  createRipeGlowAssets() {
    if (this.ripeAssets !== undefined) return this.ripeAssets;
    if (typeof document === 'undefined') { this.ripeAssets = null; return null; }
    const paint = (size, draw) => {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      draw(ctx, size);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      return tex;
    };
    const TAU = RIPE_GLOW_TAU;

    // Soft halo: an organic radial bloom with a few off-centre dabs so it
    // reads as painted light rather than a clean disc.
    const haloTexture = paint(256, (ctx, s) => {
      const c = s / 2;
      const g = ctx.createRadialGradient(c, c, 2, c, c, c - 2);
      g.addColorStop(0, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.18, 'rgba(255,250,236,0.6)');
      g.addColorStop(0.4, 'rgba(255,245,222,0.27)');
      g.addColorStop(0.66, 'rgba(255,240,208,0.09)');
      g.addColorStop(0.86, 'rgba(255,236,198,0.026)');
      g.addColorStop(1, 'rgba(255,236,198,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
      for (const [x, y, r, a] of [[0.4, 0.62, 0.3, 0.1], [0.62, 0.38, 0.26, 0.09], [0.58, 0.68, 0.22, 0.07], [0.34, 0.4, 0.2, 0.06]]) {
        const d = ctx.createRadialGradient(c * x, c * y, 0, c * x, c * y, s * r);
        d.addColorStop(0, `rgba(255,248,228,${a})`);
        d.addColorStop(1, 'rgba(255,248,228,0)');
        ctx.fillStyle = d; ctx.fillRect(0, 0, s, s);
      }
    });

    // Star bloom for the heart of the plant: soft core plus eight tapered rays.
    const coreTexture = paint(256, (ctx, s) => {
      const c = s / 2;
      const g = ctx.createRadialGradient(c, c, 1, c, c, c * 0.52);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.35, 'rgba(255,248,230,0.5)');
      g.addColorStop(0.7, 'rgba(255,244,220,0.12)');
      g.addColorStop(1, 'rgba(255,244,220,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
      ctx.save(); ctx.translate(c, c);
      const rays = [
        [0.05, 0.95, 1], [Math.PI / 2 + 0.04, 0.95, 1],
        [Math.PI / 4 + 0.08, 0.68, 0.7], [Math.PI * 0.75 + 0.06, 0.68, 0.7],
        [Math.PI / 8, 0.48, 0.45], [Math.PI * 3 / 8, 0.48, 0.45],
        [Math.PI * 5 / 8, 0.48, 0.45], [Math.PI * 7 / 8, 0.48, 0.45],
      ];
      for (const [a, len, w] of rays) {
        ctx.save(); ctx.rotate(a);
        const R = c * len;
        const rg = ctx.createLinearGradient(0, 0, R, 0);
        rg.addColorStop(0, 'rgba(255,255,255,0.85)');
        rg.addColorStop(0.35, 'rgba(255,250,235,0.34)');
        rg.addColorStop(1, 'rgba(255,250,235,0)');
        ctx.fillStyle = rg;
        const half = s * 0.026 * w;
        ctx.beginPath();
        ctx.moveTo(0, -half * 1.9);
        ctx.quadraticCurveTo(R * 0.42, -half * 0.35, R, 0);
        ctx.quadraticCurveTo(R * 0.42, half * 0.35, 0, half * 1.9);
        ctx.quadraticCurveTo(-half * 0.4, 0, 0, -half * 1.9);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    });

    // Tiny four-point twinkle for the rising motes.
    const sparkleTexture = paint(64, (ctx, s) => {
      const c = s / 2;
      ctx.save(); ctx.translate(c, c);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, c * 0.42);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(255,252,240,0.55)');
      g.addColorStop(1, 'rgba(255,252,240,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, c * 0.42, 0, TAU); ctx.fill();
      for (const a of [0.16, Math.PI / 2 + 0.1, Math.PI + 0.16, Math.PI * 1.5 + 0.1]) {
        ctx.save(); ctx.rotate(a);
        const R = c * 0.94;
        const rg = ctx.createLinearGradient(0, 0, R, 0);
        rg.addColorStop(0, 'rgba(255,255,255,0.95)');
        rg.addColorStop(0.45, 'rgba(255,250,235,0.4)');
        rg.addColorStop(1, 'rgba(255,250,235,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.07);
        ctx.quadraticCurveTo(R * 0.5, -s * 0.012, R, 0);
        ctx.quadraticCurveTo(R * 0.5, s * 0.012, 0, s * 0.07);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    });

    // Ground pool plus a hand-drawn wobbly petal wreath: no crisp circle, just
    // soft petals, dewdrop dots and a few brush-flick arcs at drifting radii.
    const poolTexture = paint(256, (ctx, s) => {
      const c = s / 2;
      const g = ctx.createRadialGradient(c, c, 2, c, c, c - 2);
      g.addColorStop(0, 'rgba(255,250,235,0.62)');
      g.addColorStop(0.3, 'rgba(255,245,220,0.34)');
      g.addColorStop(0.58, 'rgba(255,240,208,0.13)');
      g.addColorStop(0.82, 'rgba(255,236,198,0.035)');
      g.addColorStop(1, 'rgba(255,236,198,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
      ctx.save(); ctx.translate(c, c);
      let seed = 612;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const petals = 11;
      for (let i = 0; i < petals; i += 1) {
        const a = (i / petals) * TAU + (rnd() - 0.5) * 0.16;
        const rad = c * (0.63 + (rnd() - 0.5) * 0.08);
        ctx.save();
        ctx.translate(Math.cos(a) * rad, Math.sin(a) * rad);
        ctx.rotate(a + Math.PI / 2 + (rnd() - 0.5) * 0.5);
        const L = c * (0.13 + rnd() * 0.05);
        const W = c * (0.05 + rnd() * 0.022);
        const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, L);
        pg.addColorStop(0, 'rgba(255,252,240,0.86)');
        pg.addColorStop(0.6, 'rgba(255,248,228,0.46)');
        pg.addColorStop(1, 'rgba(255,248,228,0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.ellipse(0, 0, W, L, 0, 0, TAU); ctx.fill();
        ctx.restore();
        const a2 = a + Math.PI / petals;
        const r2 = c * (0.72 + (rnd() - 0.5) * 0.1);
        ctx.fillStyle = 'rgba(255,250,232,0.78)';
        ctx.beginPath();
        ctx.arc(Math.cos(a2) * r2, Math.sin(a2) * r2, c * (0.014 + rnd() * 0.012), 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,248,226,0.46)';
      ctx.lineWidth = c * 0.024;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i += 1) {
        const a0 = rnd() * TAU;
        const span = 0.25 + rnd() * 0.3;
        const rr = c * (0.61 + (rnd() - 0.5) * 0.07);
        ctx.beginPath(); ctx.arc(0, 0, rr, a0, a0 + span); ctx.stroke();
      }
      ctx.restore();
    });

    this.ripeAssets = {
      haloTexture, coreTexture, sparkleTexture, poolTexture,
      quadGeo: new THREE.PlaneGeometry(1, 1),
    };
    return this.ripeAssets;
  }

  disposeRipeGlowAssets() {
    const assets = this.ripeAssets;
    this.ripeAssets = undefined;
    if (!assets) return;
    assets.haloTexture?.dispose?.();
    assets.coreTexture?.dispose?.();
    assets.sparkleTexture?.dispose?.();
    assets.poolTexture?.dispose?.();
    assets.quadGeo?.dispose?.();
  }

  // Rune Factory style "ready to harvest" luminescence for one ripe bed:
  // a warm halo, a star bloom in the heart of the plant, a pool with a
  // hand-drawn petal wreath on the soil, rising star motes, a soft tinted
  // point light, and an emissive lift on cloned crop materials (the shared
  // painterly materials are never mutated). Returns an updater/disposer, or
  // null when the crop is not ripe.
  addRipeGlow(plotGroup, cropPlant, plot, cropId, growth) {
    const info = ripeGlowFor(cropId, growth);
    if (!info.ripe) return null;
    const assets = this.createRipeGlowAssets();
    if (!assets) return null;
    const primary = new THREE.Color(info.color);
    const secondary = new THREE.Color(info.secondary);
    const phase = ripeGlowPhase(info, plot?.index ?? 0);
    const disposables = [];
    const own = (material) => { disposables.push(material); return material; };

    const glowRoot = new THREE.Group();
    glowRoot.name = 'Ripe glow';

    // Ground pool and petal wreath in one additive plane just above the soil.
    const groundBaseRot = phase * 0.63;
    const groundMat = own(new THREE.MeshBasicMaterial({
      map: assets.poolTexture, color: primary, transparent: true, opacity: info.poolOpacity,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    const ground = new THREE.Mesh(assets.quadGeo, groundMat);
    ground.userData.sharedGeometry = true;
    ground.rotation.x = -Math.PI / 2;
    ground.rotation.z = groundBaseRot;
    // The station's painted tilled bed tops out at local 0.545 with furrows at
    // 0.56 (region-kit "Starter garden beds"), so the pool floats just above
    // them; the second bed's live soil tile sits lower and still reads flush.
    ground.position.set(0, plotGroup.userData.glowY ?? 0.568, 0);
    ground.scale.set(info.poolWidth, info.poolDepth, 1);
    ground.renderOrder = 4;
    glowRoot.add(ground);

    // Aura hangs from the plant's base so it leans with the crop's sway.
    const sway = new THREE.Group();
    sway.position.set(0, plotGroup.userData.cropY ?? 0.51, 0);
    glowRoot.add(sway);

    const haloMat = own(new THREE.SpriteMaterial({
      map: assets.haloTexture, color: primary, transparent: true, opacity: info.haloOpacity,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    }));
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, info.haloLift, 0.02);
    halo.scale.set(info.haloWidth, info.haloHeight, 1);
    halo.renderOrder = 5;
    sway.add(halo);

    const coreMat = own(new THREE.SpriteMaterial({
      map: assets.coreTexture, color: secondary, transparent: true, opacity: info.coreOpacity,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      rotation: phase * 0.5,
    }));
    const core = new THREE.Sprite(coreMat);
    core.position.set(0, info.coreLift, 0.06);
    core.scale.set(info.coreSize, info.coreSize, 1);
    core.renderOrder = 6;
    sway.add(core);

    // Rising star motes, spread by the golden angle so every bed differs.
    const sparkles = [];
    for (let i = 0; i < info.sparkleCount; i += 1) {
      const mat = own(new THREE.SpriteMaterial({
        map: assets.sparkleTexture, color: i % 3 === 1 ? secondary : primary, transparent: true,
        opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      }));
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 7;
      sway.add(sprite);
      sparkles.push({
        sprite, mat,
        angle: phase + i * RIPE_GLOW_TAU * 0.381966,
        radius: info.sparkleRadius * (0.72 + 0.12 * ((i * 7) % 4)),
        rise: info.sparkleRise * (0.8 + 0.1 * ((i * 5) % 4)),
        baseY: 0.1 + 0.08 * ((i * 3) % 3),
        spin: 0.34 + 0.1 * (i % 3),
        speed: 0.16 + 0.045 * ((i * 11) % 4),
        offset: (i * 0.618034 + 0.17) % 1,
        size: info.sparkleSize * (0.72 + 0.16 * ((i * 13) % 3)),
      });
    }

    // Tinted warm point light over the bed.
    const light = new THREE.PointLight(primary, info.lightIntensity, 2.7, 2);
    light.position.set(0.03, 1.0, 0.05);
    glowRoot.add(light);

    // Emissive lift: clone the crop's materials per ripe plant so the shared
    // painterly materials stay untouched, and let the texture modulate the glow.
    const emissiveMats = [];
    const cloneCache = new Map();
    const lift = new THREE.Color();
    const cloneForGlow = (m) => {
      if (!m) return m;
      if (cloneCache.has(m)) return cloneCache.get(m);
      const c = m.clone();
      if (c.emissive) {
        lift.set(info.color).lerp(secondary, 0.35);
        c.emissive.copy(lift);
        c.emissiveIntensity = info.emissiveIntensity;
        if (c.map) { c.emissiveMap = c.map; c.needsUpdate = true; }
      } else if (c.color) {
        c.color.lerp(secondary, 0.45);
      }
      cloneCache.set(m, c);
      disposables.push(c);
      if (c.emissive) emissiveMats.push({ material: c, base: info.emissiveIntensity });
      return c;
    };
    cropPlant.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(cloneForGlow) : cloneForGlow(o.material);
    });

    plotGroup.add(glowRoot);

    // Per-frame animation. Pure scalar writes: no allocations. Reduced motion
    // keeps the full glow but freezes pulses, drift and orbit.
    const update = (time, reducedMotion, dim, swayZ = 0) => {
      const t = reducedMotion ? 0 : time;
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * info.pulseSpeed + phase);
      const shimmer = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * info.pulseSpeed * 2.17 + phase * 1.6);
      sway.rotation.z = reducedMotion ? 0 : swayZ;

      haloMat.opacity = info.haloOpacity * (0.74 + 0.26 * pulse) * dim;
      const haloScale = 0.95 + 0.09 * pulse;
      halo.scale.set(info.haloWidth * haloScale, info.haloHeight * haloScale, 1);

      coreMat.opacity = info.coreOpacity * (0.58 + 0.32 * pulse + 0.1 * shimmer) * dim;
      const coreScale = info.coreSize * (0.86 + 0.2 * pulse);
      core.scale.set(coreScale, coreScale, 1);
      coreMat.rotation = phase * 0.5 + t * 0.2;

      groundMat.opacity = info.poolOpacity * (0.84 + 0.16 * pulse) * dim;
      const groundScale = 0.975 + 0.045 * pulse;
      ground.scale.set(info.poolWidth * groundScale, info.poolDepth * groundScale, 1);
      ground.rotation.z = groundBaseRot + Math.sin(t * 0.35 + phase) * 0.035;

      light.intensity = info.lightIntensity * (0.82 + 0.26 * pulse) * (0.78 + 0.22 * dim);

      for (let i = 0; i < emissiveMats.length; i += 1) {
        const e = emissiveMats[i];
        e.material.emissiveIntensity = e.base * (0.72 + 0.36 * pulse);
      }

      for (let i = 0; i < sparkles.length; i += 1) {
        const sp = sparkles[i];
        if (reducedMotion) {
          sp.sprite.position.set(
            Math.cos(sp.angle) * sp.radius * 0.8,
            sp.baseY + sp.rise * 0.45,
            Math.sin(sp.angle) * sp.radius * 0.62 + 0.04,
          );
          sp.mat.opacity = 0.55 * dim;
          sp.mat.rotation = sp.angle * 0.5;
          sp.sprite.scale.set(sp.size * 0.8, sp.size * 0.8, 1);
          continue;
        }
        const u = (t * sp.speed + sp.offset) % 1;
        const ang = sp.angle + t * sp.spin * 0.42;
        const rad = sp.radius * (0.78 + 0.22 * Math.sin(t * 0.55 + sp.angle * 1.7));
        const fade = Math.sin(Math.PI * u);
        const twinkle = 0.6 + 0.4 * Math.sin(t * 2.9 + sp.angle * 2.1);
        sp.mat.opacity = Math.pow(fade, 0.75) * (0.5 + 0.5 * twinkle) * dim;
        sp.mat.rotation = sp.angle + t * 0.55;
        const size = sp.size * (0.45 + 0.75 * Math.pow(fade, 0.55) * twinkle);
        sp.sprite.scale.set(size, size, 1);
        sp.sprite.position.set(
          Math.cos(ang) * rad,
          sp.baseY + sp.rise * u,
          Math.sin(ang) * rad * 0.72 + 0.04,
        );
      }
    };

    const dispose = () => {
      glowRoot.parent?.remove(glowRoot);
      for (let i = 0; i < disposables.length; i += 1) disposables[i]?.dispose?.();
      disposables.length = 0;
      sparkles.length = 0;
      emissiveMats.length = 0;
    };

    update(0, this.reducedMotion, 1, 0);
    return { info, group: glowRoot, update, dispose };
  }

  // Planting and watering glow: a short-lived burst of light on the square that
  // just changed. A fresh planting pops gold-green from the soil (the star core
  // at the heart); a watering blooms cooler aqua over the leaves. It reuses the
  // ripe-glow textures and unit quad, owns every material it creates, and
  // releases them when the burst ends or the farm rebuilds.
  addCareGlow(plotGroup, mode = 'water') {
    const assets = this.createRipeGlowAssets();
    if (!assets) return null;
    const water = mode === 'water';
    const primary = new THREE.Color(water ? '#9fe6ff' : '#ffe08a');
    const secondary = new THREE.Color(water ? '#d8f8d0' : '#c9f08a');
    const duration = water ? 2.3 : 2.7;
    const disposables = [];
    const own = (m) => { disposables.push(m); return m; };
    const root = new THREE.Group();
    root.name = 'Care glow';

    const groundMat = own(new THREE.MeshBasicMaterial({
      map: assets.poolTexture, color: primary, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    const ground = new THREE.Mesh(assets.quadGeo, groundMat);
    ground.userData.sharedGeometry = true;
    ground.rotation.x = -Math.PI / 2;
    ground.rotation.z = 0.4;
    ground.position.set(0, plotGroup.userData.glowY ?? 0.568, 0);
    ground.renderOrder = 6;
    root.add(ground);

    const sway = new THREE.Group();
    sway.position.set(0, plotGroup.userData.cropY ?? 0.51, 0);
    root.add(sway);

    const haloMat = own(new THREE.SpriteMaterial({
      map: water ? assets.haloTexture : assets.coreTexture, color: water ? primary : secondary,
      transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      toneMapped: false, fog: false, rotation: 0.3,
    }));
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, 0.42, 0.04);
    halo.renderOrder = 7;
    sway.add(halo);

    const coreMat = own(new THREE.SpriteMaterial({
      map: assets.coreTexture, color: water ? secondary : primary, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, rotation: Math.PI / 4,
    }));
    const core = new THREE.Sprite(coreMat);
    core.position.set(0, 0.34, 0.06);
    core.renderOrder = 8;
    sway.add(core);

    const sparkles = [];
    for (let i = 0; i < 7; i += 1) {
      const mat = own(new THREE.SpriteMaterial({
        map: assets.sparkleTexture, color: i % 2 ? secondary : primary, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      }));
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 9;
      sway.add(sprite);
      sparkles.push({
        sprite, mat,
        angle: (i / 7) * Math.PI * 2 + 0.4,
        radius: 0.3 + 0.08 * (i % 3),
        lift: 0.55 + 0.16 * (i % 4),
        size: 0.17 + 0.04 * (i % 3),
        delay: 0.06 * (i % 4),
      });
    }

    const light = new THREE.PointLight(water ? '#bfeeff' : '#ffe08a', 0, 3.2, 2);
    light.position.set(0, 0.95, 0.05);
    root.add(light);

    plotGroup.add(root);
    const dispose = () => {
      root.parent?.remove(root);
      for (let i = 0; i < disposables.length; i += 1) disposables[i]?.dispose?.();
      disposables.length = 0;
      sparkles.length = 0;
    };
    return {
      root, groundMat, haloMat, coreMat, halo, core, sparkles, light, duration, water,
      groundRotation: 0.4, t0: null, done: false, dispose,
    };
  }

  // Per-frame envelope for a care glow burst: a quick rise to full and a long
  // soft fall. Writes scalars only; reduced motion keeps the light, drops the
  // twinkle and scatter drift.
  updateCareGlow(glow, time) {
    if (!glow || glow.done) return;
    if (glow.t0 == null) glow.t0 = time;
    const p = clamp((time - glow.t0) / glow.duration, 0, 1);
    const env = p < 0.14 ? p / 0.14 : Math.pow(1 - (p - 0.14) / 0.86, 1.55);
    const rm = this.reducedMotion;
    const t = rm ? 0 : time;
    const grow = 1 - Math.pow(1 - p, 3);

    glow.groundMat.opacity = 0.9 * env;
    const gs = 0.72 + 0.48 * grow;
    glow.root.children[0].scale.set((glow.water ? 1.25 : 1.45) * gs, (glow.water ? 0.88 : 1.1) * gs, 1);
    glow.root.children[0].rotation.z = glow.groundRotation + t * 0.35;

    glow.haloMat.opacity = 0.95 * env;
    const hs = (glow.water ? 1.2 : 1.5) * (0.55 + 1.05 * grow);
    glow.halo.scale.set(hs, hs, 1);
    glow.haloMat.rotation = 0.3 + t * 0.25;

    glow.coreMat.opacity = 0.92 * env;
    const cs = (glow.water ? 0.62 : 0.86) * (0.5 + 0.62 * grow);
    glow.core.scale.set(cs, cs, 1);
    glow.coreMat.rotation = Math.PI / 4 + (rm ? 0 : t * 0.4);

    glow.light.intensity = (glow.water ? 2.6 : 3.4) * env;

    for (let i = 0; i < glow.sparkles.length; i += 1) {
      const sp = glow.sparkles[i];
      const k = clamp((p - sp.delay) / 0.74, 0, 1);
      const twinkle = rm ? 0.85 : 0.62 + 0.38 * Math.sin(t * 7.1 + i * 1.9);
      sp.mat.opacity = env * (1 - k) * k * 4.2 * twinkle;
      sp.mat.rotation = sp.angle * 0.5 + (rm ? 0 : t * 0.5);
      const r = sp.radius * (0.55 + 0.75 * k);
      sp.sprite.position.set(Math.cos(sp.angle) * r, 0.16 + sp.lift * k, Math.sin(sp.angle) * r * 0.72 + 0.04);
      const size = sp.size * (0.55 + 0.55 * (1 - k));
      sp.sprite.scale.set(size, size, 1);
    }

    if (p >= 1) {
      glow.done = true;
      glow.root.visible = false;
    }
  }

  refreshStationProps(state) {
    if (this.stationProps) {
      this.scene.remove(this.stationProps);
      this.stationProps = null;
    }
    const station = this.world?.getRegion('station');
    if (station) {
      station.group.getObjectByName('Starter garden beds');
      station.group.traverse((o) => {
        if (o.name === 'gutterLeafClog') o.visible = !state.station.gutterLeafCleared;
      });
    }
    const surface = this.world?.surfaceHeights?.station ?? 0.56;
    const g = new THREE.Group();
    const cupAnchor = this.world?.anchor('station', 'cup') || { x: 0.25, z: 3.42 };
    if (!state.station.cupTaken && !state.station.cupAtPlant) {
      const cup = this.createCup();
      cup.position.set(cupAnchor.x, surface, cupAnchor.z);
      g.add(cup);
    } else if (state.station.cupAtPlant) {
      const plant = this.world?.anchor('station', 'plant') || { x: 1.84, z: 3.42 };
      const cup = this.createCup();
      cup.position.set(plant.x + 0.68, surface, plant.z + 0.42);
      cup.scale.setScalar(0.82);
      g.add(cup);
    }
    // The region kit owns the brass socket. Add only the removable pole and
    // signal cloth, aligned to that exact socket centre.
    const flagAnchor = this.world?.anchor('station', 'flag') || { x: -2.05, z: 2.35 };
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.035, 1.28, 8),
      this.materials.brass || new THREE.MeshStandardMaterial({ color: '#b98744', metalness: 0.5, roughness: 0.35 }),
    );
    pole.position.set(flagAnchor.x, surface + 0.68, flagAnchor.z);
    pole.castShadow = true;
    g.add(pole);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), pole.material);
    finial.position.set(flagAnchor.x, surface + 1.35, flagAnchor.z);
    g.add(finial);
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.38, 5, 2),
      new THREE.MeshStandardMaterial({ color: '#d94331', side: THREE.DoubleSide, roughness: 0.86 }),
    );
    cloth.geometry.translate(0.35, 0, 0);
    cloth.position.set(flagAnchor.x, surface + 1.17, flagAnchor.z);
    cloth.rotation.y = 0.12;
    cloth.castShadow = true;
    g.add(cloth);
    g.userData.cloth = cloth;
    this.stationProps = g;
    this.scene.add(g);
  }

  createCup() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#ead8b5', roughness: 0.72, metalness: 0.02 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.13, 0.24, 18, 1, true), mat);
    bowl.position.y = 0.16;
    bowl.castShadow = true;
    g.add(bowl);
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.035, 18), mat);
    bottom.position.y = 0.035;
    g.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 7, 24), new THREE.MeshStandardMaterial({ color: '#b95036', roughness: 0.5 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.28;
    g.add(rim);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 7, 18, Math.PI * 1.35), mat);
    handle.rotation.y = Math.PI / 2;
    handle.position.set(0.23, 0.17, 0);
    g.add(handle);
    return g;
  }

  createInvariantRoom() {
    const g = this.invariantRoot;
    g.clear();
    const ivory = new THREE.MeshStandardMaterial({ color: '#e4dcc4', roughness: 0.82 });
    const celery = new THREE.MeshStandardMaterial({ color: '#9eaa82', roughness: 0.88 });
    const floorMat = new THREE.MeshStandardMaterial({ color: '#89827a', roughness: 0.75 });
    const wood = new THREE.MeshStandardMaterial({ color: '#684b3a', roughness: 0.82 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#48342d', roughness: 0.86 });
    const metal = new THREE.MeshStandardMaterial({ color: '#a5673e', roughness: 0.45, metalness: 0.35 });
    const room = new THREE.Group();
    // Floor 8.4 x 5.8, center zero. North is negative Z.
    const floor = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.18, 5.8), floorMat);
    floor.position.y = -0.09; floor.receiveShadow = true; room.add(floor);
    const wallH = 2.15;
    const north = new THREE.Mesh(new THREE.BoxGeometry(8.4, wallH, 0.16), celery);
    north.position.set(0, wallH / 2, -2.9); north.receiveShadow = true; room.add(north);
    const south = new THREE.Mesh(new THREE.BoxGeometry(8.4, wallH, 0.16), ivory);
    south.position.set(0, wallH / 2, 2.9); room.add(south);
    const west = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, 5.8), celery);
    west.position.set(-4.2, wallH / 2, 0); room.add(west);
    const east = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, 5.8), celery);
    east.position.set(4.2, wallH / 2, 0); room.add(east);
    // Ivory tile wainscot and thin brown border at 1.13m.
    const tile = new THREE.Mesh(new THREE.BoxGeometry(8.3, 1.05, 0.04), ivory);
    tile.position.set(0, 0.525, -2.8); room.add(tile);
    const border = new THREE.Mesh(new THREE.BoxGeometry(8.35, 0.045, 0.05), new THREE.MeshStandardMaterial({ color: '#6f4d38', roughness: 0.7 }));
    border.position.set(0, 1.13, -2.79); room.add(border);
    // Window opening, panes, sill.
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#b9dbe0', transparent: true, opacity: 0.18, roughness: 0.08, metalness: 0, transmission: 0.35, depthWrite: false });
    const windowGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.55), glassMat);
    windowGlass.position.set(0.2, 1.57, -2.86);
    room.add(windowGlass);
    for (const x of [-2.65, -1.2, 0.25, 1.7, 3.05]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.65, 0.08), ivory);
      mullion.position.set(x, 1.58, -2.79); room.add(mullion);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.12, 0.46), ivory);
    sill.position.set(0.2, 0.82, -2.57); room.add(sill);
    const cupMat = new THREE.MeshStandardMaterial({ color: '#d5c09a', roughness: 0.88 });
    const paperCup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.068, 0.18, 18), cupMat);
    paperCup.position.set(0.68, 0.97, -2.48); room.add(paperCup);
    // City outside the north glass.
    const city = new THREE.Group();
    const aptMat = new THREE.MeshStandardMaterial({ color: '#c9c1aa', roughness: 0.9 });
    const winMat = new THREE.MeshBasicMaterial({ color: '#f1ca78' });
    const windows = [];
    for (let b = 0; b < 4; b++) {
      const bx = -3.5 + b * 2.3;
      for (let floorN = 0; floorN < 3; floorN++) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.5, 0.08), aptMat);
        block.position.set(bx, 1.22 + floorN * 0.54, -4.25 - b * 0.14);
        city.add(block);
      }
      for (let w = 0; w < 4; w++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.2), winMat);
        win.position.set(bx - 0.55 + w * 0.37, 1.28 + (b % 3) * 0.38, -4.2 - b * 0.14);
        city.add(win);
        windows.push(win);
      }
    }
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), new THREE.MeshBasicMaterial({ color: '#a8c4cd' }));
    sky.position.set(0, 3.0, -6.2); city.add(sky);
    // Green bus.
    const bus = new THREE.Group();
    const busBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.52, 0.18), new THREE.MeshStandardMaterial({ color: '#4e8a5d', roughness: 0.6 }));
    bus.add(busBody);
    const busTop = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.25, 0.19), new THREE.MeshStandardMaterial({ color: '#d2c98f', roughness: 0.65 }));
    busTop.position.y = 0.37; bus.add(busTop);
    for (let i = 0; i < 5; i++) {
      const bw = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.2), new THREE.MeshBasicMaterial({ color: '#344951' }));
      bw.position.set(-0.82 + i * 0.41, 0.35, 0.105); bus.add(bw);
    }
    bus.position.set(-7, 0.96, -3.4);
    city.add(bus);
    room.add(city);
    // Rain outside (immutable analytic streak texture via lines).
    const rainOutside = new THREE.Group();
    const rainMat = new THREE.LineBasicMaterial({ color: '#cfe9ed', transparent: true, opacity: 0.35 });
    for (let i = 0; i < 42; i++) {
      const x = -3.1 + (i * 0.73) % 6.2;
      const y = 0.6 + ((i * 0.37) % 1) * 2.2;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, y, -3.25), new THREE.Vector3(x + 0.06, y - 0.25, -3.25),
      ]), rainMat);
      line.userData.phase = i / 42;
      rainOutside.add(line);
    }
    room.add(rainOutside);
    // Chairs: six joined front row, four second row, one fallen eleventh.
    const chairSeats = [];
    const mkChair = (x, z, fallen = false) => {
      const c = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.52), fallen ? darkWood : wood);
      seat.position.y = 0.45; seat.castShadow = true; c.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.68, 0.07), fallen ? darkWood : wood);
      back.position.set(0, 0.79, 0.26); back.rotation.x = -0.08; back.castShadow = true; c.add(back);
      for (const [lx, lz] of [[-0.24, -0.19], [0.24, -0.19], [-0.24, 0.2], [0.24, 0.2]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.45, 6), fallen && lx > 0 && lz > 0 ? new THREE.MeshStandardMaterial({ color: '#3d2b26' }) : darkWood);
        leg.position.set(lx, 0.225, lz); c.add(leg);
      }
      if (fallen) {
        c.rotation.z = Math.PI / 2;
        c.rotation.y = 0.35;
        c.position.set(-2.4, 0.38, -0.42);
      } else {
        c.position.set(x, 0, z);
      }
      room.add(c);
      chairSeats.push(c);
    };
    [-2.9, -1.8, -0.7, 0.4, 1.5, 2.6].forEach((x) => mkChair(x, 1.45, false));
    [0.20, 1.10, 2.00, 2.90].forEach((x) => mkChair(x, -0.68, false));
    mkChair(0, 0, true);
    // Yellow raincoat on chair four (index 3) left sleeve inside out.
    const coat = new THREE.Group();
    const yellow = new THREE.MeshStandardMaterial({ color: '#d9bd51', roughness: 0.82, side: THREE.DoubleSide });
    const coatBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.65, 0.22), yellow);
    coatBody.position.set(0.4, 0.9, 1.63); coatBody.rotation.x = -0.06; room.add(coatBody);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.14), yellow);
    sleeve.position.set(0.69, 0.84, 1.58); sleeve.rotation.z = -0.28; room.add(sleeve);
    room.add(coat);
    // Analog clock above east door.
    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.38, 40), new THREE.MeshStandardMaterial({ color: '#f1e6c9', roughness: 0.76 }));
    clockFace.position.set(4.07, 1.62, -0.6); clockFace.rotation.y = -Math.PI / 2; room.add(clockFace);
    const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.045, 8, 40), darkWood);
    clockRim.position.copy(clockFace.position); clockRim.rotation.y = -Math.PI / 2; room.add(clockRim);
    const handMat = new THREE.MeshBasicMaterial({ color: '#27353d' });
    const secondHand = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.33, 0.02), new THREE.MeshBasicMaterial({ color: '#9f3e34' }));
    secondHand.geometry.translate(0, 0.15, 0);
    secondHand.position.set(4.02, 1.62, -0.6); room.add(secondHand);
    const minuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.025), handMat);
    minuteHand.geometry.translate(0, 0.1, 0);
    minuteHand.position.set(4.0, 1.62, -0.6); room.add(minuteHand);
    // East closed door & handle (visible on right wall projection).
    const doorMat = new THREE.MeshStandardMaterial({ color: '#6c5843', roughness: 0.8 });
    // Rear wall seam/grid under fallen chair and west return.
    const floorSeam = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.1), new THREE.MeshStandardMaterial({ color: '#81795f', roughness: 0.98, wireframe: true, transparent: true, opacity: 0.17 }));
    floorSeam.rotation.x = -Math.PI / 2; floorSeam.position.y = 0.012; room.add(floorSeam);
    // Bird on outside sill.
    const bird = new THREE.Group();
    const brown = new THREE.MeshStandardMaterial({ color: '#77523d', roughness: 0.85 });
    const birdBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 9), brown);
    birdBody.scale.set(1.35, 0.95, 0.8); bird.add(birdBody);
    const birdHead = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), brown);
    birdHead.position.set(0.13, 0.08, 0); bird.add(birdHead);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 6), new THREE.MeshStandardMaterial({ color: '#c49b56' }));
    beak.rotation.z = -Math.PI / 2; beak.position.set(0.23, 0.08, 0); bird.add(beak);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.06), brown);
    tail.position.set(-0.17, 0.01, 0); tail.rotation.z = 0.2; bird.add(tail);
    bird.position.set(1.1, 0.97, -2.57);
    bird.visible = false;
    room.add(bird);
    // Droplet & dust shaft.
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshPhysicalMaterial({ color: '#cde8ed', transmission: 0.6, roughness: 0.04, transparent: true, opacity: 0.82 }));
    drop.position.set(-1.35, 0.95, -2.47); room.add(drop);
    const dust = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const mote = new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 4), new THREE.MeshBasicMaterial({ color: '#ffe8b0', transparent: true, opacity: 0.7 }));
      mote.position.set(0.4 + Math.sin(i * 2.4) * 0.6, 1.2 + (i % 6) * 0.12, -1.2 + Math.cos(i * 1.7) * 0.5);
      dust.add(mote);
    }
    room.add(dust);
    // Portal exit clear on south wall (behind player).
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.7), new THREE.MeshBasicMaterial({ color: '#d6e4e1', transparent: true, opacity: 0.22, side: THREE.DoubleSide }));
    portal.position.set(0, 0.9, 2.8); portal.rotation.y = Math.PI; room.add(portal);
    room.scale.setScalar(0.9);
    g.add(room);
    // Room lighting: afternoon sun across dust, subdued palette.
    const sun = new THREE.DirectionalLight('#ffe0a3', 2.4);
    sun.position.set(-5, 6, -4); sun.target.position.set(0.8, 0.6, 0.3); g.add(sun, sun.target);
    const fill = new THREE.HemisphereLight('#d6ddc4', '#6c6863', 1.55); g.add(fill);
    this.invariantParts = { room, bird, bus, clockFace, secondHand, minuteHand, drop, sleeve, dust, floorSeam, windows, rainOutside, paperCup, sun };
  }

  enterInvariant(state) {
    this.invariantMode = true;
    this.lighting?.setActive(false);
    this.invariantRoot.visible = true;
    this.heroGroup.visible = false;
    if (this.world?.root) this.world.root.visible = false;
    if (this.rootActors) this.rootActors.visible = false;
    this.rain.visible = false;
    this.motes.visible = false;
    if (this.bokeh) this.bokeh.visible = false;
    if (this.stationProps) this.stationProps.visible = false;
    if (this.farmGroup) this.farmGroup.visible = false;
    if (this.purl) this.purl.visible = false;
    if (this.purlGlow) this.purlGlow.visible = false;
    this.scene.background = new THREE.Color('#9c9e91');
    this.scene.fog = new THREE.FogExp2('#9c9e91', 0.006);
    this.camera.position.set(0, 6.7, 10.8);
    this.camera.lookAt(0, 0.9, 0);
    this.camera.zoom = 1;
    this.cameraSpan = 8.8;
    this.resize(this.width, this.height);
    this.canvas.dataset.region = 'invariant';
  }

  leaveInvariant() {
    this.invariantMode = false;
    this.lighting?.setActive(true);
    this.invariantRoot.visible = false;
    this.heroGroup.visible = true;
    if (this.world?.root) this.world.root.visible = true;
    if (this.rootActors) this.rootActors.visible = true;
    if (this.stationProps) this.stationProps.visible = true;
    if (this.farmGroup) this.farmGroup.visible = true;
    this.rain.visible = true;
    this.motes.visible = true;
    if (this.bokeh) this.bokeh.visible = true;
    if (this.purl) this.purl.visible = true;
    if (this.purlGlow) this.purlGlow.visible = true;
    this.applyPalette(this.regionId);
    this.cameraReady = false;
    const ground = this.world?.groundHeightAt(this.state.player.x, this.state.player.z) ?? 0.56;
    this.cameraTarget.set(this.state.player.x + 0.8, ground + 0.25, this.state.player.z - 1.1);
    this.focus.copy(this.cameraTarget);
    this.cameraSpan = this.baseSpan;
    this.applyCamera(0);
    this.canvas.dataset.region = this.regionId;
  }

  renderInvariant(state) {
    if (!this.invariantMode || !this.invariantParts) return;
    const p = this.invariantParts;
    const d = invariantAt(state.invariant.phaseTicks || 0);
    const t = d.t;
    p.secondHand.rotation.x = d.secondHandAngle;
    p.minuteHand.rotation.x = d.minuteHandAngle;
    p.bird.visible = d.birdVisible;
    if (d.birdVisible) {
      p.bird.position.set(0.1 + d.birdHop * 0.19 - d.birdOff * 0.7, 0.97 + d.birdHop * 0.11, -2.57);
      p.bird.rotation.z = d.birdTilt * 0.35;
      p.bird.rotation.y = d.birdOff * 0.6;
    }
    p.bus.position.x = -7 + (d.busProgress + 1) * 7;
    p.bus.visible = d.busVisible;
    p.drop.position.y = 0.98 - d.dropY * 0.09;
    p.drop.material.opacity = t > 11.8 && t < 13 ? 0.35 : 0.82;
    p.sleeve.position.y = 0.58 + d.sleeve * 0.26;
    p.sleeve.rotation.z = -0.28 + (1 - d.sleeve) * 0.65;
    p.dust.visible = t >= 7.2 && t < 14;
    p.dust.rotation.y = t * 0.02;
    p.floorSeam.material.opacity = t >= 42.1 ? 0.28 : 0.1;
    p.paperCup.material.emissive = new THREE.Color('#ff8b32');
    p.paperCup.material.emissiveIntensity = d.brake * 0.9;
    for (const w of p.windows) w.material.color.set(d.brake > 0.05 ? '#ffa04a' : '#f1ca78');
    for (const line of p.rainOutside.children) {
      const phase = (line.userData.phase + t * 0.32) % 1;
      line.position.y = 0.5 - phase * 1.2;
    }
    this.renderer.render(this.scene, this.camera);
  }

  resize(width, height) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 0.75, this.quality.dpr));
    this.renderer.setSize(this.width, this.height, false);
    const aspect = this.width / Math.max(1, this.height);
    if (this.invariantMode) {
      const span = Math.max(7.8, 5.8 / Math.max(0.35, aspect));
      this.camera.left = -span * aspect / 2;
      this.camera.right = span * aspect / 2;
      this.camera.top = span / 2;
      this.camera.bottom = -span / 2;
      this.camera.updateProjectionMatrix();
    } else {
      // Framing for the play camera (portrait-aware; see setPlayFrustum).
      this.setPlayFrustum(this.cameraSpan || this.baseSpan || 11.8);
    }
  }

  // Orthographic play framing. Landscape keeps the authored vertical span,
  // width = span * aspect. Portrait keeps the HORIZONTAL view at least the
  // landscape span wide (half-width >= span/2) and lets the vertical span
  // grow as half-width / aspect. A fixed vertical span in portrait left only
  // a narrow horizontal slice (4.7 m at 390x844), so the camera's lead/lag
  // pushed Purl off the edge and the kettle-house roof filled the frame.
  setPlayFrustum(span) {
    const aspect = this.width / Math.max(1, this.height);
    const cam = this.camera;
    if (aspect < 1) {
      const halfW = Math.max(span * aspect, span) * 0.5;
      const halfH = halfW / Math.max(0.2, aspect);
      cam.left = -halfW;
      cam.right = halfW;
      cam.top = halfH;
      cam.bottom = -halfH;
    } else {
      cam.left = -span * aspect / 2;
      cam.right = span * aspect / 2;
      cam.top = span / 2;
      cam.bottom = -span / 2;
    }
    cam.updateProjectionMatrix();
  }

  setBaseSpan(span) {
    this.baseSpan = span;
    this.resize(this.width, this.height);
  }

  applyCamera(dt = 0.016) {
    if (this.invariantMode) return;
    const st = this.state;
    const lookAheadX = Math.sin(st.player.yaw || 0) * 1.1;
    const lookAheadZ = -Math.cos(st.player.yaw || 0) * 1.1;
    const danger = st.player.exposure > 60 || weatherAt(st).id === 'downpour';
    const desiredSpan = danger ? Math.max(13.3, this.baseSpan * 1.32) : this.baseSpan;
    const groundY = this.world?.groundHeightAt(st.player.x, st.player.z) ?? 0.56;
    this.cameraTarget.y = groundY + 0.26;
    if (dt > 0) {
      this.cameraTarget.x = damp(this.cameraTarget.x, st.player.x + lookAheadX * 0.7 + 0.55, 3.2, dt);
      this.cameraTarget.z = damp(this.cameraTarget.z, st.player.z + lookAheadZ * 0.7 - 0.85, 3.2, dt);
      this.cameraSpan = damp(this.cameraSpan, desiredSpan, 1.5, dt);
      this.focus.x = damp(this.focus.x, this.cameraTarget.x, 2.4, dt);
      this.focus.y = damp(this.focus.y, this.cameraTarget.y, 3.2, dt);
      this.focus.z = damp(this.focus.z, this.cameraTarget.z, 2.4, dt);
    }
    this.camera.position.set(this.focus.x + this.cameraOffset.x, this.focus.y + this.cameraOffset.y, this.focus.z + this.cameraOffset.z);
    this.camera.lookAt(this.focus.x, this.focus.y, this.focus.z);
    this.setPlayFrustum(this.cameraSpan);
  }

  setPlanGhost(plan = null, x = 0, z = 0, rotation = 0, valid = true) {
    if (this.planGhost) {
      this.scene.remove(this.planGhost);
      this.planGhost = null;
    }
    if (!plan) return;
    const w = plan.w * 1.25;
    const d = plan.d * 1.25;
    const mat = new THREE.MeshBasicMaterial({
      color: valid ? '#88f0c8' : '#ff806a', transparent: true, opacity: 0.38,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), mat);
    box.position.set(x, 0.24, z);
    box.rotation.y = rotation;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: valid ? '#c8ffe9' : '#ffc1b4' }));
    box.add(edges);
    this.planGhost = box;
    this.scene.add(box);
  }

  setTargetMarker(x, z) {
    if (!this.targetMarker) return;
    // Ordinary click/route marker: any rolling seed-pod mesh is put away.
    if (this.seedPodMesh) this.seedPodMesh.visible = false;
    this.targetMarker.visible = Number.isFinite(x) && Number.isFinite(z);
    if (this.targetMarker.visible) {
      const y = this.world?.groundHeightAt(x, z) ?? 0;
      this.targetMarker.position.set(x, y + 0.04, z);
    }
  }

  // The Evade seed-pod reuses the ground ring and adds the visible pod itself.
  setSeedPodMarker(x, z) {
    if (!this.targetMarker) return;
    const y = this.world?.groundHeightAt(x, z) ?? 0;
    this.targetMarker.visible = true;
    this.targetMarker.position.set(x, y + 0.04, z);
    if (this.seedPodMesh) {
      this.seedPodMesh.visible = true;
      this.seedPodMesh.position.set(x, y + 0.015, z);
    }
  }

  clearSeedPodMarker() {
    if (this.seedPodMesh) this.seedPodMesh.visible = false;
  }

  // Move the damped follow camera with the player across the station loop
  // seam, so the view does not sweep the whole platform after a wrap.
  snapFollow(dx, dz = 0) {
    if (!dx && !dz) return;
    this.cameraTarget.x += dx;
    this.cameraTarget.z += dz;
    this.focus.x += dx;
    this.focus.z += dz;
    if (this.targetMarker?.visible) this.targetMarker.position.x += dx;
    if (this.seedPodMesh?.visible) this.seedPodMesh.position.x += dx;
  }

  // Foreground buildings south of a lane sit between the camera and Purl.
  // When the view ray through Purl passes through the Kettle room (the
  // keeper's house), that building gently fades to a ghost so the keeper is
  // never hidden behind a roof (it stays solid and shadow-casting everywhere
  // else). The Greenhouse is deliberately NOT an occluder: it is mostly glass
  // and brick kerbs and stays fully visible even when Purl walks behind it.
  initOccluders() {
    if (this.occluders) return;
    this.occluders = [];
    const station = this.world?.regions?.get?.('station');
    if (!station?.group) return;
    // Only the Kettle room fades; the Greenhouse is mostly glass panes and
    // brick kerbs and stays fully visible.
    for (const name of ['Kettle room']) {
      const group = station.group.getObjectByName(name);
      if (!group) continue;
      group.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(group).expandByScalar(0.25);
      const mats = new Map();
      const ghostMesh = (o) => {
        const one = (m) => {
          if (!mats.has(m)) {
            const c = m.clone();
            c.userData.occBase = { opacity: m.opacity ?? 1, transparent: Boolean(m.transparent), depthWrite: m.depthWrite !== false };
            mats.set(m, c);
          }
          return mats.get(m);
        };
        o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      };
      group.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        ghostMesh(o);
      });
      // Opaque parts only: see-through panes never hide the keeper.
      const meshes = [];
      group.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m.transparent || (m.opacity ?? 1) < 0.85) return;
        meshes.push(o);
      });
      // The keeper room is a separate solid set so it stays readable when the
      // roof ghosts, but its back wall, side linings and ceiling still stand
      // between the camera and Purl when she walks behind the house. Fade
      // those blocking linings with the house (the floor, bunk, stove and
      // furniture stay solid).
      const interior = station.group.getObjectByName('Keeper room interior');
      if (interior) {
        interior.updateWorldMatrix(true, true);
        const wp = new THREE.Vector3();
        interior.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          o.getWorldPosition(wp);
          const lining = wp.z < 7.62 || wp.y > 3.45 || wp.x < -11.05 || wp.x > -5.35;
          if (!lining) return;
          ghostMesh(o);
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          if (!m.transparent && (m.opacity ?? 1) >= 0.85) meshes.push(o);
        });
      }
      this.occluders.push({ group, box, mats: [...mats.values()], meshes, fade: 1, ghost: false, frame: 0, blocked: false, blockedRaw: false, clearT: 0 });
    }
  }

  updateOccluders(dt, state) {
    if (!this.occluders) this.initOccluders();
    this.updateAutoOccluders(dt, state);
    if (!this.occluders || !this.occluders.length) return;
    const station = state?.player?.region === 'station';
    const camera = this.camera;
    camera.updateMatrixWorld();
    const gy = station ? (this.world?.groundHeightAt(state.player.x, state.player.z) ?? 0.56) : 0.56;
    if (station) _occChest.set(state.player.x, gy + 0.62, state.player.z);
    const step = dt > 0 ? Math.min(1, dt * 9) : 1;
    const frameDt = dt > 0 ? Math.min(0.1, dt) : 0.016;
    for (const o of this.occluders) {
      if (station) {
        // Re-test the real surfaces every other frame: shoot rays through
        // Purl's feet, chest and head and see whether an opaque wall or roof
        // of the house is hit before they reach her.
        o.frame += 1;
        o.box.getCenter(_occHit);
        const near = Math.hypot(_occHit.x - state.player.x, _occHit.z - state.player.z) < 13;
        if (!near) {
          // Well away from the house: drop the latch immediately.
          o.blockedRaw = false;
          o.clearT = 1;
        } else if (o.frame % 2 === 1 || o.frame === 1) {
          let hit = false;
          for (const lift of [0.25, 0.62, 1.02]) {
            _occCorner.set(state.player.x, gy + lift, state.player.z).project(camera);
            _occCaster.setFromCamera({ x: _occCorner.x, y: _occCorner.y }, camera);
            const reach = Math.hypot(state.player.x - camera.position.x, gy + lift - camera.position.y, state.player.z - camera.position.z);
            _occCaster.near = 0.5;
            _occCaster.far = Math.max(1, reach - 0.35);
            if (_occCaster.intersectObjects(o.meshes, false).length > 0) { hit = true; break; }
          }
          if (hit) { o.blockedRaw = true; o.clearT = 0; }
          else o.blockedRaw = false;
        }
        // Hysteresis: once the house is ghosted, keep it ghosted until the
        // sight line has been clear for a third of a second. Without this the
        // opacity flickered frame to frame as the rays grazed the roof edge
        // while Purl walked along the house front.
        if (o.blockedRaw) { o.blocked = true; o.clearT = 0; }
        else if (o.blocked) { o.clearT += frameDt; if (o.clearT >= 0.35) o.blocked = false; }
      } else {
        o.blockedRaw = false;
        o.blocked = false;
      }
      const target = o.blocked ? 0.4 : 1;
      o.fade += (target - o.fade) * step;
      if (Math.abs(o.fade - target) < 0.01) o.fade = target;
      const ghost = o.fade < 0.97;
      if (ghost) {
        for (const m of o.mats) {
          if (!m.transparent) { m.transparent = true; m.needsUpdate = true; }
          m.opacity = (m.userData.occBase?.opacity ?? 1) * o.fade;
          m.depthWrite = false;
        }
        o.ghost = true;
      } else if (o.ghost) {
        // Back to solid: restore the authored transparency / depth settings.
        for (const m of o.mats) {
          const b = m.userData.occBase;
          m.opacity = b?.opacity ?? 1;
          if (b && m.transparent !== b.transparent) { m.transparent = b.transparent; m.needsUpdate = true; }
          m.depthWrite = b ? b.depthWrite : true;
        }
        o.ghost = false;
      }
    }
  }

  // ---- Auto foreground occluders (every district except the station) ----
  // The Last Platform's Kettle room is hand-tuned above. The nine districts
  // share the same 3/4 camera, and each has chunky props on the camera side
  // of the lane (giant leaf clusters, parasol heads, the Refuge roof, basalt
  // boulders, upside-down root crowns, lever frames, statues). Any opaque prop
  // that crosses the camera-to-Purl sight line is ghosted here, the way the
  // Kettle room is, and restored to solid as soon as the line is clear again.
  // The list is built lazily the first time the keeper enters a district:
  // every opaque mesh that rises past knee height or stands above the lane
  // (shallow roofs and awnings included), minus backdrop masses, actors, lamps
  // and flat ground dressing. Detection is a real ray test (feet, chest and
  // head) against only the candidates whose box the sight line can touch.
  buildAutoOccluders(id) {
    const map = this.autoOccluders || (this.autoOccluders = new Map());
    const region = this.world?.regions?.get?.(id);
    if (id === 'station' || !region?.group) { map.set(id, []); return []; }
    const group = region.group;
    group.updateMatrixWorld(true);
    const surface = region.surfaceY ?? 0.4;
    const actors = new Set(Object.values(region.actors || {}));
    const probe = new THREE.Box3();
    const list = [];
    group.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.isInstancedMesh) return;
      if (Array.isArray(o.material)) return;
      const m = o.material;
      if (!m || m.transparent || (m.opacity ?? 1) < 0.85) return;
      if (m.isSpriteMaterial || m.isShaderMaterial || m.wireframe) return;
      let p = o;
      let skip = false;
      while (p && p !== group) {
        if (actors.has(p) || p.visible === false || p.userData?.noAutoOccluder || p.userData?.kind === 'lamp') { skip = true; break; }
        p = p.parent;
      }
      if (skip) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (!o.geometry.boundingBox || o.geometry.boundingBox.isEmpty()) return;
      probe.setFromObject(o);
      if (probe.isEmpty()) return;
      const sx = probe.max.x - probe.min.x;
      const sy = probe.max.y - probe.min.y;
      const sz = probe.max.z - probe.min.z;
      if (probe.max.y < surface + 0.9) return;            // below knee height: never hides Purl
      if (sy < 0.12) return;                              // flat paint / decals
      if (probe.min.y < surface + 0.35 && sy < 0.55) return; // decks, mats, floor slabs
      if (sx > 18 || sz > 18 || sy > 12) return;          // backdrop masses and hills stay solid
      list.push({ mesh: o, box: probe.clone(), clone: null, base: null, fade: 1, ghost: false, blocked: false, blockedRaw: false, clearT: 0 });
    });
    map.set(id, list);
    return list;
  }

  applyAutoOccluderFade(it) {
    const ghost = it.fade < 0.985;
    if (ghost && !it.clone) {
      const src = it.mesh.material;
      const c = src.clone();
      c.userData.occBase = { opacity: src.opacity ?? 1, transparent: Boolean(src.transparent), depthWrite: src.depthWrite !== false };
      it.base = c.userData.occBase;
      it.clone = c;
      it.mesh.material = c;
    }
    if (!it.clone) return;
    const c = it.clone;
    if (ghost) {
      if (!c.transparent) { c.transparent = true; c.needsUpdate = true; }
      c.opacity = (it.base?.opacity ?? 1) * it.fade;
      c.depthWrite = false;
      it.ghost = true;
    } else if (it.ghost) {
      c.opacity = it.base?.opacity ?? 1;
      if (it.base && c.transparent !== it.base.transparent) { c.transparent = it.base.transparent; c.needsUpdate = true; }
      c.depthWrite = it.base ? it.base.depthWrite : true;
      it.ghost = false;
    }
  }

  updateAutoOccluders(dt, state) {
    const player = state?.player;
    const regionId = player?.region;
    const map = this.autoOccluders || (this.autoOccluders = new Map());
    const active = Boolean(player) && regionId !== 'station' && !this.invariantMode && Boolean(this.world?.regions?.has?.(regionId));
    const step = this.reducedMotion ? 1 : (dt > 0 ? Math.min(1, dt * 9) : 1);
    const frameDt = dt > 0 ? Math.min(0.1, dt) : 0.016;
    const activeKey = active ? regionId : null;
    if (this.autoOccluderActive !== activeKey) {
      // Entering or leaving a district: restore every ghosted candidate once,
      // so nothing stays translucent in a district the keeper has left.
      for (const list of map.values()) {
        for (const it of list) {
          if (!it.ghost && it.fade >= 1) continue;
          it.blocked = false; it.blockedRaw = false; it.clearT = 1;
          it.fade = step >= 1 ? 1 : it.fade + (1 - it.fade) * step;
          if (Math.abs(it.fade - 1) < 0.01) it.fade = 1;
          this.applyAutoOccluderFade(it);
        }
      }
      this.autoOccluderActive = activeKey;
      if (!active) return;
    }
    if (!active) return;
    const list = map.has(regionId) ? map.get(regionId) : this.buildAutoOccluders(regionId);
    if (!list.length) return;
    const camera = this.camera;
    camera.updateMatrixWorld();
    const gy = this.world?.groundHeightAt(player.x, player.z) ?? 0.56;
    const px = player.x, pz = player.z;
    const ox = camera.position.x, oy = camera.position.y, oz = camera.position.z;
    // The play camera sits 42 m out, so the sight line is a long diagonal from
    // the south sky down to the keeper. Hand the raycaster only the candidates
    // whose box that diagonal (feet, chest or head) can touch.
    const near = [];
    for (const it of list) {
      const b = it.box;
      if (rayHitsBox(ox, oy, oz, px - ox, (gy + 0.32) - oy, pz - oz, b)
        || rayHitsBox(ox, oy, oz, px - ox, (gy + 0.72) - oy, pz - oz, b)
        || rayHitsBox(ox, oy, oz, px - ox, (gy + 1.06) - oy, pz - oz, b)) near.push(it);
    }
    const hitSet = new Set();
    if (near.length) {
      const meshes = near.map((it) => it.mesh);
      for (const lift of [0.32, 0.72, 1.06]) {
        _occCorner.set(px, gy + lift, pz).project(camera);
        _occCaster.setFromCamera({ x: _occCorner.x, y: _occCorner.y }, camera);
        const reach = Math.hypot(px - ox, gy + lift - oy, pz - oz);
        _occCaster.near = 0.6;
        _occCaster.far = Math.max(1, reach - 0.45);
        const hits = _occCaster.intersectObjects(meshes, false);
        for (const h of hits) hitSet.add(h.object);
      }
    }
    const nearSet = new Set(near);
    for (const it of list) {
      it.blockedRaw = nearSet.has(it) && hitSet.has(it.mesh);
      if (it.blockedRaw) { it.blocked = true; it.clearT = 0; }
      else if (it.blocked) { it.clearT += frameDt; if (it.clearT >= 0.3) it.blocked = false; }
      const target = it.blocked ? 0.3 : 1;
      it.fade = step >= 1 ? target : it.fade + (target - it.fade) * step;
      if (Math.abs(it.fade - target) < 0.01) it.fade = target;
      this.applyAutoOccluderFade(it);
    }
  }

  // Springy crop grow-in and watering tween. refreshFarm tags each plot group
  // with its mode ('grow' when a seed was just planted, 'tween' when watering
  // bumped an existing crop, 'settled' otherwise); this writes only scalar
  // scale values per frame. Reduced motion snaps straight to the final pose.
  applyCropGrowth(group, crop, time) {
    const anim = group.userData.cropAnim;
    const mound = group.userData.cropMound;
    if (!anim || anim.mode === 'settled') return;
    if (this.reducedMotion) {
      crop.scale.set(1, 1, 1);
      if (mound) mound.visible = false;
      anim.mode = 'settled';
      return;
    }
    if (anim.t0 == null) anim.t0 = time;
    const elapsed = Math.max(0, time - anim.t0);
    if (anim.mode === 'grow') {
      const p = clamp(elapsed / CROP_GROW_SECONDS, 0, 1);
      // Seed mound -> shoot -> unfurl: height springs up with a small
      // overshoot while width lags a touch, so the sprout pops and settles.
      const up = growInSpring(p);
      const wide = growInSpring(p * 0.84);
      const sxz = Math.max(0.05, 0.28 + 0.72 * wide);
      crop.scale.set(sxz, Math.max(0.04, 0.05 + 0.95 * up), sxz);
      if (mound) {
        const m = clamp(1 - p * 1.5, 0, 1);
        mound.scale.set(1.25 * (0.4 + 0.6 * m), 0.42 * (0.45 + 0.55 * m), 1.05 * (0.4 + 0.6 * m));
        mound.position.y = 0.515 - (1 - m) * 0.03;
        mound.visible = m > 0.03;
      }
      if (p >= 1) {
        crop.scale.set(1, 1, 1);
        if (mound) mound.visible = false;
        anim.mode = 'settled';
      }
    } else if (anim.mode === 'tween') {
      const p = clamp(elapsed / CROP_TWEEN_SECONDS, 0, 1);
      const clamped = clamp(growthTween(p), 0, 1.08);
      const ratio = (0.42 + 0.58 * Math.min(1, anim.from)) / (0.42 + 0.58 * Math.min(1, anim.to));
      const sxz0 = 0.9 + (ratio - 1) * 0.35;
      const sy = ratio + (1 - ratio) * clamped;
      const sxz = sxz0 * (1 - clamped) + clamped;
      crop.scale.set(Math.max(0.2, sxz), Math.max(0.15, sy), Math.max(0.2, sxz));
      if (p >= 1) {
        crop.scale.set(1, 1, 1);
        anim.mode = 'settled';
      }
    }
  }

  update(time, dt, state, input = {}) {
    this.time = time;
    this.state = state;
    if (this.invariantMode) {
      this.renderInvariant(state);
      return;
    }
    const speed = Math.hypot(input.vx || 0, input.vz || 0);
    const groundY = this.world?.groundHeightAt(state.player.x, state.player.z) ?? 0.56;
    // Water under Purl's feet (the ferry walk, the dragon pond) blends in the
    // swim stroke instead of the stepping gait.
    const swimming = Boolean(this.world?.waterAt?.(state.player.x, state.player.z));
    if (this.purl) {
      this.purl.position.set(state.player.x, groundY + 0.025, state.player.z);
      this.purl.rotation.y = state.player.yaw || 0;
      this.purl.visible = true;
      if (this.purlGlow) {
        this.purlGlow.visible = true;
        this.purlGlow.position.set(state.player.x, groundY + 0.035, state.player.z);
      }
      this.purl.userData.animate?.(time, speed, false, swimming);
      this.purl.userData.setCarrying?.(Boolean(state.player.carrying || state.player.water > 0 && state.tools.selected === 'can'));
      if (state.engine.lastEveningBegun && state.engine.finalAction === 'pass') this.purl.userData.setFlagVisible?.(false);
      else this.purl.userData.setFlagVisible?.(true);
    }
    // Camera.
    this.applyCamera(dt);
    this.updateOccluders(dt, state);
    this.world?.update(time, dt, state, state.player.region);
    for (const resident of this.residents.values()) resident.userData.animate?.(time + resident.position.x);
    // Sky, rain and motes follow the player across the same world. The light
    // rig (sun/rim/fill positions, colours, fog, exposure, lantern accents,
    // grade overlay) is driven further down by lighting.js from the clock,
    // the weather front and the district's own identity colours.
    this.sky.position.set(state.player.x, 0, state.player.z);
    if (this.rain) this.rain.position.set(state.player.x, groundY, state.player.z);
    if (this.motes) this.motes.position.set(state.player.x, groundY, state.player.z);
    if (this.bokeh) this.bokeh.position.set(state.player.x, groundY, state.player.z);
    // Flag cloth flutter.
    if (this.stationProps?.userData.cloth) {
      const cloth = this.stationProps.userData.cloth;
      cloth.rotation.y = 0.12 + Math.sin(time * 1.7) * 0.12 + Math.sin(time * 3.9) * 0.035;
      cloth.scale.y = 1 + Math.sin(time * 2.3) * 0.04;
    }
    const ripeDim = ripeNightDim(state.calendar?.minute);
    for (const child of this.farmGroup.children) {
      if (child.userData.kind === 'sixhand') {
        child.rotation.z = Math.sin(time * 0.7) * 0.025;
        if (child.userData.light) child.userData.light.intensity = 2.1 + Math.sin(time * 2.2) * 0.3;
      } else if (child.userData.plotId) {
        const crop = child.userData.cropPlant;
        if (crop) {
          this.applyCropGrowth(child, crop, time);
          crop.rotation.z = Math.sin(time * 1.3 + child.position.x) * 0.035;
        }
        const ripeGlow = child.userData.ripeGlow;
        if (ripeGlow) ripeGlow.update(time, this.reducedMotion, ripeDim, crop ? crop.rotation.z : 0);
      }
      if (child.userData.careGlow) this.updateCareGlow(child.userData.careGlow, time);
    }
    // Retire finished care-glow bursts once the loop is past their children.
    for (const child of [...this.farmGroup.children]) {
      const glow = child.userData.careGlow;
      if (glow?.done) {
        glow.dispose();
        child.userData.careGlow = null;
      }
    }
    // Weather.
    const weather = weatherAt(state);
    // Presentation rain: district minima plus the opening drizzle at the Last
    // Platform until the first 18:12 signal is answered (see lighting.js).
    const rainAmt = this.lighting
      ? this.lighting.rainAmount(state, weather)
      : (state.player.region === 'ward' || state.player.region === 'sound' || state.player.region === 'northIce' ? Math.max(weather.rain, 0.018) : weather.rain);
    if (this.rain) {
      this.rain.visible = rainAmt > 0.01;
      this.rain.material.opacity = 0.16 + Math.min(0.42, rainAmt * 2.8);
      const pos = this.rain.geometry.attributes.position;
      const fall = this.reducedMotion ? 0 : dt * (3.6 + rainAmt * 8.5);
      const wind = this.reducedMotion ? 0 : Math.sin(time * 0.3) * 0.45;
      for (let i = 0; i < pos.count; i += 2) {
        let y0 = pos.getY(i) - fall;
        let y1 = pos.getY(i + 1) - fall;
        let x0 = pos.getX(i) + wind * dt;
        let x1 = pos.getX(i + 1) + wind * dt;
        if (y1 < 0) {
          const len = pos.getY(i) - pos.getY(i + 1);
          y0 += 16; y1 += 16;
        }
        if (x0 > 24) { x0 -= 48; x1 -= 48; }
        pos.setXY(i, x0, y0); pos.setXY(i + 1, x1, y1);
      }
      pos.needsUpdate = true;
    }
    if (this.motes && !this.reducedMotion) this.motes.rotation.y = time * 0.012;
    if (this.bokeh && !this.reducedMotion) this.bokeh.rotation.y = -time * 0.008;
    this.sky.material.uniforms.uTime.value = time;
    // Time-of-day + weather light rig, lantern halos/pools, mist shafts and
    // the grade overlay (also sets the motes tint/opacity and rain colour).
    this.lighting?.update(time, dt, state, weather, rainAmt, state.player.x, groundY, state.player.z);
    if (this.stationProps?.userData.cloth) this.stationProps.userData.cloth.material.color.set(state.station.flagRepaired ? '#d94935' : '#c53f30');
    if (this.targetMarker?.visible) this.targetMarker.rotation.z = time * 0.8;
    if (this.seedPodMesh?.visible && !this.reducedMotion) this.seedPodMesh.rotation.z = -time * 5.2;
    // Keep current hero and dynamic groups visible.
    this.heroGroup.visible = true;
    this.renderer.render(this.scene, this.camera);
  }

  renderStill(time = 0) {
    if (this.invariantMode) this.renderInvariant(this.state);
    else {
      this.applyCamera(0);
      const groundY = this.world?.groundHeightAt(this.state.player.x, this.state.player.z) ?? 0.56;
      this.purl.position.set(this.state.player.x, groundY + 0.025, this.state.player.z);
      if (this.purlGlow) {
        this.purlGlow.visible = true;
        this.purlGlow.position.set(this.state.player.x, groundY + 0.035, this.state.player.z);
      }
      this.purl.userData.animate?.(time, 0, false, Boolean(this.world?.waterAt?.(this.state.player.x, this.state.player.z)));
      this.world?.update(time, 0, this.state, this.state.player.region);
      this.renderer.render(this.scene, this.camera);
    }
  }

  project(world, target = new THREE.Vector3()) {
    target.set(world.x ?? world.position?.x ?? 0, world.y ?? 0.5, world.z ?? world.position?.z ?? 0);
    target.project(this.camera);
    return { x: (target.x + 1) / 2 * this.width, y: (1 - target.y) / 2 * this.height };
  }

  pickGround(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hit)) return null;
    // Districts are raised decks, not the y = 0 plane: a ray that stops at
    // y = 0 lands ~0.8 m (and on tall phone viewports several metres) beside
    // the tile the pointer is actually on. Re-intersect at the local ground
    // height so taps and clicks land under the cursor.
    for (let i = 0; i < 2; i += 1) {
      const gy = this.world?.groundHeightAt?.(hit.x, hit.z);
      if (!Number.isFinite(gy)) break;
      plane.constant = -gy;
      if (!raycaster.ray.intersectPlane(plane, hit)) break;
    }
    return { x: hit.x, z: hit.z };
  }

  setQuality(name) {
    if (!QUALITY[name]) return;
    this.qualityName = name;
    this.quality = QUALITY[name];
    this.renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 0.75, this.quality.dpr));
    this.resize(this.width, this.height);
    this.lighting?.onQualityChange?.();
  }

  frameHero() {
    this.applyCamera(0);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    this.lighting?.dispose?.();
    this.world?.dispose?.();
    this.disposeRipeGlowAssets();
    this.renderer.dispose();
  }
}
