/* The committee room in 3D. Each committee gets its own table, walls and light, all in the page's grey, black and orange-red.
   createRoom() gives { canvas, set(state), size(), stop() }. The page falls back to its flat drawing if this file cannot run. */
import * as THREE from "./three.module.min.js";

const HOT = 0xff512f, INK = 0x0b0b0b;
/* table, wall, roof, dark room or light room */
const ROOMS = {
  unsc: ["horseshoe", "mural", "ring", 0], disec: ["hemi", "fins", "dome", 0], nato: ["ring", "rings", "ring", 1], iaea: ["hemi", "atom", "ring", 0],
  ecofin: ["hemi", "bars", "none", 0], wto: ["square", "windows", "grid", 0], g20: ["oval", "screens", "ring", 1], ecosoc: ["hemi", "curtain", "grid", 0],
  unhrc: ["hemi", "drops", "drops", 0], sochum: ["hemi", "arches", "none", 0], unhcr: ["square", "tents", "none", 0], who: ["oval", "pulse", "ring", 0],
  arab: ["oval", "arches", "dome", 0], eu: ["ring", "lattice", "grid", 0], aupsc: ["ring", "columns", "dome", 0], asean: ["square", "steps", "grid", 0],
  saarc: ["oval", "peaks", "none", 0], oic: ["ring", "tiles", "dome", 0], cabinet: ["long", "windows", "none", 1], adhoc: ["hex", "screens", "grid", 1], custom: ["horseshoe", "blocks", "ring", 1]
};

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;
/* Every table is a line on the floor. The chair sits at its middle (open tables) or its start (closed ones), at the back. */
function polygon(points) {
  const legs = points.map((p, i) => { const q = points[(i + 1) % points.length]; return [p, q, Math.hypot(q[0] - p[0], q[1] - p[1])]; }), sum = legs.reduce((n, l) => n + l[2], 0);
  return (t) => { let d = (t % 1) * sum; for (const [p, q, len] of legs) { if (d <= len) return [lerp(p[0], q[0], d / len), lerp(p[1], q[1], d / len)]; d -= len; } return points[0]; };
}
const TABLES = {
  horseshoe: { closed: false, at: (t) => { const R = 3.5, leg = 2.6, arc = Math.PI * R * 0.86, all = arc + leg * 2; let d = t * all; if (d < leg) return [-R, leg - 0.4 - d]; d -= leg; if (d < arc) { const a = Math.PI * (1 - d / arc); return [Math.cos(a) * R, -0.4 - Math.sin(a) * R * 0.72]; } return [R, d - arc - 0.4]; } },
  hemi: { closed: false, at: (t) => { const a = Math.PI * (0.98 - 0.96 * t); return [Math.cos(a) * 4.7, -Math.sin(a) * 3.7 + 1.5]; } },
  ring: { closed: true, at: (t) => { const a = TAU * t; return [Math.sin(a) * 3.8, -Math.cos(a) * 3.1]; } },
  oval: { closed: true, at: (t) => { const a = TAU * t; return [Math.sin(a) * 4.8, -Math.cos(a) * 2.5]; } },
  square: { closed: true, at: polygon([[0, -2.8], [3.6, -2.8], [3.6, 2.4], [-3.6, 2.4], [-3.6, -2.8]]) },
  hex: { closed: true, at: polygon([[0, -2.9], [2.3, -2.9], [4.3, 0], [2.3, 2.7], [-2.3, 2.7], [-4.3, 0], [-2.3, -2.9]]) },
  long: { closed: true, at: polygon([[0, -3.4], [1.5, -3.4], [1.9, 3], [-1.9, 3], [-1.5, -3.4]]) }
};

function sweep(table, width, height, mat) {
  const n = 96, ring = table.closed ? n : n + 1, pos = [], idx = [], C = [0, 0];
  const at = (i) => table.at(table.closed ? (i % n) / n : i / n);
  for (let i = 0; i < ring; i++) {
    const p = at(i), a = at(table.closed ? (i + n - 1) % n : Math.max(0, i - 1)), b = at(table.closed ? (i + 1) % n : Math.min(n, i + 1));
    let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx = nx / l * width / 2; nz = nz / l * width / 2;
    pos.push(p[0] + nx, height, p[1] + nz, p[0] - nx, height, p[1] - nz, p[0] + nx, 0, p[1] + nz, p[0] - nx, 0, p[1] - nz);
    C[0] += p[0]; C[1] += p[1];
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4, b = ((i + 1) % ring) * 4;
    if (!table.closed && i === n) break;
    idx.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 2, b, b + 2, a + 2, a + 1, a + 3, b + 1, b + 1, a + 3, b + 3);
  }
  if (!table.closed) idx.push(0, 2, 1, 1, 2, 3, n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 1, n * 4 + 3, n * 4 + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  const m = new THREE.Mesh(flat, mat); m.castShadow = m.receiveShadow = true;
  return m;
}

function words(text, w, h, size, fill, back) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d");
  if (back) { x.fillStyle = back; x.fillRect(0, 0, w, h); }
  x.fillStyle = fill; x.textAlign = "center"; x.textBaseline = "middle";
  do { x.font = "700 " + size + 'px "Exo 2","Trebuchet MS",sans-serif'; size -= 3; } while (x.measureText(text).width > w * 0.9 && size > 14);
  x.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function createRoom(options) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1.6, 0.1, 80), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const st = { room: "", sig: "", seats: [], busy: false }, view = { mx: 0, my: 0, x: 0, y: 0, look: new THREE.Vector3(0, 0.7, 0), turn: 0 };
  let shell = null, people = null, raf = 0, dirty = true, last = 0, slow = 0, quality = Math.min(devicePixelRatio || 1, 1.75), width = 0, height = 0, dark = 0;

  const mats = {};
  function palette() {
    const m = (color, rough, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: 0 }, extra));
    Object.assign(mats, {
      floor: m(dark ? 0x1b1b1b : 0xdedede, 0.75), wall: m(dark ? 0x232323 : 0xececec, 0.95), trim: m(dark ? 0x343434 : 0xffffff, 0.8), deep: m(dark ? 0x0d0d0d : 0x2b2b2b, 0.7),
      hot: m(HOT, 0.55), table: m(dark ? 0xe9e9e9 : 0xfafafa, 0.38, { side: THREE.DoubleSide }), under: m(INK, 0.6, { side: THREE.DoubleSide }), chair: m(INK, 0.5), white: m(0xf6f6f6, 0.45), black: m(0x111111, 0.42),
      lit: m(HOT, 0.45, { emissive: HOT, emissiveIntensity: 0.35 }), glow: m(0xffffff, 1, { emissive: 0xffffff, emissiveIntensity: dark ? 0.9 : 0.55 })
    });
  }
  const box = (w, h, d, mat, x, y, z, into) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  const add = (geo, mat, x, y, z, into) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  const drop = (group) => { if (!group) return; group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); scene.remove(group); };

  const Z = -7.4; /* the back wall */
  const WALLS = {
    mural: (g) => { let k = 7; for (let i = 0; i < 11; i++) for (let j = 0; j < 5; j++) { k = (k * 73 + 41) % 97; box(0.96, 0.76, 0.1 + (k % 5) * 0.09, k % 13 === 0 ? mats.hot : k % 4 === 0 ? mats.deep : k % 3 === 0 ? mats.trim : mats.wall, i - 5, 2.2 + j * 0.8, Z + 0.25, g); } },
    fins: (g) => { for (let i = 0; i < 34; i++) box(0.12, 6.2, 0.55, i === 25 ? mats.hot : mats.trim, i * 0.55 - 9.1, 3.1, Z + 0.35, g); },
    rings: (g) => { [2.1, 1.55, 1].forEach((r, i) => add(new THREE.TorusGeometry(r, 0.07, 12, 72), i === 1 ? mats.lit : mats.glow, 0, 3.7, Z + 0.3, g)); },
    atom: (g) => { for (const a of [0, 1, 2]) { const t = add(new THREE.TorusGeometry(1.9, 0.05, 10, 72), mats.deep, 0, 3.6, Z + 0.7, g); t.scale.y = 0.38; t.rotation.z = a * Math.PI / 3; } add(new THREE.SphereGeometry(0.36, 32, 20), mats.hot, 0, 3.6, Z + 0.7, g); },
    bars: (g) => { [1.4, 2.2, 1.8, 3.1, 2.6, 3.9, 3.3, 4.6, 5.3].forEach((h, i) => box(0.95, h, 0.35, i === 8 ? mats.hot : i % 2 ? mats.trim : mats.deep, i * 1.25 - 5, h / 2, Z + 0.35, g)); },
    windows: (g) => { for (let i = 0; i < 6; i++) { box(1.7, 4.4, 0.08, mats.glow, i * 2.3 - 5.75, 2.9, Z + 0.2, g); box(0.07, 4.4, 0.16, mats.deep, i * 2.3 - 5.75, 2.9, Z + 0.26, g); box(1.7, 0.07, 0.16, mats.deep, i * 2.3 - 5.75, 3.6, Z + 0.26, g); } },
    screens: (g) => { for (let i = 0; i < 5; i++) box(2.3, 1.45, 0.12, i === 3 ? mats.lit : mats.deep, i * 2.5 - 5, 3.9, Z + 0.35, g); for (let i = 0; i < 4; i++) box(2.3, 1.45, 0.12, i === 0 ? mats.glow : mats.deep, i * 2.5 - 3.75, 2.2, Z + 0.35, g); },
    curtain: (g) => { for (let i = 0; i < 44; i++) add(new THREE.CylinderGeometry(0.22, 0.22, 6.2, 10), i > 28 && i < 34 ? mats.hot : mats.trim, i * 0.4 - 8.6, 3.1, Z + 0.2, g); },
    drops: (g) => { for (let i = 0; i < 15; i++) for (let j = 0; j < 4; j++) add(new THREE.SphereGeometry(0.16 + ((i * 7 + j * 3) % 5) * 0.045, 18, 12), (i * 5 + j) % 19 === 0 ? mats.hot : mats.trim, i * 0.95 - 6.6, 1.9 + j * 0.95, Z + 0.35, g); },
    arches: (g) => { for (let i = 0; i < 5; i++) { const x = i * 2.6 - 5.2; add(new THREE.TorusGeometry(0.95, 0.12, 12, 40, Math.PI), i === 2 ? mats.hot : mats.trim, x, 3.3, Z + 0.35, g); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.12, 0.12, 3.3, 14), i === 2 ? mats.hot : mats.trim, x + s * 0.95, 1.65, Z + 0.35, g); } },
    tents: (g) => { for (let i = 0; i < 6; i++) { const t = add(new THREE.ConeGeometry(1.25, 1.7 + (i % 3) * 0.6, 4), i === 4 ? mats.hot : i % 2 ? mats.trim : mats.deep, i * 2.1 - 5.25, 2.6, Z + 0.4, g); t.scale.z = 0.25; } },
    pulse: (g) => { [0.3, 0.3, 0.3, 0.9, 0.3, 1.5, 3.9, 2.2, 0.8, 0.3, 1.1, 0.3, 0.3, 0.3].forEach((h, i) => box(0.42, h, 0.3, i === 6 ? mats.hot : i % 2 ? mats.trim : mats.deep, i * 0.82 - 5.3, 3.5, Z + 0.35, g)); },
    lattice: (g) => { for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { box(1.25, 1.1, 0.1, (i * 3 + j * 5) % 17 === 0 ? mats.hot : (i + j) % 2 ? mats.trim : mats.glow, i * 1.4 - 5.6, 1.7 + j * 1.24, Z + 0.3, g); } },
    columns: (g) => { for (let i = 0; i < 8; i++) add(new THREE.CylinderGeometry(0.34, 0.42, 6, 24), i === 6 ? mats.hot : mats.trim, i * 1.9 - 6.65, 3, Z + 0.6, g); },
    steps: (g) => { for (let i = 0; i < 6; i++) box(12 - i * 1.8, 0.62, 0.9 - i * 0.12, i === 5 ? mats.hot : i % 2 ? mats.trim : mats.deep, 0, 1.6 + i * 0.64, Z + 0.4, g); },
    peaks: (g) => { [[-4.6, 3.4], [-2.3, 4.8], [0.2, 5.6], [2.6, 4.3], [4.9, 3.1]].forEach(([x, h], i) => { const c = add(new THREE.ConeGeometry(1.8, h, 4), i === 2 ? mats.hot : i % 2 ? mats.deep : mats.trim, x, h / 2 + 0.2, Z + 0.4, g); c.scale.z = 0.25; c.rotation.y = Math.PI / 4; }); },
    tiles: (g) => { for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { const o = box(0.78, 0.78, 0.18, (i + j * 2) % 11 === 0 ? mats.hot : (i + j) % 2 ? mats.trim : mats.deep, i * 1.18 - 5.3, 1.9 + j * 1.16, Z + 0.3, g); o.rotation.z = Math.PI / 4; } },
    blocks: (g) => { for (let i = 0; i < 9; i++) box(1.35, 1.5 + ((i * 5) % 7) * 0.6, 0.4 + (i % 3) * 0.3, i === 6 ? mats.hot : i % 2 ? mats.trim : mats.deep, i * 1.42 - 5.7, 0.75 + ((i * 5) % 7) * 0.3, Z + 0.4, g); }
  };
  const ROOFS = {
    none: () => {},
    ring: (g) => { const r = add(new THREE.TorusGeometry(3.4, 0.09, 12, 90), mats.glow, 0, 5.7, -0.6, g); r.rotation.x = Math.PI / 2; r.castShadow = false; },
    dome: (g) => { for (const s of [4.6, 3.3, 2]) { const r = add(new THREE.TorusGeometry(s, 0.05, 10, 80), s === 3.3 ? mats.glow : mats.trim, 0, 5.1 + (4.6 - s) * 0.4, -0.8, g); r.rotation.x = Math.PI / 2; r.castShadow = false; } },
    grid: (g) => { for (let i = -3; i <= 3; i++) { const b = box(0.1, 0.1, 9, mats.glow, i * 1.9, 5.9, -1.5, g); b.castShadow = false; } },
    drops: (g) => { for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.7 + (i % 7) * 0.55, o = add(new THREE.SphereGeometry(0.13 + (i % 3) * 0.06, 16, 12), i === 9 ? mats.hot : mats.white, Math.cos(a) * r, 4.7 + ((i * 5) % 7) * 0.17, Math.sin(a) * r * 0.7 - 1.2, g); o.castShadow = false; } }
  };

  function buildShell() {
    drop(shell); shell = new THREE.Group(); scene.add(shell);
    const [tableId, wall, roof, night] = ROOMS[st.room] || ROOMS.custom;
    dark = night; palette();
    const air = dark ? 0x161616 : 0xe6e6e6;
    scene.background = new THREE.Color(air); scene.fog = new THREE.Fog(air, 14, 30);
    gl.toneMappingExposure = dark ? 1.15 : 1.02;
    st.sky = new THREE.HemisphereLight(0xffffff, dark ? 0x222222 : 0xbcbcbc, dark ? 0.75 : 1.65); st.skyFull = st.sky.intensity; shell.add(st.sky);
    /* a beam for whoever has the floor, and a red light for bad news */
    st.beam = new THREE.SpotLight(0xfff3e6, 0, 18, 0.3, 0.7); st.siren = new THREE.PointLight(HOT, 0, 22, 1.4); st.siren.position.set(0, 4.6, -3); shell.add(st.beam, st.beam.target, st.siren);
    const sun = new THREE.DirectionalLight(0xffffff, dark ? 1.5 : 2.1);
    sun.position.set(-5, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    st.sun = sun; st.sunFull = sun.intensity; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 26 }); shell.add(sun);
    if (dark) { const spot = new THREE.SpotLight(0xffffff, 95, 16, 0.75, 0.8); spot.position.set(0, 7.5, 0); shell.add(spot, spot.target); }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 64), mats.floor); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; shell.add(floor);
    const carpet = new THREE.Mesh(new THREE.CircleGeometry(tableId === "long" ? 1 : 2.1, 64), dark ? mats.deep : mats.trim); carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.01; carpet.receiveShadow = true; shell.add(carpet);
    box(26, 7.4, 0.3, mats.wall, 0, 3.7, Z, shell);
    WALLS[wall](shell); ROOFS[roof](shell);
    /* two of the page's white spheres */
    add(new THREE.SphereGeometry(1.25, 48, 32), mats.white, -7.6, 1.25, -4.6, shell); add(new THREE.SphereGeometry(0.62, 40, 28), mats.white, 7.7, 0.62, -3.2, shell); add(new THREE.SphereGeometry(0.2, 24, 16), mats.hot, -6.1, 0.2, -4.9, shell);
    /* the committee's own name, on the floor in front */
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ map: words(st.name || "", 1024, 256, 190, dark ? "#f4f4f4" : "#0b0b0b"), transparent: true, toneMapped: false }));
    sign.rotation.x = -Math.PI / 2; sign.position.set(0, 0.03, TABLES[tableId].closed ? 4.45 : 1.7); if (!TABLES[tableId].closed) sign.scale.setScalar(0.72); shell.add(sign);
    const table = TABLES[tableId], top = sweep(table, 0.95, 0.86, mats.table), foot = sweep(table, 0.7, 0.72, mats.under); top.position.y = 0; foot.position.y = 0; shell.add(top, foot);
    st.table = table;
    /* the table's lower part is dark, so the top seems to float */
    const pos = top.geometry.attributes.position; for (let i = 0; i < pos.count; i++) if (pos.getY(i) === 0) pos.setY(i, 0.74); top.geometry.computeVertexNormals();
    st.sig = "";
  }

  const bodyGeo = new THREE.LatheGeometry([[0, 0], [0.33, 0], [0.36, 0.16], [0.33, 0.44], [0.2, 0.62], [0.1, 0.68], [0, 0.69]].map((p) => new THREE.Vector2(p[0], p[1])), 28), headGeo = new THREE.SphereGeometry(0.2, 28, 20), chairGeo = new THREE.BoxGeometry(0.72, 0.95, 0.12);
  const armGeo = new THREE.CapsuleGeometry(0.065, 0.62, 4, 12); armGeo.translate(0, 0.36, 0);
  function person(x, z, look, mat, label, id) {
    const g = new THREE.Group(), away = new THREE.Vector2(x - look[0], z - look[1]).normalize();
    const px = x + away.x * 0.92, pz = z + away.y * 0.92;
    g.position.set(px, 0, pz); g.rotation.y = Math.atan2(-away.x, -away.y); g.userData.id = id;
    const bust = new THREE.Group(); bust.position.y = 0.56;
    const body = new THREE.Mesh(bodyGeo, mat), head = new THREE.Mesh(headGeo, mat); body.scale.z = 0.72; head.position.y = 0.88; bust.add(body, head);
    const arm = new THREE.Mesh(armGeo, mat); arm.position.set(-0.27, 0.42, 0.05); arm.rotation.z = 0.12; arm.scale.y = 0.001; bust.add(arm);
    const back = new THREE.Mesh(chairGeo, mats.chair); back.position.set(0, 0.86, -0.42);
    g.add(bust, back);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), mats.black), tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mats.black);
    stem.position.set(0.22, 1.02, 0.72); stem.rotation.x = -0.35; tip.position.set(0.22, 1.18, 0.66); g.add(stem, tip);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    people.add(g);
    /* The placard always leans toward the viewer, so every name can be read. */
    const card = new THREE.Group(), plate = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.4), new THREE.MeshBasicMaterial({ map: words(label.text, 354, 120, 74, label.fg, label.bg), toneMapped: false, depthTest: false, transparent: true }));
    plate.renderOrder = 5;
    plate.userData.id = id; card.add(plate); /* Delegates on the near side sit with their backs to us, so their name goes on the chair. */
    const near = away.y > 0.7, low = near ? 0.62 : 1.12;
    card.position.set(near ? px + away.x * 0.5 : x - away.x * 0.22, low, near ? pz + away.y * 0.5 : z - away.y * 0.22); people.add(card);
    return { g, bust, arm, sway: x * 3.7 + z * 1.9, card, low, tip, mat: [body, head, arm], base: mat };
  }
  function buildPeople() {
    drop(people); people = new THREE.Group(); scene.add(people); st.bodies = {};
    const T = st.table, n = st.seats.length, chairAt = T.at(T.closed ? 0 : 0.5), centre = [0, T.closed ? -0.1 : 0.4];
    st.bodies.chair = person(chairAt[0], chairAt[1], [chairAt[0], chairAt[1] + 1], mats.black, { text: "chair.", fg: "#0b0b0b", bg: "#ff512f" }, null);
    const left = Math.ceil(n / 2);
    st.seats.forEach((s, i) => {
      const t = T.closed ? (i + 1) / (n + 1) : i < left ? 0.5 * (i + 0.5) / (left + 0.35) : 0.5 + 0.5 * (i - left + 0.85) / (n - left + 0.35);
      const p = T.at(t);
      st.bodies[s.id] = person(p[0], p[1], centre, s.you ? mats.black : mats.white, { text: s.name, fg: s.you ? "#fff" : "#0b0b0b", bg: s.you ? "#0b0b0b" : "#ffffff" }, s.id);
    });
  }

  function frame(now) {
    raf = still ? 0 : requestAnimationFrame(frame);
    if (!canvas.isConnected || document.hidden || !width || canvas.offsetParent === null) return;
    if (!dirty && now - last < 30) return;
    const gap = now - last; last = now;
    const moving = st.active;
    view.x += (view.mx - view.x) * 0.06; view.y += (view.my - view.y) * 0.06;
    const drift = still ? 0 : Math.sin(now / 9000) * 0.55, wide = width / height, far = 12.9 * (wide > 1.5 ? 1 : Math.min(1.7, 1.5 / wide));
    const target = moving && st.bodies[moving] ? st.bodies[moving].g.position : null;
    const lx = target ? target.x * 0.24 : 0, lz = target ? target.z * 0.18 - 0.9 : -1;
    view.look.x += (lx - view.look.x) * (still ? 1 : 0.05); view.look.z += (lz - view.look.z) * (still ? 1 : 0.05); view.look.y = 1.25;
    st.dim += ((target ? 1 : 0) - st.dim) * (still ? 1 : 0.06);
    st.sky.intensity = st.skyFull * (1 - 0.5 * st.dim); st.sun.intensity = st.sunFull * (1 - 0.6 * st.dim); st.beam.intensity = 190 * st.dim;
    if (target) { st.beam.position.set(target.x * 0.5, 7.2, target.z * 0.5 + 2.2); st.beam.target.position.set(target.x, 0.9, target.z); }
    st.siren.intensity = now < st.alertUntil ? 70 * (0.5 + 0.5 * Math.sin(now / 150)) : 0;
    const a = drift * 0.35 + view.x * 0.3 + (target ? target.x * 0.02 : 0);
    camera.position.set(Math.sin(a) * far * (1 - 0.14 * st.dim), 5.9 - 0.7 * st.dim + view.y * -0.8 + (wide < 1.1 ? 2 : 0), Math.cos(a) * far * (1 - 0.14 * st.dim) - 0.3); camera.lookAt(view.look);
    for (const id in st.bodies) {
      const b = st.bodies[id], on = id === moving || (id === "chair" && st.busy), up = st.raised.has(id) ? 0.22 : on ? 0.16 : 0;
      b.bust.position.y += (0.56 + up + (on && !still ? Math.sin(now / 160) * 0.012 : 0) - b.bust.position.y) * (still ? 1 : 0.12);
      b.bust.rotation.x = on && !still ? Math.sin(now / 420) * 0.05 : 0;
      const raised = st.raised.has(id); b.arm.scale.y += ((raised ? 1 : 0.001) - b.arm.scale.y) * (still ? 1 : 0.16); b.arm.visible = b.arm.scale.y > 0.02;
      /* everyone breathes, and turns to whoever is speaking */
      let face = 0; if (target && id !== moving) { const q = b.g.position; face = Math.atan2(target.x - q.x, target.z - q.z) - b.g.rotation.y; face = Math.max(-0.95, Math.min(0.95, Math.atan2(Math.sin(face), Math.cos(face)))); }
      b.bust.rotation.y += (face - b.bust.rotation.y) * (still ? 1 : 0.07); b.bust.rotation.z = still ? 0 : Math.sin(now / 1500 + b.sway) * 0.02;
      for (const m of b.mat) m.material = on ? mats.lit : b.base;
      b.tip.material = on ? mats.lit : mats.black;
      b.card.quaternion.copy(camera.quaternion); b.card.position.y += (b.low + (st.raised.has(id) ? 0.35 : 0) - b.card.position.y) * (still ? 1 : 0.12);
      b.card.scale.setScalar(on ? 1.22 : 1);
    }
    gl.render(scene, camera); dirty = false;
    /* A slow phone gets a lighter picture instead of a stuttering one. */
    if (gap < 400) { slow = slow * 0.92 + gap * 0.08; if (slow > 75 && quality > 0.8) { quality = quality > 1 ? 1 : 0.75; gl.shadowMap.enabled = quality >= 1; gl.setPixelRatio(quality); gl.setSize(width, height, false); slow = 40; } }
  }
  const wake = () => { dirty = true; if (still) requestAnimationFrame(frame); };
  function size() {
    const box = canvas.parentElement; if (!box) return;
    const w = Math.round(box.clientWidth), h = Math.round(box.clientHeight);
    if (!w || !h || (w === width && h === height)) return;
    width = w; height = h; gl.setPixelRatio(quality); gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); wake();
  }
  new ResizeObserver(size).observe(canvas);
  canvas.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; const b = canvas.getBoundingClientRect(); view.mx = (e.clientX - b.left) / b.width * 2 - 1; view.my = (e.clientY - b.top) / b.height * 2 - 1; });
  canvas.addEventListener("pointerleave", () => { view.mx = view.my = 0; });
  canvas.addEventListener("click", (e) => {
    const b = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), camera);
    for (const hit of people ? ray.intersectObject(people, true) : []) { let o = hit.object; while (o && !o.userData.id) o = o.parent; if (o && options.onSeat) { options.onSeat(o.userData.id); return; } }
  });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (options.onLost) options.onLost(); });
  st.raised = new Set(); st.bodies = {}; st.dim = 0; st.alertUntil = 0;
  raf = requestAnimationFrame(frame);

  return {
    canvas, size,
    /* state: { room, name, seats: [{ id, name, you }], active, raised: [ids], busy } */
    set(state) {
      if (state.room !== st.room || state.name !== st.name) { st.room = state.room; st.name = state.name; buildShell(); }
      const sig = JSON.stringify(state.seats);
      if (sig !== st.sig) { st.sig = sig; st.seats = state.seats; buildPeople(); }
      st.active = state.active; st.busy = !!state.busy; st.raised = new Set(state.raised || []);
      wake();
    },
    alert() { st.alertUntil = performance.now() + 3800; if (still) st.alertUntil = 0; },
    redraw() { st.room = ""; },
    stop() { cancelAnimationFrame(raf); drop(shell); drop(people); gl.dispose(); canvas.remove(); }
  };
}
