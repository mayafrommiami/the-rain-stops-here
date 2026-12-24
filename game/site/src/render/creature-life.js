// Creature life: makes every animal in every district a moving, reacting
// neighbour instead of a statue.
//
// enlivenCreatures(ctx, id, spec) runs at the end of buildRegion, after the
// district has placed its actors (ctx.actors) and any baked animal groups
// (the Ember coast diver huddles). It then:
//   1. gives every individual its own size and colouring (cloned materials,
//      never shared ones) so a huddle reads as a crowd of characters;
//   2. rests ground animals on the surface really beneath them (a downward
//      raycast at build time) instead of letting them hover or sink;
//   3. drives a small seeded behaviour loop per species: hop-peck, sideways
//      scuttle, trundle, flutter, prowl, crawl, languid glide...;
//   4. reacts to Purl: shy ones scatter and resettle, one picked "pest" per
//      district follows her, circles, dives at her feet and loses interest.
//
// The loop is allocation free and only touches root.rotation and position, so
// the region's own idle animation (wings, fins, feelers) keeps running.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const _box = new THREE.Box3();
const _ray = new THREE.Raycaster();
const _origin = new THREE.Vector3();
const _dir = new THREE.Vector3(0, -1, 0);
const _size = new THREE.Vector3();
const _wp = new THREE.Vector3();
let _shadowTex = null;
/** Soft round contact shadow (radial-gradient canvas), shared by every animal. */
function contactShadowTexture() {
  if (_shadowTex) return _shadowTex;
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(12,16,28,0.62)');
    grad.addColorStop(0.5, 'rgba(12,16,28,0.34)');
    grad.addColorStop(1, 'rgba(12,16,28,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    _shadowTex = new THREE.CanvasTexture(c);
    _shadowTex.colorSpace = THREE.SRGBColorSpace;
  } catch {
    _shadowTex = null;
  }
  return _shadowTex;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  return d;
}

// A few perching birds sit on a drifting ice floe, so their ground moves under
// them: keep their shuffle small rather than let them wander off the dome.
const ACTOR_TWEAKS = {
  northIce: { diverA: { radius: 0.22 }, diverB: { radius: 0.2 } },
};

const between = (rng, a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Per-species temperament. `fwd` is the axis the model faces (+x or +z);
// `ground` creatures are raycast onto the surface under them; `pest` is the
// priority for the district's one follower/annoyer (lower wins).
const SPECIES = {
  diver: {
    type: 'ground', fwd: 'x', ground: true, radius: 1.25, zScale: 0.75, speed: 0.95, pause: [0.7, 2.6], travel: [0.5, 1.3],
    hopH: 0.1, hopRate: 4.6, startle: 2.0, fleeSpeed: 2.6, fleeTime: [0.7, 1.3], peck: 0.42, turn: 9,
    pest: 3, pestSpeed: 2.2, pestR: 1.05, pestRate: 1.3,
  },
  coastbird: {
    type: 'ground', fwd: 'z', ground: true, radius: 0.62, zScale: 0.7, speed: 0.78, pause: [0.5, 2.8], travel: [0.18, 0.55],
    hopH: 0.055, hopRate: 5.6, startle: 1.55, fleeSpeed: 2.0, fleeTime: [0.35, 0.75], peck: 0.55, turn: 10, wobble: 0.06,
  },
  coastchick: {
    type: 'ground', fwd: 'z', ground: true, radius: 0.42, zScale: 0.8, speed: 0.62, pause: [0.4, 1.8], travel: [0.18, 0.45],
    hopH: 0.075, hopRate: 7.6, startle: 1.35, fleeSpeed: 1.9, fleeTime: [0.3, 0.6], peck: 0.22, turn: 12, wobble: 0.05,
  },
  crab: {
    type: 'ground', fwd: 'z', side: true, ground: true, radius: 1.3, zScale: 1.0, speed: 1.5, pause: [0.5, 1.8], travel: [0.4, 0.95],
    hopH: 0.035, hopRate: 12, startle: 1.9, fleeSpeed: 2.9, fleeTime: [0.5, 0.95], peck: 0, turn: 14,
    pest: 2, pestSpeed: 2.5, pestR: 1.0, pestRate: 1.6,
  },
  beetle: {
    type: 'ground', fwd: 'x', ground: true, radius: 0.8, zScale: 1.0, speed: 0.45, pause: [0.8, 2.8], travel: [0.35, 1.0],
    hopH: 0, hopRate: 8, startle: 1.5, fleeSpeed: 1.5, fleeTime: [0.5, 0.9], peck: 0, turn: 8,
    wobble: 0.3, wobbleRate: 1.8, pest: 5, pestSpeed: 1.5, pestR: 0.85, pestRate: 1.2,
  },
  awl: {
    type: 'ground', fwd: 'x', ground: true, radius: 2.2, zScale: 0.7, speed: 1.05, pause: [0.9, 2.8], travel: [0.6, 1.5],
    hopH: 0.045, hopRate: 7, startle: 0, fleeSpeed: 1.8, fleeTime: [0.4, 0.8], peck: 0.16, turn: 7,
    pest: 1, pestSpeed: 1.7, pestR: 1.35, pestRate: 0.55,
  },
  limpet: {
    type: 'ground', fwd: 'x', ground: true, radius: 0.6, zScale: 1.0, speed: 0.25, pause: [1.0, 3.0], travel: [0.25, 0.6],
    hopH: 0.035, hopRate: 3.0, startle: 1.3, fleeSpeed: 0.8, fleeTime: [0.4, 0.8], peck: 0, turn: 10,
    wobble: 0.12, wobbleRate: 2.4, pest: 4, pestSpeed: 1.25, pestR: 0.9, pestRate: 1.4,
  },
  snail: {
    type: 'ground', fwd: 'x', ground: true, radius: 1.6, zScale: 0.25, speed: 0.16, pause: [1.2, 3.4], travel: [0.7, 1.5],
    hopH: 0, hopRate: 4, startle: 0, fleeSpeed: 0.4, fleeTime: [0.5, 1.0], peck: 0, turn: 3,
    pest: 6, pestSpeed: 0.78, pestR: 1.15, pestRate: 0.45,
  },
  moth: {
    type: 'fly', fwd: 'x', radius: 1.9, zScale: 0.8, speed: 0.95, pause: [0.15, 0.9], travel: [0.5, 1.3],
    startle: 1.7, fleeSpeed: 2.0, fleeTime: [0.6, 1.2], flyAmp: 0.4, flyRate: 1.3, hoverAmp: 0.1, hoverRate: 1.8, turn: 6,
    pest: 2, pestSpeed: 1.7, pestR: 0.95, pestRate: 1.9, pestDive: 0.45,
  },
  kite: {
    type: 'fly', fwd: 'x', radius: 2.6, zScale: 0.7, speed: 0.75, pause: [0.2, 1.0], travel: [0.6, 1.4],
    startle: 2.0, fleeSpeed: 1.7, fleeTime: [0.8, 1.4], flyAmp: 0.62, flyRate: 0.9, hoverAmp: 0.2, hoverRate: 1.1, turn: 4,
    pest: 2, pestSpeed: 1.5, pestR: 1.3, pestRate: 0.7, pestDive: 0.7,
  },
  keelback: {
    type: 'glide', fwd: 'x', radius: 2.6, zScale: 0.35, speed: 0.42, pause: [0.15, 0.45], travel: [1.6, 2.6],
    startle: 3.4, fleeSpeed: 0.85, fleeTime: [1.0, 1.8], bobAmp: 0.03, bobRate: 0.55, turn: 1.6, peck: 0,
  },
  sailback: {
    type: 'glide', fwd: 'x', ground: true, radius: 5.0, zScale: 0.28, speed: 0.55, pause: [0.3, 0.8], travel: [3.0, 4.8],
    startle: 0, fleeSpeed: 0.6, fleeTime: [1, 2], bobAmp: 0.05, bobRate: 0.45, turn: 1.1, peck: 0,
  },
  bridle: {
    type: 'glide', fwd: 'x', radius: 0.2, zScale: 0.6, speed: 0.1, pause: [3.0, 6.0], travel: [0.12, 0.3],
    startle: 0, fleeSpeed: 0.2, fleeTime: [1, 2], bobAmp: 0.035, bobRate: 0.55, turn: 1.2, peck: 0,
  },
};

/** Is this material one the grounding ray should ignore (decal/glow)? */
function isDecal(material) {
  if (!material) return true;
  if (material.isMeshBasicMaterial) return true;
  if (material.transparent && material.depthWrite === false && (material.opacity ?? 1) < 0.4) return true;
  return false;
}

/**
 * Per-individual look: multiply the authored scale by a seeded factor (with
 * runts and bosses in huddles, and a rare pale or sooty coat) and clone every
 * material it uses so the hue/lightness shift never touches a shared one.
 */
function varyLook(subject, rng) {
  const o = subject.obj;
  const huddle = subject.groupBird;
  let factor;
  let coat = 0;
  const roll = rng();
  if (huddle) {
    if (roll < 0.12) { factor = between(rng, 0.74, 0.86); coat = 1; }        // runt
    else if (roll < 0.2) { factor = between(rng, 1.3, 1.44); }               // boss
    else factor = between(rng, 0.9, 1.16);
  } else if (roll < 0.07) { factor = between(rng, 0.82, 0.9); }
  else if (roll < 0.12) { factor = between(rng, 1.14, 1.24); }
  else factor = between(rng, 0.94, 1.08);
  o.scale.multiplyScalar(factor);

  let dh = between(rng, -0.03, 0.03);
  let ds = between(rng, -0.07, 0.05);
  let dl = between(rng, -0.07, 0.08);
  if (coat === 0 && rng() < 0.09) { dl += 0.17; ds -= 0.24; dh += 0.04; }     // pale / albino
  else if (coat === 0 && rng() < 0.08) { dl -= 0.15; ds -= 0.04; }            // sooty
  // Depth: the lowest parts (feet, belly, legs) sit a tone darker and the
  // back, crown and leaves a tone lighter, so a flat-shaded body reads as a
  // rounded creature instead of one solid colour.
  const bounds = _box.setFromObject(o);
  const height = Math.max(0.01, bounds.max.y - bounds.min.y);
  const toneL = [-0.07, 0.0, 0.055];
  const toneS = [-0.03, 0.0, 0.03];
  const clones = new Map();
  o.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material) return;
    const material = mesh.material;
    if (Array.isArray(material) || !material.color) return;
    mesh.getWorldPosition(_wp);
    const bucket = Math.min(2, Math.floor(clamp((_wp.y - bounds.min.y) / height, 0, 0.999) * 3));
    const key = `${material.uuid}|${bucket}`;
    let copy = clones.get(key);
    if (!copy) {
      copy = material.clone();
      copy.color.offsetHSL(dh + (bucket === 2 ? 0.006 : bucket === 0 ? -0.005 : 0), ds + toneS[bucket], dl + toneL[bucket]);
      if (typeof copy.roughness === 'number') copy.roughness = clamp(copy.roughness + 0.05, 0, 1);
      if (copy.emissive && Number.isFinite(copy.emissiveIntensity) && copy.emissiveIntensity > 0) copy.emissiveIntensity *= 0.88;
      clones.set(key, copy);
    }
    mesh.material = copy;
  });
  subject.mats = clones;
}

/**
 * First usable ground hit under (x, z) in region-root space: skips decals,
 * instanced grass, other animals and anything overhead. `s.feet` is the
 * creature's rest height (root-local) so the window is anchored on its feet.
 */
function surfaceHit(ctx, s, x, z, animalRoots) {
  _origin.set(x, s.oy + s.baseY + 1.3, z);
  _ray.set(_origin, _dir);
  _ray.far = 4.5;
  const hits = _ray.intersectObject(ctx.root, true);
  for (const hit of hits) {
    const obj = hit.object;
    if (!obj.isMesh || obj.isInstancedMesh || !obj.visible) continue;
    if (isDecal(obj.material)) continue;
    if (hit.point.y > s.feet + 0.36 || hit.point.y < s.feet - 0.9) continue;
    let p = obj;
    let skip = false;
    while (p && p !== ctx.root) { if (animalRoots.has(p)) { skip = true; break; } p = p.parent; }
    if (skip) continue;
    return hit.point.y;
  }
  return null;
}

/**
 * Rest a ground animal on the surface really beneath it (the authored heights
 * hovered or sank by 0.1–0.4 m), then shrink its roam radius so every point
 * on its wander ring stays on that same surface instead of stepping off a
 * floe, a pool rim or a path into the air.
 */
function groundSubject(ctx, s, animalRoots) {
  s.feet = _box.setFromObject(s.obj).min.y;
  const g = surfaceHit(ctx, s, s.hx, s.hz, animalRoots);
  let off = 0;
  if (g !== null) {
    off = clamp(g - s.feet, -0.45, 0.36);
    if (Math.abs(off) > 0.03) s.baseY += off;
  }
  // Standing on a pebble or a grass tussock reads as hovering once the animal
  // walks off it: if the home hit is a small bump above its immediate ring,
  // settle on the ring's median surface instead.
  if (g !== null) {
    const ring = [];
    for (let k = 0; k < 8; k += 1) {
      const a = (k + 0.5) * Math.PI / 4;
      const gg = surfaceHit(ctx, s, s.hx + Math.cos(a) * 0.4, s.hz + Math.sin(a) * 0.4, animalRoots);
      if (gg !== null) ring.push(gg);
    }
    if (ring.length >= 5) {
      ring.sort((x, y) => x - y);
      const median = ring[Math.floor(ring.length / 2)];
      if (g - median > 0.1) {
        const off2 = clamp(median - s.feet, -0.45, 0.36);
        s.baseY += off2 - off;
        off = off2;
      }
    }
  }
  s.groundY = s.feet + (g !== null ? off : 0);
  const stays = (r) => {
    for (let k = 0; k < 8; k += 1) {
      const a = k * Math.PI / 4;
      const gg = surfaceHit(ctx, s, s.hx + Math.cos(a) * r, s.hz + Math.sin(a) * r * s.cfg.zScale, animalRoots);
      if (gg === null || Math.abs(gg - s.groundY) > 0.11) return false;
    }
    return true;
  };
  let r = s.radius;
  for (let i = 0; i < 4 && !stays(r); i += 1) r *= 0.62;
  s.radius = Math.max(0.18, Math.min(s.radius, r));
}

export function enlivenCreatures(ctx, id, spec) {
  try {
    return build(ctx, id, spec);
  } catch (err) {
    console.warn(`Creature life for ${id} skipped:`, err);
    return 0;
  }
}

function build(ctx, id, spec) {
  const root = ctx.root;
  if (!root || !ctx.actors) return 0;
  const rng = mulberry32(hashString(`${id}:creatures`) ^ 0x9e3779b9);
  const subjects = [];
  const animalRoots = new Set();

  const makeSubject = (obj, kind, name, actor) => {
    const cfg = SPECIES[kind];
    if (!cfg) return null;
    let ox = 0, oz = 0, oy = 0;
    let p = obj.parent;
    while (p && p !== root) { ox += p.position.x; oz += p.position.z; oy += p.position.y; p = p.parent; }
    const s = {
      obj, kind, cfg, name, actor,
      ox, oz, oy,
      baseY: obj.position.y,
      hx: ox + obj.position.x, hz: oz + obj.position.z,
      lx: ox + obj.position.x, lz: oz + obj.position.z,
      yaw: obj.rotation.y,
      targetYaw: obj.rotation.y,
      idle: typeof obj.userData?.animate === 'function' ? obj.userData.animate : null,
      phase: rng() * 20,
      radius: cfg.radius * between(rng, 0.8, 1.15),
      speed: cfg.speed * between(rng, 0.85, 1.2),
      timer: between(rng, 0, 1.2),
      hasTarget: false, tx: 0, tz: 0,
      mode: 'wander', pestMode: 'idle', isPest: false,
      hopT: rng(), hopK: 1, peckT: 0, spinT: 0, spinFrom: 0, spinDir: 1,
      fleeCool: 0, pestCool: between(rng, 2, 7), orbitT: 0, orbitAng: 0, orbitDir: 1, orbitR: 1, diveCool: 0, diveT: 0, diveSide: 1,
      mdx: 1, mdz: 0, moving: false, yawRate: rng() < 0.5 ? 1 : -1,
      groupBird: false,
    };
    return s;
  };

  // 1. District actors (createCreature + ctx.addActor).
  const tweaks = ACTOR_TWEAKS[id] || {};
  for (const [name, obj] of Object.entries(ctx.actors)) {
    if (!obj || !obj.isObject3D) continue;
    const species = obj.userData?.species;
    if (!species) continue;
    const s = makeSubject(obj, species, name, true);
    if (!s) continue;
    if (tweaks[name]?.radius) s.radius = Math.min(s.radius, tweaks[name].radius);
    subjects.push(s);
    animalRoots.add(obj);
  }

  // 2. Baked animal groups that are not actors: the Ember coast diver huddles,
  //    their chicks and the returning parent bird.
  const baked = [];
  root.traverse((o) => {
    if (o.isGroup && o.name === 'Ember coast diver' && !animalRoots.has(o)) baked.push(o);
  });
  for (const o of baked) {
    const groupBird = o.parent && o.parent !== root;
    const kind = o.scale.x < 0.5 ? 'coastchick' : 'coastbird';
    const s = makeSubject(o, kind, groupBird ? 'coastbird' : (kind === 'coastchick' ? 'chick' : 'parentBird'), false);
    if (!s) continue;
    s.groupBird = groupBird;
    subjects.push(s);
    animalRoots.add(o);
  }
  if (!subjects.length) return 0;

  // The Last Platform's sailback is scenery, not a wanderer: rest it on the
  // grass embankment just behind the far rail, facing along the tracks toward
  // the platform, and leave it there. (Wandering made a 7 m whale pivot 180
  // degrees and sweep across the tracks and the skyline; its own idle — slow
  // breathing, leg shifts, tail sway, leaf rustle — plus the spout puffs below
  // are enough.)
  const sail = subjects.find((s) => s.kind === 'sailback');
  if (sail) {
    sail.hx = -11.6 - sail.ox; sail.hz = -5.15 - sail.oz;
    sail.lx = sail.hx; sail.lz = sail.hz;
    sail.yaw = Math.PI + 0.22; sail.targetYaw = sail.yaw;
    sail.radius = 0.05; sail.speed = 0; sail.timer = 1e9; sail.hasTarget = false;
  }

  root.updateMatrixWorld(true);

  // 3. Looks, then grounding.
  for (const s of subjects) varyLook(s, rng);
  root.updateMatrixWorld(true);
  for (const s of subjects) {
    if (s.cfg.ground) groundSubject(ctx, s, animalRoots);
    s.obj.position.y = s.baseY;
  }

  // Soft contact shadows under every ground animal: a dark radial decal that
  // follows it on the ground (it stays put through hops), so the creature sits
  // on the surface instead of looking pasted over it. Named 'Cloud shadow' so
  // the station loop echo skips them (its copy filter leaves shadows out).
  const shadowTex = contactShadowTexture();
  if (shadowTex) {
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    const shadowMats = new Map();
    for (const s of subjects) {
      if (!s.cfg.ground) continue;
      const sz = _box.setFromObject(s.obj).getSize(_size);
      const big = Math.max(sz.x, sz.z) > 2.2;
      let sm = shadowMats.get(big);
      if (!sm) {
        sm = new THREE.MeshBasicMaterial({
          map: shadowTex, color: 0x0b1020, transparent: true, depthWrite: false,
          opacity: big ? 0.74 : 0.62,
          polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
          toneMapped: false, fog: false,
        });
        shadowMats.set(big, sm);
      }
      const rx = clamp(Math.max(sz.x, sz.z) * 0.58, 0.22, 4.8);
      const rz = clamp(Math.max(sz.z * 0.85, Math.min(sz.x, sz.z) * 0.62), 0.18, 3.6);
      const sh = new THREE.Mesh(shadowGeo, sm);
      sh.name = 'Cloud shadow';
      sh.rotation.x = -Math.PI / 2;
      sh.scale.set(rx * 2, rz * 2, 1);
      sh.position.set(s.lx, (s.groundY ?? 0) + 0.028, s.lz);
      sh.renderOrder = 2;
      sh.frustumCulled = false;
      sh.castShadow = false;
      sh.receiveShadow = false;
      root.add(sh);
      s.shadow = sh;
    }
  }

  // The sailback's gentle spout: a few soft puffs rising from its blowhole
  // every seven seconds and drifting back over the raft of leaves.
  if (sail) {
    const puffs = [];
    const puffGeo = new THREE.SphereGeometry(0.3, 8, 6);
    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfff4e0, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
      const puff = new THREE.Mesh(puffGeo, mat);
      puff.castShadow = false; puff.receiveShadow = false; puff.visible = false;
      puff.position.set(3.86, 1.22, 0.05);
      sail.obj.add(puff);
      puffs.push({ puff, mat });
    }
    ctx.addAnimated(root, (t) => {
      for (let i = 0; i < puffs.length; i += 1) {
        const p = puffs[i];
        const k = ((t + i * 0.26) % 7.0) / 1.7;
        if (k >= 1) { if (p.puff.visible) p.puff.visible = false; continue; }
        p.puff.visible = true;
        const sc = 0.45 + k * 1.25;
        p.puff.scale.set(sc, sc * 0.86, sc);
        p.puff.position.set(3.86 + k * 0.42, 1.22 + k * 1.15, 0.05 - k * 0.1);
        p.mat.opacity = 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.05)) * (1 - k * 0.3);
      }
    });
  }

  // 4. One pest per district: the most characterful actor present.
  let pest = null;
  for (const s of subjects) {
    if (!s.actor || s.cfg.pest === undefined) continue;
    if (!pest || s.cfg.pest < pest.cfg.pest) pest = s;
  }
  if (pest) pest.isPest = true;

  // ---- behaviour loop -----------------------------------------------------

  const homeOf = (s, out) => { out.x = s.hx; out.z = s.hz; };
  const pickTarget = (s) => {
    if (s.isPest && s.mode === 'wander' && s.pestCool > 0) {
      // walk home first after a spell of following
      const dh = Math.hypot(s.hx - s.lx, s.hz - s.lz);
      if (dh > 0.6) { s.tx = s.hx; s.tz = s.hz; s.hasTarget = true; s.timer = 5; return; }
    }
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * s.radius;
    s.tx = s.hx + Math.cos(a) * r;
    s.tz = s.hz + Math.sin(a) * r * s.cfg.zScale;
    s.hasTarget = true;
    s.timer = 6;
  };
  const clampToHome = (s, x, z, slack = 1.35) => {
    const dx = x - s.hx, dz = z - s.hz;
    const d = Math.hypot(dx, dz) || 1;
    const max = s.radius * slack + 0.4;
    const k = Math.min(1, max / d);
    return [s.hx + dx * k, s.hz + dz * k];
  };

  const update = (time, dt, state) => {
    const step = dt > 0 ? Math.min(0.1, dt) : 0;
    const t = time || 0;
    const rootX = root.position.x, rootZ = root.position.z;
    const player = state && state.player && Number.isFinite(state.player.x) && Number.isFinite(state.player.z) ? state.player : null;
    const plx = player ? player.x - rootX : 1e9;
    const plz = player ? player.z - rootZ : 1e9;

    for (let i = 0; i < subjects.length; i += 1) {
      const s = subjects[i];
      const o = s.obj;
      const cfg = s.cfg;
      // The district's own idle pose (wings, fins, feelers, bloat).
      if (s.idle) s.idle(t + s.phase);

      // Positions are tracked in root-local space and written back at the end
      // (this update runs after the district's own animations, so a scripted
      // glide such as the keelback's or the snail's no longer resets us).
      let lx = s.lx;
      let lz = s.lz;

      const dxp = plx - lx, dzp = plz - lz;
      const pd = Math.hypot(dxp, dzp);
      s.moving = false;

      const moveToward = (tx, tz, speed) => {
        const dx = tx - lx, dz = tz - lz;
        const d = Math.hypot(dx, dz);
        if (d < 1e-4) return 0;
        const mv = Math.min(d, speed * step);
        lx += (dx / d) * mv; lz += (dz / d) * mv;
        s.mdx = dx / d; s.mdz = dz / d;
        s.moving = true;
        return mv;
      };

      if (step > 0) {
        if (s.timer > 0) s.timer -= step;
        if (s.fleeCool > 0) s.fleeCool -= step;
        if (s.peckT > 0) s.peckT -= step;
        if (s.spinT > 0) s.spinT -= step;
        if (s.pestCool > 0) s.pestCool -= step;

        if (s.isPest && s.pestMode !== 'idle') {
          // ---- the district pest: approach, circle, dive, get bored --------
          const pestSpeed = cfg.pestSpeed ?? 1.4;
          const radius = cfg.pestR ?? 1.1;
          if (s.pestMode === 'approach') {
            const ax = plx + Math.cos(s.orbitAng) * radius;
            const az = plz + Math.sin(s.orbitAng) * radius;
            moveToward(ax, az, pestSpeed);
            s.yawRate = s.orbitDir;
            if (Math.hypot(ax - lx, az - lz) < 0.45 || pd < 1.5) s.pestMode = 'orbit';
            else if (pd > 9.0) { s.pestMode = 'idle'; s.pestCool = between(rng, 7, 13); s.hasTarget = false; s.timer = 0.4; }
          } else if (s.pestMode === 'orbit') {
            s.orbitT -= step;
            s.diveCool -= step;
            s.orbitAng += s.orbitDir * step * (cfg.pestRate ?? 1.2);
            if (s.diveCool <= 0 && pd < 3.2) {
              s.pestMode = 'dive';
              s.diveT = 0.42;
              s.diveCool = between(rng, 1.8, 3.8);
              s.diveSide = rng() < 0.5 ? -1 : 1;
            } else {
              moveToward(plx + Math.cos(s.orbitAng) * radius, plz + Math.sin(s.orbitAng) * radius, pestSpeed);
            }
            if (s.orbitT <= 0 || pd > 9.5) {
              s.pestMode = 'idle';
              s.pestCool = between(rng, 9, 17);
              s.hasTarget = false;
              s.timer = 0.3;
            }
          } else if (s.pestMode === 'dive') {
            s.diveT -= step;
            const a = s.orbitAng + s.diveSide * 0.85;
            const dr = radius * 0.4;
            moveToward(plx + Math.cos(a) * dr, plz + Math.sin(a) * dr, pestSpeed * 1.9);
            if (s.diveT <= 0) s.pestMode = 'orbit';
          }
          // keep the pest from being pulled out of the district forever
          const [cx, cz] = clampToHome(s, lx, lz, 3.2);
          if (cx !== lx || cz !== lz) { lx = cx; lz = cz; }
        } else {
          // ---- startle: shy species hop / flutter away from Purl -----------
          if (cfg.startle > 0 && pd < cfg.startle && s.fleeCool <= 0 && pd > 1e-3 && s.spinT <= 0) {
            s.mode = 'flee';
            s.timer = between(rng, cfg.fleeTime[0], cfg.fleeTime[1]);
            const awayX = -dxp / pd, awayZ = -dzp / pd;
            const push = between(rng, 1.1, 1.8) + (rng() < 0.3 ? 0.6 : 0);
            const [tx, tz] = clampToHome(s, lx + awayX * push, lz + awayZ * push, 1.45);
            s.tx = tx; s.tz = tz; s.hasTarget = true;
            s.fleeCool = 2.2;
          }

          if (s.mode === 'flee') {
            moveToward(s.tx, s.tz, cfg.fleeSpeed);
            if (s.timer <= 0 || (Math.abs(s.tx - lx) + Math.abs(s.tz - lz)) < 0.1) {
              s.mode = 'wander'; s.hasTarget = false; s.timer = between(rng, 0.35, 0.9);
            }
          } else if (s.isPest && s.pestMode === 'idle' && pd < 6.5 && s.pestCool <= 0 && s.spinT <= 0) {
            // notice Purl and come over
            s.pestMode = 'approach';
            s.orbitDir = rng() < 0.5 ? 1 : -1;
            s.orbitAng = Math.atan2(lz - plz, lx - plx);
            s.orbitT = between(rng, 5, 10);
            s.diveCool = between(rng, 1.0, 2.2);
            s.hasTarget = false;
            moveToward(plx + Math.cos(s.orbitAng) * (cfg.pestR ?? 1.1), plz + Math.sin(s.orbitAng) * (cfg.pestR ?? 1.1), cfg.pestSpeed ?? 1.4);
            s.yawRate = s.orbitDir;
          } else if (s.spinT > 0) {
            // a funny little pirouette in place
            s.yaw += step * (TAU / 0.45) * s.spinDir;
            s.targetYaw = s.yaw;
          } else if (s.hasTarget) {
            const sp = s.speed * (cfg.peck > 0.3 && s.peckT > 0 ? 0.4 : 1);
            moveToward(s.tx, s.tz, sp);
            if (Math.hypot(s.tx - lx, s.tz - lz) < 0.08) {
              s.hasTarget = false;
              s.timer = between(rng, cfg.pause[0], cfg.pause[1]);
              if (cfg.peck > 0 && rng() < 0.6) s.peckT = between(rng, 0.35, 0.95);
              if (cfg.type !== 'fly' && rng() < 0.085) { s.spinT = 0.45; s.spinDir = rng() < 0.5 ? 1 : -1; s.spinFrom = s.yaw; }
            }
          } else if (s.timer <= 0) {
            pickTarget(s);
          }
        }
      }

      s.lx = lx; s.lz = lz;
      if (s.shadow) s.shadow.position.set(lx, (s.groundY ?? 0) + 0.028, lz);

      // ---- facing -----------------------------------------------------------
      if (cfg.type === 'fly' || cfg.type === 'glide') {
        s.targetYaw = s.yaw; // keep the heading; only turn while actually moving
      }
      if (s.moving && s.spinT <= 0) {
        const flip = cfg.side ? s.yawRate : 1;
        const fx = s.mdx * flip, fz = s.mdz * flip;
        // Models face +x, except the coast birds and the crab which face +z;
        // the crab scuttles sideways (its leading flank flips now and then).
        s.targetYaw = cfg.fwd === 'z' ? Math.atan2(fx, fz) : Math.atan2(-fz, fx);
        if (cfg.side && !s.hasTarget && rng() < 0.02) s.yawRate = -s.yawRate;
      }
      if (s.spinT <= 0) {
        const rate = Math.min(1, step * (cfg.turn ?? 8));
        s.yaw += angDiff(s.targetYaw, s.yaw) * rate;
      }

      // ---- pose -------------------------------------------------------------
      let hopY = 0;
      let peckTilt = 0;
      let flutter = 0;
      const fleeish = s.mode === 'flee' || (s.isPest && (s.pestMode === 'dive' || s.pestMode === 'orbit' || s.pestMode === 'approach'));
      if (cfg.hopH > 0) {
        if (s.moving) s.hopT += step * cfg.hopRate * (fleeish ? 1.5 : 1);
        const h = s.moving ? Math.abs(Math.sin(s.hopT * Math.PI)) : 0;
        hopY = h * cfg.hopH * (s.mode === 'flee' ? 1.45 : 1);
        if (s.mode === 'flee') flutter = Math.abs(Math.sin(t * 24 + s.phase)) * 0.06;
      }
      if (s.peckT > 0 && cfg.peck > 0) {
        const pulse = Math.pow(Math.max(0, Math.sin(t * 9.5 + s.phase)), 2);
        peckTilt = pulse * cfg.peck;
      }
      if (cfg.type === 'fly') {
        const bob = Math.sin(t * cfg.hoverRate + s.phase) * cfg.hoverAmp;
        hopY = bob + Math.sin(t * cfg.flyRate + s.phase * 1.7) * cfg.flyAmp * 0.45;
        if (s.isPest && s.pestMode === 'dive') hopY -= cfg.pestDive ?? 0.5;
        else if (s.isPest && (s.pestMode === 'orbit' || s.pestMode === 'approach')) hopY += 0.12;
        if (s.mode === 'flee') hopY += 0.45;
        flutter = Math.sin(t * 18 + s.phase) * 0.05;
      } else if (cfg.type === 'glide' && cfg.bobAmp) {
        hopY = Math.sin(t * cfg.bobRate + s.phase * 0.2) * cfg.bobAmp;
      }
      const wob = cfg.wobble ? Math.sin(t * (cfg.wobbleRate ?? 2) + s.phase) * cfg.wobble * (s.mode === 'flee' ? 2 : 1) : 0;

      o.position.x = lx - s.ox;
      o.position.z = lz - s.oz;
      o.position.y = s.baseY + hopY;
      o.rotation.y = s.yaw + wob;
      if (cfg.fwd === 'z') {
        o.rotation.x = peckTilt + flutter;
        o.rotation.z = Math.sin(t * 0.9 + s.phase) * 0.022 + flutter * 0.6 * Math.sin(t * 24 + s.phase);
      } else {
        o.rotation.x = 0;
        o.rotation.z = -peckTilt + flutter * (cfg.type === 'fly' ? 1 : 0.5);
      }
    }
  };

  ctx.addAnimated(root, update);
  // Pose once so the district never shows a frame at the unauthored rest height.
  update(0, 0, null);
  root.userData.creatureLife = subjects;
  return subjects.length;
}
