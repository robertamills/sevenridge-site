// Stylized, low-poly winter model of the property for the hunt home page.
// Built from the public listing (1.5-story house, attached 2-car garage, back deck,
// walk-out basement, ~1.8 wooded acres) and Bob's yard photos. Hiding spots are
// deliberately left out so the model gives no answers away.
// Bundle: npx esbuild hunt/src/yard3d.js --bundle --minify --format=esm --outfile=hunt/yard3d.bundle.js
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// x = east, z = south (north is -z). Metres.
const LOT = { w: 84, d: 92 };
const ground = (x, z) => {
  // Gentle fall toward the lake in the south, so the back of the house walks out.
  const s = Math.max(0, z + 4);
  const fall = s < 24 ? s * 0.11 : 2.64 + (s - 24) * 0.04;
  return -fall + Math.sin(x * 0.09) * Math.cos(z * 0.07) * 0.2;
};

const C = {
  snow: 0xf1f4f7, snowShade: 0xdde5ec, siding: 0xf4f2ec, trim: 0xffffff, roof: 0x3b4048, roofSnow: 0xeef2f6,
  shutter: 0x1f2328, deck: 0x8a4b3c, glass: 0xffc76a, bark: 0x5b4636, barkDark: 0x40332a, pine: 0x1f4a33,
  pine2: 0x2a5c40, road: 0x4a4d52, drive: 0x8d8f93, water: 0x6f9fbf, shed: 0x9a5b3f, fence: 0x7a6a58,
};

export function mountYard(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc9d8e4, 90, 230);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 600);
  const HOME = new THREE.Vector3(40, 30, -46);
  camera.position.copy(HOME);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 4);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 14;
  controls.maxDistance = 150;
  controls.maxPolarAngle = Math.PI * 0.47; // never dip under the ground
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.6;
  controls.screenSpacePanning = false;
  controls.addEventListener("start", () => { controls.autoRotate = false; });

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3a4a3c, 0.85));
  const sun = new THREE.DirectionalLight(0xffe2b8, 1.6);
  sun.position.set(-60, 70, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 220 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
  const glow = (color, i = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i, roughness: 0.4 });
  const box = (w, h, d, m) => { const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); g.castShadow = g.receiveShadow = true; return g; };
  const put = (obj, x, z, y = 0) => { obj.position.set(x, ground(x, z) + y, z); scene.add(obj); return obj; };

  // ---------- terrain ----------
  const geo = new THREE.PlaneGeometry(520, 520, 160, 160).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const cSnow = new THREE.Color(C.snow), cShade = new THREE.Color(C.snowShade);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, ground(x, z));
    const c = cSnow.clone().lerp(cShade, Math.min(1, Math.abs(Math.sin(x * 0.3 + z * 0.17)) * 0.6));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  land.receiveShadow = true;
  scene.add(land);

  // Lake to the south, past the woods.
  const lake = new THREE.Mesh(new THREE.CircleGeometry(48, 48).scale(1.5, 1, 0.75).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: C.water, roughness: 0.15, metalness: 0.2 }));
  lake.position.set(-10, ground(-10, 86) + 0.35, 92);
  scene.add(lake);

  // Road along the north edge and the driveway to the garage.
  // Flat strips (road, driveway) that hug the terrain.
  function strip(w, d, cx, cz, color, lift) {
    const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / 2), Math.ceil(d / 2)).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i) + cx, p.getZ(i) + cz) + lift);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(color)); m.position.set(cx, 0, cz); m.receiveShadow = true; scene.add(m); return m;
  }
  strip(300, 7, 0, -LOT.d / 2 - 4, C.road, 0.08);
  strip(5, 42, 19, -25, C.drive, 0.1);
  strip(9, 7, 16.5, -3.5, C.drive, 0.11);

  // ---------- house ----------
  const house = new THREE.Group();
  const siding = mat(C.siding), roofM = mat(C.roof), snowM = mat(C.roofSnow), trim = mat(C.trim), shut = mat(C.shutter);
  const win = glow(C.glass, 0.9);

  // Walk-out basement wall exposed at the back.
  const base = box(16, 3, 11, mat(0xe6e2d8)); base.position.set(0, -1.5, 0); house.add(base);
  const main = box(16, 3.2, 11, siding); main.position.set(0, 1.6, 0); house.add(main);

  // Steep gable roof running east-west (1.5 stories, rooms in the roof).
  const roofShape = new THREE.Shape([new THREE.Vector2(-6.6, 0), new THREE.Vector2(6.6, 0), new THREE.Vector2(0, 5.2)]);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 17, bevelEnabled: false }).translate(0, 0, -8.5).rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, roofM); roof.position.y = 3.2; roof.castShadow = true; house.add(roof);
  const roofCap = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-5.2, 1.1), new THREE.Vector2(5.2, 1.1), new THREE.Vector2(0, 5.35)]), { depth: 16.6, bevelEnabled: false }).translate(0, 0, -8.3).rotateY(Math.PI / 2), snowM);
  roofCap.position.y = 3.25; house.add(roofCap);
  // Gable-end walls (white board and batten, as in the photos).
  const gableShape = new THREE.Shape([new THREE.Vector2(-5.5, 0), new THREE.Vector2(5.5, 0), new THREE.Vector2(0, 4.3)]);
  for (const sx of [-8.01, 8.01]) {
    const g = new THREE.Mesh(new THREE.ShapeGeometry(gableShape).rotateY(sx < 0 ? -Math.PI / 2 : Math.PI / 2), trim);
    g.position.set(sx, 3.2, 0); house.add(g);
    const gw = box(0.1, 1.3, 1.1, win); gw.position.set(sx * 1.003, 4.6, 0); house.add(gw);
  }
  // Dormers on the front.
  for (const dx of [-3.5, 3.5]) {
    const d = box(2.2, 1.8, 2.4, siding); d.position.set(dx, 4.5, -4.3); house.add(d);
    const dr = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.2, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.35), roofM); dr.position.set(dx, 6, -4.3); house.add(dr);
    const dw = box(1.1, 1.0, 0.1, win); dw.position.set(dx, 4.5, -5.52); house.add(dw);
  }
  // Front windows with black shutters, door, and the living room bay window.
  for (const wx of [-5.5, 2.2, 5.6]) {
    const w = box(1.3, 1.5, 0.1, win); w.position.set(wx, 1.8, -5.53); house.add(w);
    for (const s of [-1, 1]) { const sh = box(0.45, 1.6, 0.08, shut); sh.position.set(wx + s * 0.95, 1.8, -5.56); house.add(sh); }
  }
  const door = box(1.1, 2.2, 0.12, mat(0x7a1f26)); door.position.set(-1.6, 1.1, -5.55); house.add(door);
  const bay = box(3.4, 1.8, 1.0, siding); bay.position.set(-5.5, 1.7, -6); house.add(bay);
  const bayGlass = box(3.0, 1.3, 0.1, win); bayGlass.position.set(-5.5, 1.8, -6.52); house.add(bayGlass);
  const brick = box(16.05, 1.0, 0.15, mat(0xa8a39a)); brick.position.set(0, 0.5, -5.52); house.add(brick);
  // Back: sunroom with lots of glass, back windows, basement walk-out doors.
  const sun1 = box(5, 2.8, 3.4, siding); sun1.position.set(-3, 1.4, 7.1); house.add(sun1);
  const sunGlass = box(4.4, 1.8, 0.1, win); sunGlass.position.set(-3, 1.6, 8.82); house.add(sunGlass);
  const sunRoof = box(5.4, 0.3, 3.8, snowM); sunRoof.position.set(-3, 2.95, 7.1); house.add(sunRoof);
  for (const wx of [2.5, 5.8]) { const w = box(1.4, 1.4, 0.1, win); w.position.set(wx, 1.8, 5.53); house.add(w); }
  for (const wx of [-6, 4]) { const w = box(1.6, 1.9, 0.1, win); w.position.set(wx, -1.4, 5.53); house.add(w); }
  const chimney = box(1.1, 3, 1.1, mat(0x8c8a86)); chimney.position.set(4.5, 6.4, 1.5); house.add(chimney);

  // Attached two-car garage on the east end.
  const garage = box(7.5, 3, 8.5, siding); garage.position.set(11.75, 1.5, -1.2); house.add(garage);
  const gRoof = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-4.8, 0), new THREE.Vector2(4.8, 0), new THREE.Vector2(0, 2.6)]), { depth: 8, bevelEnabled: false }).translate(0, 0, -4).rotateY(Math.PI / 2), roofM);
  gRoof.position.set(11.75, 3, -1.2); gRoof.castShadow = true; house.add(gRoof);
  const gSnow = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-3.6, 0.7), new THREE.Vector2(3.6, 0.7), new THREE.Vector2(0, 2.66)]), { depth: 7.8, bevelEnabled: false }).translate(0, 0, -3.9).rotateY(Math.PI / 2), snowM);
  gSnow.position.set(11.75, 3.02, -1.2); house.add(gSnow);
  const gDoor = box(5.8, 2.3, 0.1, mat(0xe9e6df)); gDoor.position.set(11.75, 1.15, -5.47); house.add(gDoor);
  for (let i = 0; i < 4; i++) { const l = box(5.8, 0.04, 0.12, mat(0xcfcac0)); l.position.set(11.75, 0.45 + i * 0.55, -5.5); house.add(l); }

  // Wrap-around redwood deck on the back with railings and a ramp.
  const deckM = mat(C.deck);
  const deckY = 0.1;
  const deck = box(15, 0.3, 5.5, deckM); deck.position.set(1.2, deckY, 11.6); house.add(deck);
  const deck2 = box(5, 0.3, 6, deckM); deck2.position.set(-8.5, deckY - 0.4, 13.5); house.add(deck2);
  const rail = (w, d, x, z, y) => { const r = box(w, 0.12, d, deckM); r.position.set(x, y + 1.0, z); house.add(r);
    const n = Math.max(2, Math.round(Math.max(w, d) / 1.2));
    for (let i = 0; i <= n; i++) { const p = box(0.12, 1.0, 0.12, deckM); const t = i / n - 0.5; p.position.set(x + (w > d ? t * w : 0), y + 0.5, z + (d > w ? t * d : 0)); house.add(p); } };
  rail(15, 0.12, 1.2, 14.35, deckY); rail(0.12, 5.5, 8.7, 11.6, deckY);
  rail(5, 0.12, -8.5, 16.5, deckY - 0.4); rail(0.12, 6, -11, 13.5, deckY - 0.4);
  for (const [px, pz] of [[-5.8, 14.2], [1, 14.2], [8.4, 14.2], [-10.8, 16.3], [-6.2, 16.3]]) { const leg = box(0.3, 3.5, 0.3, deckM); leg.position.set(px, -1.8, pz); house.add(leg); }
  house.position.set(0, ground(0, -5.5), 0);
  scene.add(house);

  // ---------- trees ----------
  const barkM = mat(C.bark), barkD = mat(C.barkDark), pineM = mat(C.pine), pine2M = mat(C.pine2), snowTip = mat(C.snow);
  const rnd = mulberry32(17);
  function bareTree(x, z, h = 12, spread = 1) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * spread, 0.42 * spread, h * 0.55, 6), barkM);
    trunk.position.y = h * 0.275; trunk.castShadow = true; t.add(trunk);
    const limbs = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < limbs; i++) {
      const len = h * (0.3 + rnd() * 0.25);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16 * spread, len, 5), rnd() > 0.5 ? barkM : barkD);
      b.geometry.translate(0, len / 2, 0);
      b.position.y = h * (0.35 + rnd() * 0.25);
      b.rotation.set((rnd() - 0.5) * 1.4, rnd() * Math.PI * 2, 0.35 + rnd() * 0.5);
      b.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2);
      b.castShadow = true; t.add(b);
    }
    return put(t, x, z);
  }
  function pine(x, z, h = 11, lit = false) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, h * 0.3, 6), barkD); trunk.position.y = h * 0.15; t.add(trunk);
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const r = h * 0.3 * (1 - i / (tiers + 0.6)), ch = h * 0.34;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, ch, 8), i % 2 ? pine2M : pineM);
      cone.position.y = h * 0.22 + i * h * 0.19 + ch / 2; cone.castShadow = true; t.add(cone);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, ch * 0.32, 8), snowTip);
      cap.position.y = cone.position.y + ch * 0.36; t.add(cap);
    }
    if (lit) t.userData.lit = true;
    return put(t, x, z);
  }

  // Front yard: the big lit white pine and pin oaks toward the road.
  const bigPine = pine(-6, -27, 17, true);
  bareTree(-11, -24, 14, 1.3);
  bareTree(8, -19, 13, 1.2);
  bareTree(4, -34, 11, 1);
  bareTree(-20, -36, 12, 1.1);
  pine(28, -36, 10);
  pine(-32, -40, 9);
  // East edge, toward the neighbors.
  for (const [x, z] of [[34, -12], [37, 6], [31, 20], [36, 32]]) bareTree(x, z, 11 + rnd() * 3);
  // Woods wrapping the west and south edges.
  for (let i = 0; i < 70; i++) {
    const t = rnd();
    let x, z;
    if (t < 0.45) { x = -LOT.w / 2 - rnd() * 18 + 4; z = -30 + rnd() * 95; } else { x = -LOT.w / 2 + rnd() * (LOT.w + 10); z = LOT.d / 2 - 14 + rnd() * 22; }
    if (Math.hypot(x + 12, z - 30) < 7) continue; // keep the shed clear
    if (rnd() < 0.3) pine(x, z, 8 + rnd() * 6); else bareTree(x, z, 10 + rnd() * 6, 0.8 + rnd() * 0.5);
  }
  // Scattered yard trees.
  for (const [x, z] of [[-22, -6], [-30, 28], [22, 26], [-18, 40], [10, 34]]) bareTree(x, z, 10 + rnd() * 3);

  // Christmas lights on the big pine.
  const bulbColors = [0xff3b4f, 0xffd257, 0x4cd38a, 0x5aa9ff, 0xff8a3b, 0xd47bff];
  const bulbs = [];
  {
    const h = 17;
    const bulbGeo = new THREE.SphereGeometry(0.16, 8, 6);
    for (let i = 0; i < 150; i++) {
      const f = i / 150;
      const y = h * 0.25 + f * h * 0.7;
      const r = h * 0.3 * (1 - f * 0.92) + 0.15;
      const a = f * Math.PI * 2 * 7.5;
      const m = glow(bulbColors[i % bulbColors.length], 2.2);
      const b = new THREE.Mesh(bulbGeo, m);
      b.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      b.userData.phase = rnd() * Math.PI * 2;
      bigPine.add(b); bulbs.push(b);
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), glow(0xffe08a, 3));
    star.position.y = h * 0.98; bigPine.add(star); bulbs.push(star);
    const pl = new THREE.PointLight(0xffc27a, 30, 22, 2); pl.position.y = 6; bigPine.add(pl);
  }

  // ---------- outbuildings and yard ----------
  // Shed out back, on the way to the lake.
  const shed = new THREE.Group();
  const shedBody = box(4.5, 2.6, 3.6, mat(C.shed)); shedBody.position.y = 1.3; shed.add(shedBody);
  const shedRoof = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-2.7, 0), new THREE.Vector2(2.7, 0), new THREE.Vector2(0, 1.6)]), { depth: 4.2, bevelEnabled: false }).translate(0, 0, -2.1), snowM);
  shedRoof.position.y = 2.6; shedRoof.castShadow = true; shed.add(shedRoof);
  const shedDoor = box(1.6, 2, 0.08, mat(0xf1e9dc)); shedDoor.position.set(0, 1, -1.84); shed.add(shedDoor);
  put(shed, -12, 30).rotation.y = 0.15;

  // Path from the shed down to the lake.
  for (let i = 0; i < 12; i++) {
    const step = new THREE.Mesh(new THREE.CircleGeometry(0.6, 6).rotateX(-Math.PI / 2), mat(0xb9b2a5));
    put(step, -12 + Math.sin(i * 0.5) * 2, 34 + i * 3.2, 0.05);
  }

  // Vegetable garden beds and the chicken coop on the west side.
  for (const [x, z] of [[-27, 4], [-27, 9], [-22, 4], [-22, 9]]) {
    const bed = new THREE.Group();
    const frame = box(3.6, 0.4, 3, mat(0x7a5a3c)); frame.position.y = 0.2; bed.add(frame);
    const soil = box(3.2, 0.42, 2.6, mat(C.snow)); soil.position.y = 0.22; bed.add(soil);
    put(bed, x, z);
  }
  const coop = new THREE.Group();
  const coopBody = box(3, 2, 2.4, mat(0xb4443a)); coopBody.position.y = 1.3; coop.add(coopBody);
  const coopRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.2, 4).rotateY(Math.PI / 4).scale(1.1, 1, 0.9), snowM); coopRoof.position.y = 2.9; coop.add(coopRoof);
  for (const [lx, lz] of [[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]]) { const leg = box(0.15, 0.5, 0.15, barkD); leg.position.set(lx, 0.25, lz); coop.add(leg); }
  put(coop, -33, 20);
  const fenceM = mat(C.fence);
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const post = box(0.12, 1.2, 0.12, fenceM);
    put(post, -33 + Math.cos(a) * 5, 20 + Math.sin(a) * 4, 0.6);
  }

  // Neighbors' house to the east.
  const nb = new THREE.Group();
  const nbBody = box(13, 3.4, 10, mat(0xc9c2b4)); nbBody.position.y = 1.7; nb.add(nbBody);
  const nbRoof = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-5.6, 0), new THREE.Vector2(5.6, 0), new THREE.Vector2(0, 3.2)]), { depth: 14, bevelEnabled: false }).translate(0, 0, -7).rotateY(Math.PI / 2), snowM);
  nbRoof.position.y = 3.4; nb.add(nbRoof);
  for (const wx of [-3, 3]) { const w = box(1.4, 1.3, 0.1, win); w.position.set(wx, 1.8, -5.05); nb.add(w); }
  put(nb, 62, -4);

  // Mailbox by the road and a few snowmen-free snow drifts for texture.
  const mbPost = box(0.15, 1.1, 0.15, barkD); put(mbPost, 23, -44, 0.55);
  const mb = box(0.5, 0.45, 0.8, mat(0x22262b)); put(mb, 23, -44, 1.25);

  // ---------- falling snow ----------
  const flakeCount = 1400;
  const flakeGeo = new THREE.BufferGeometry();
  const fp = new Float32Array(flakeCount * 3);
  for (let i = 0; i < flakeCount; i++) { fp[i * 3] = (rnd() - 0.5) * 180; fp[i * 3 + 1] = rnd() * 60; fp[i * 3 + 2] = (rnd() - 0.5) * 180; }
  flakeGeo.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.85, depthWrite: false }));
  scene.add(flakes);

  // ---------- loop ----------
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still) controls.autoRotate = false;
  let visible = true, running = false, raf = 0;
  const clock = new THREE.Clock();

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 62 : 42; // tall phone screens need a wider view
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);

  function frame() {
    raf = 0;
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    controls.update(dt);
    if (!still) {
      for (const b of bulbs) b.material.emissiveIntensity = 1.2 + Math.max(0, Math.sin(t * 2.2 + (b.userData.phase || 0))) * 2;
      const p = flakeGeo.attributes.position;
      for (let i = 0; i < flakeCount; i++) {
        let y = p.getY(i) - dt * 3.2;
        if (y < -3) y = 60;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.4);
      }
      p.needsUpdate = true;
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function setRunning(on) {
    on = on && visible;
    if (on === running) return;
    running = on;
    if (running && !raf) { clock.getDelta(); raf = requestAnimationFrame(frame); }
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; setRunning(el.isConnected && visible); }).observe(el);
  document.addEventListener("visibilitychange", () => setRunning(!document.hidden && el.isConnected));
  resize();

  return {
    resetView() { camera.position.copy(HOME); controls.target.set(0, 0, 4); controls.autoRotate = !still; },
    start() { resize(); setRunning(true); },
    stop() { setRunning(false); },
  };
}

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
