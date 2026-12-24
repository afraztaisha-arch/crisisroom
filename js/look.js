/* What the room looks and sounds like: helpers, sounds, the 3D room, the world map, the graph and the scorecard. */
"use strict";

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const load = (key, other) => { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? other : v; } catch (e) { return other; } };
const keep = (key, value) => { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } };

/* Redraws only when the words change, and keeps the keyboard and open panels where they were. */
function setHTML(el, html) {
  if (el._html === html) return;
  const active = el.contains(document.activeElement) ? document.activeElement.getAttribute("data-k") : null, open = {};
  el.querySelectorAll("details[data-d]").forEach((d) => { open[d.dataset.d] = d.open; });
  el._html = html; el.innerHTML = html;
  el.querySelectorAll("details[data-d]").forEach((d) => { if (d.dataset.d in open) d.open = open[d.dataset.d]; });
  if (active) { const again = el.querySelector('[data-k="' + CSS.escape(active) + '"]'); if (again) again.focus({ preventScroll: true }); }
}
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
let toastTimer = 0;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000); }

/* ---- sounds, made here rather than loaded ---- */
let audio = null;
let soundOn = load("cr-sound", true);
function wakeAudio() { if (audio) { if (audio.state === "suspended") audio.resume().catch(() => {}); return; } const A = window.AudioContext || window.webkitAudioContext; if (A) try { audio = new A(); } catch (e) { audio = null; } }
function tone(freq, to, at, len, type, vol) {
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.02);
}
const knock = (at) => { tone(210, 92, at, 0.16, "sine", 0.6); tone(620, 300, at, 0.05, "triangle", 0.3); };
const SOUNDS = { gavel: () => knock(0), vote: () => { knock(0); knock(0.32); }, end: () => { knock(0); knock(0.32); knock(0.72); }, news: () => { tone(740, 735, 0, 0.14, "triangle", 0.2); tone(988, 980, 0.17, 0.3, "triangle", 0.2); }, tick: () => tone(1250, 1200, 0, 0.035, "square", 0.04) };
function play(name) { if (soundOn && audio && audio.state === "running" && !document.hidden) try { SOUNDS[name](); } catch (e) { /* sound is optional */ } }

/* ---- the 3D room, one for the whole page, moved to where it is needed ---- */
const stage3d = { room: null, loading: false, failed: false };
async function loadRoom() {
  if (stage3d.loading || stage3d.room || stage3d.failed) return;
  stage3d.loading = true;
  try {
    const m = await import(new URL("js/room3d.js?v=3", document.baseURI).href);
    stage3d.room = m.createRoom({ onSeat: () => {}, onLost: () => { stage3d.failed = true; stage3d.room.stop(); stage3d.room = null; document.querySelectorAll(".is3d").forEach((e) => { e.classList.remove("is3d"); e._html = null; }); schedule(); } });
  } catch (e) { stage3d.failed = true; console.warn("The room is drawn flat:", e && e.message); }
  stage3d.loading = false; schedule();
}
const flatRoom = (state) => '<ul class="flat"><li class="chairplate">chair.</li>' + state.seats.map((s) => '<li class="' + (s.id === state.active ? "on" : s.you ? "you" : "") + (state.raised.includes(s.id) ? " raised" : "") + '">' + esc(s.name) + (state.raised.includes(s.id) ? "<small>hand up</small>" : "") + "</li>").join("") + "</ul>";
/* state: { room, name, seats: [{id,name,you}], active, raised: [ids] } */
function showRoom(el, state) {
  if (!stage3d.room) { if (!stage3d.failed) loadRoom(); setHTML(el, flatRoom(state)); return; }
  const c = stage3d.room.canvas;
  if (c.parentElement !== el) { const old = c.parentElement; el.innerHTML = ""; el._html = null; el.classList.add("is3d"); el.appendChild(c); if (old) { old.classList.remove("is3d"); old._html = null; } }
  stage3d.room.size(); stage3d.room.set(state);
}

/* ---- the world map ---- */
const map = { loading: false, key: "" };
const NAMES = { "united states": "united states of america", usa: "united states of america", us: "united states of america", uk: "united kingdom", "great britain": "united kingdom", "people's republic of china": "china", "russian federation": "russia", "türkiye": "turkey", turkiye: "turkey", "republic of korea": "south korea", korea: "south korea", uae: "united arab emirates", "state of palestine": "palestine", "ivory coast": "côte d'ivoire", burma: "myanmar", "czech republic": "czechia" };
const landName = (c) => { const k = String(c || "").toLowerCase().replace(/^the /, "").trim(); return NAMES[k] || k; };
function placeMark(state, x, y, r) {
  if (state === "critical") return '<path d="M' + x + " " + (y - r * 1.25) + "L" + (x + r * 1.2) + " " + (y + r * 0.85) + "H" + (x - r * 1.2) + 'Z" fill="var(--hot)" stroke="#0b0b0b" stroke-width="1.5"/>';
  if (state === "tense") return '<path d="M' + x + " " + (y - r * 1.2) + "L" + (x + r * 1.2) + " " + y + "L" + x + " " + (y + r * 1.2) + "L" + (x - r * 1.2) + " " + y + 'Z" fill="#0b0b0b" stroke="#fff" stroke-width="1.5"/>';
  return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff" stroke="#0b0b0b" stroke-width="2"/>';
}
function renderMap(el, places, countries, mine) {
  const W = Math.round(el.clientWidth), H = Math.round(clamp(W * 0.62, 260, 500));
  if (!W) return;
  if (!window.WORLD && !map.loading) { map.loading = true; const s = document.createElement("script"); s.src = "js/world.js"; s.onload = () => schedule(); s.onerror = () => { window.WORLD = []; schedule(); }; document.head.appendChild(s); }
  const lons = places.map((p) => p.lon), lats = places.map((p) => p.lat), mid = (Math.max(...lats) + Math.min(...lats)) / 2, squeeze = Math.max(0.35, Math.cos(mid * Math.PI / 180));
  const w = Math.max((Math.max(...lons) - Math.min(...lons)) * squeeze * 1.55, 26), h = Math.max((Math.max(...lats) - Math.min(...lats)) * 1.75, 16);
  const k = Math.max(Math.min(W / w, H / h), W / (360 * squeeze)), tx = W / 2 - (Math.max(...lons) + Math.min(...lons)) / 2 * squeeze * k, ty = H / 2 + mid * k;
  const seated = new Set(countries.map(landName)), own = landName(mine);
  const base = [W, H, !!window.WORLD, [...seated].join(), own, lons.join(), lats.join()].join("|");
  if (map.key !== base || !el.firstElementChild) {
    map.key = base; el._html = null;
    let out = '<svg viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Map of the crisis"><rect width="' + W + '" height="' + H + '" fill="#0b0b0b"/>';
    if (window.WORLD) out += '<g transform="matrix(' + (squeeze * k / 20).toFixed(5) + " 0 0 " + (k / 20).toFixed(5) + " " + tx.toFixed(2) + " " + ty.toFixed(2) + ')">' + window.WORLD.map((c) => { const n = c[0].toLowerCase(); return '<path class="' + (n === own ? "mine" : seated.has(n) ? "seated" : "land") + '" d="' + c[1] + '"/>'; }).join("") + "</g>";
    el.innerHTML = out + '<g class="marks"></g></svg>';
  }
  const pts = places.map((p) => ({ p, x: p.lon * squeeze * k + tx, y: -p.lat * k + ty }));
  for (const n of pts) { n.x = clamp(n.x, 20, W - 20); n.y = clamp(n.y, 20, H - 20); }
  const taken = pts.map((n) => [n.x - 12, n.y - 12, n.x + 12, n.y + 12]);
  let out = "";
  for (const n of pts) {
    const tw = n.p.name.length * 7.8 + 6, th = 16;
    const tries = [[n.x + 15, n.y - 8, "start"], [n.x - 15 - tw, n.y - 8, "end"], [n.x - tw / 2, n.y + 15, "middle"], [n.x - tw / 2, n.y - 31, "middle"]];
    const clash = (b) => taken.filter((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]).length + (b[0] < 4 || b[2] > W - 4 || b[1] < 4 || b[3] > H - 4 ? 5 : 0);
    let best = null;
    for (const t of tries) { const b = [t[0], t[1], t[0] + tw, t[1] + th], c = clash(b); if (!best || c < best.c) best = { c, b, a: t[2] }; }
    taken.push(best.b);
    const x = best.a === "start" ? best.b[0] : best.a === "end" ? best.b[2] : (best.b[0] + best.b[2]) / 2;
    out += '<g class="spot ' + n.p.state + '"><title>' + esc(n.p.name + ": " + n.p.state) + "</title>" + (n.p.state === "critical" ? '<circle class="pulse" cx="' + n.x.toFixed(1) + '" cy="' + n.y.toFixed(1) + '" r="13"/>' : "") + placeMark(n.p.state, Number(n.x.toFixed(1)), Number(n.y.toFixed(1)), 9) + '<text x="' + x.toFixed(1) + '" y="' + (best.b[1] + 13).toFixed(1) + '" text-anchor="' + best.a + '">' + esc(n.p.name) + "</text></g>";
  }
  setHTML(el.querySelector(".marks"), out);
}

/* ---- your own progress ---- */
function graphHTML(history) {
  const rows = history.filter((h) => h.total != null).sort((a, b) => a.at - b.at).slice(-12);
  if (!rows.length) return "";
  const W = 560, H = 230, x = (i) => (rows.length === 1 ? W / 2 : 44 + (W - 74) * i / (rows.length - 1)), y = (v) => 196 - v * 1.7;
  let out = '<svg class="graph" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Your totals: ' + rows.map((r) => Number(r.total)).join(", ") + '">';
  for (const v of [0, 50, 100]) out += '<path d="M34 ' + y(v) + "H" + (W - 10) + '" stroke="var(--line)"/><text x="26" y="' + (y(v) + 5) + '" text-anchor="end" font-size="14" fill="var(--muted)">' + v + "</text>";
  if (rows.length > 1) out += '<path d="' + rows.map((r, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(Number(r.total)).toFixed(1)).join("") + '" fill="none" stroke="var(--ink)" stroke-width="3"/>';
  rows.forEach((r, i) => { const end = i === rows.length - 1; out += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(Number(r.total)).toFixed(1) + '" r="' + (end ? 9 : 5) + '" fill="' + (end ? "var(--hot)" : "var(--ink)") + '"/><text x="' + x(i).toFixed(1) + '" y="' + (y(Number(r.total)) - 14).toFixed(1) + '" text-anchor="middle" font-size="' + (end ? 22 : 14) + '" font-weight="700">' + Number(r.total) + "</text>"; });
  return out + "</svg>";
}

/* ---- the scorecard: one picture to keep or share ---- */
async function scorecard(d) {
  const W = 1600, H = 1130, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  if (document.fonts) await Promise.all(['700 40px "Exo 2"', "600 24px Archivo", "400 24px Archivo"].map((f) => document.fonts.load(f).catch(() => {})));
  const text = (t, px, py, size, font, fill, align, max) => { x.fillStyle = fill || "#0b0b0b"; x.textAlign = align || "left"; let z = size; do { x.font = font === "d" ? "700 " + z + 'px "Exo 2","Trebuchet MS",sans-serif' : (font || 400) + " " + z + "px Archivo,Arial,sans-serif"; z -= 2; } while (max && x.measureText(t).width > max && z > 16); x.fillText(t, px, py); };
  x.fillStyle = "#f0f0f0"; x.fillRect(0, 0, W, H);
  x.fillStyle = "#ff512f"; x.fillRect(0, 380, W, 330);
  text("crisisroom.", 80, 120, 62, "d"); text("Delegate scorecard", 82, 162, 26, 600, "#5a5a5a");
  text(d.name, 76, 330, 128, "d", "#0b0b0b", "left", 1440);
  const big = String(d.total == null ? "-" : d.total);
  text(big, 76, 652, 300, "d"); x.font = '700 300px "Exo 2","Trebuchet MS",sans-serif'; const wide = x.measureText(big).width;
  text("out of 100", 92 + wide, 648, 34, 600);
  const rx = 800, rw = 720;
  text(d.country + ", " + d.committee, rx, 452, 38, 600, "#0b0b0b", "left", rw);
  text(d.title, rx, 520, 52, "d", "#0b0b0b", "left", rw);
  text(d.level + " level, " + d.rounds + " rounds", rx, 572, 28, 400, "#0b0b0b", "left", rw);
  if (d.award) { x.fillStyle = "#0b0b0b"; x.fillRect(rx, 604, rw, 74); text(d.award, rx + 26, 654, 38, "d", "#fff"); }
  RUBRIC.forEach((r, i) => { const col = i < 4 ? 0 : 1, px = 80 + col * 740, py = 772 + (i - col * 4) * 54, n = d.marks[r.id]; text(r.name, px, py, 26, 600); x.fillStyle = "#d3d3d3"; x.fillRect(px + 350, py - 14, 240, 9); x.fillStyle = n != null && n < 3 ? "#ff512f" : "#0b0b0b"; x.fillRect(px + 350, py - 14, n ? n * 48 : 0, 9); text(n == null ? "-" : n + "/5", px + 660, py, 26, 600, "#0b0b0b", "right"); });
  x.fillStyle = "#0b0b0b"; x.fillRect(0, 1000, W, 130);
  FOUNDERS.forEach((f, i) => { text(f[1], 80 + i * 460, 1062, 32, "d", "#fff"); text(f[0] + ", CrisisRoom", 80 + i * 460, 1096, 22, 400, "#c9c9c9"); });
  text(new Date(d.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), 1520, 1078, 24, 600, "#fff", "right");
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/png"));
}

/* ---- the red band on the opening screen lines up with the picture behind it ---- */
function alignArt() {
  const art = $("art"), band = $("band");
  if (!art || !art.offsetParent) return;
  const a = art.getBoundingClientRect(), b = band.getBoundingClientRect(), img = band.firstElementChild;
  img.style.width = a.width + "px"; img.style.height = a.height + "px"; img.style.left = a.left - b.left + "px"; img.style.top = a.top - b.top + "px";
}
