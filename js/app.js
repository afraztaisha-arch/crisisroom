/* CrisisRoom, public edition. A person chairs. The chair's browser holds the session and sends each
   delegate only what that delegate may see, straight from browser to browser. Nothing goes to a server of ours. */
"use strict";

const MAX_ONLINE = 6, MAX_SCREEN = 12, PREFIX = "crisisroom-v1-", PHOTO_MAX = 180000;
const AWARDS = ["Best Delegate", "High Commendation", "Verbal Mention"];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const newCode = () => { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; const r = crypto.getRandomValues(new Uint8Array(6)); return Array.from(r, (n) => a[n % a.length]).join(""); };
const str = (v, max) => String(v == null ? "" : v).slice(0, max).trim();

let role = null;          /* "chair" or "delegate" */
let G = null;             /* the whole session, chair only */
let V = null;             /* what the chair sends a delegate */
const ui = { tab: "room", side: "floor", step: 1, mark: 0, adjust: false, meters: null, view: "room", pick: {}, zoom: {}, mode: "short", linkText: "", linkOk: false };
const S = () => (role === "chair" ? G : V);

/* ============ drawing is batched ============ */
let waiting = false;
function schedule() { if (waiting) return; waiting = true; requestAnimationFrame(() => { waiting = false; render(); }); }

/* ============ 1. The connection ============ */
let peer = null, hostConn = null, retryTimer = 0, joinInfo = null, heard = 0;
const conns = new Map();   /* connection -> { seat, seen } */
const peerOptions = () => window.CR_PEER || undefined;

function hangUp() {
  clearTimeout(retryTimer); hostConn = null; conns.clear();
  if (peer) { const p = peer; peer = null; try { p.destroy(); } catch (e) { /* already gone */ } }
}
function link(text, ok) { ui.linkText = text; ui.linkOk = !!ok; schedule(); }

function openRoom() {
  hangUp();
  if (!window.Peer) { link("Online rooms could not start in this browser. Use one screen instead."); return; }
  link("Opening the room\u2026");
  const me = (peer = new Peer(PREFIX + G.code, peerOptions()));
  me.on("open", () => link("Room is open", true));
  me.on("connection", (c) => {
    conns.set(c, { seat: null, seen: Date.now(), count: 0, since: Date.now() });
    c.on("data", (m) => fromDelegate(c, m));
    c.on("close", () => dropConn(c));
    c.on("error", () => dropConn(c));
  });
  me.on("disconnected", () => { if (peer === me) { link("Reconnecting\u2026"); setTimeout(() => { if (peer === me && !me.destroyed) me.reconnect(); }, 2000); } });
  me.on("error", (e) => {
    if (peer !== me) return;
    if (e.type === "unavailable-id") { link("Waiting for the old room to close\u2026"); retryTimer = setTimeout(openRoom, 4000); }
    else if (["network", "server-error", "socket-error", "socket-closed"].includes(e.type)) { link("No connection to the room service. Trying again\u2026"); retryTimer = setTimeout(openRoom, 5000); }
  });
}
function dropConn(c) {
  const info = conns.get(c); conns.delete(c);
  if (info && info.seat && G && ![...conns.values()].some((x) => x.seat === info.seat)) { const s = seatById(info.seat); if (s) { s.online = false; changed(); } }
}

function joinRoom(info) {
  role = "delegate"; joinInfo = info; V = null; tabKeep(info); dial(); schedule();
}
function dial() {
  hangUp();
  if (!window.Peer) { link("Online rooms need a newer browser, such as Chrome."); return; }
  link("Looking for the room\u2026");
  const me = (peer = new Peer(peerOptions()));
  const again = (why) => { if (peer !== me) return; link(why); clearTimeout(retryTimer); retryTimer = setTimeout(dial, 4000); };
  me.on("open", () => {
    const c = (hostConn = me.connect(PREFIX + joinInfo.code, { reliable: true }));
    const slow = setTimeout(() => again("Could not get through. Keep the chair\u2019s page open, or try another Wi-Fi."), 15000);
    c.on("open", () => { clearTimeout(slow); link("Connected", true); heard = Date.now(); c.send({ t: "hello", token: joinInfo.token, name: joinInfo.name, country: joinInfo.country }); });
    c.on("data", (m) => fromChair(m));
    c.on("close", () => { clearTimeout(slow); again("Lost the chair. Trying again\u2026"); });
  });
  me.on("error", (e) => again(e.type === "peer-unavailable" ? "No open room has that code. Check it, and keep the chair\u2019s page open." : "No connection. Trying again\u2026"));
}
const tabKeep = (v) => { try { if (v) sessionStorage.setItem("cr-join", JSON.stringify(v)); else sessionStorage.removeItem("cr-join"); } catch (e) { /* private browsing */ } };
const sendChair = (m) => { if (hostConn && hostConn.open) { hostConn.send(m); return true; } toast("Not connected to the chair yet."); return false; };

const NUMERIC = new Set(["total", "round", "rounds", "left", "debateLeft", "yes", "no", "abstain", "count", "by", "at", "secs", "lat", "lon"]);
function tidy(v, key, parent) {
  if (Array.isArray(v)) return v.map((x) => tidy(x, key, "list"));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x, k, parent === "list" ? "" : key)]));
  if (v == null || typeof v === "boolean") return v;
  if (NUMERIC.has(key) || parent === "gauges" || parent === "marks") return Number(v) || 0;
  if (key === "id" || key === "seat" || key === "me") return String(v).replace(/[^\w-]/g, "");
  return String(v);
}
function fromChair(m) {
  if (!m || typeof m !== "object") return;
  heard = Date.now();
  if (m.t === "no") { const why = str(m.why, 200); leave(true); toast(why); return; }
  if (m.t === "moved") { leave(true); toast("Your seat was opened in another window."); return; }
  if (m.t === "nofloor") { const box = $("f-speech"), text = str(m.text, 2000); if (!box.value.includes(text)) box.value = text + (box.value ? "\n" + box.value : ""); toast("That speech was not delivered. Raise your hand and wait for the chair to give you the floor."); return; }
  if (m.t === "closed") { leave(true); toast("The chair ended the session."); return; }
  if (m.t === "view" && m.v) {
    const old = V; V = tidy(m.v, "", "");
    if (V.speaking) V.speaking.endsAt = Date.now() + V.speaking.left;
    V.debateEnds = V.debateLeft ? Date.now() + V.debateLeft : 0;
    cues(old, V); remember(V); schedule();
  }
}

/* ============ 2. The chair's rules ============ */
const seatById = (id) => (S() ? S().seats.find((s) => s.id === id) : null);
const nameOf = (id) => { const s = seatById(id); return s ? s.country || s.name : "Chair"; };
const onlineCount = () => G.seats.filter((s) => s.token).length;
function addSeat(name, country, token) {
  const s = { id: uid(), token: token || null, name: str(name, 30) || "Delegate", country: str(country, 40) || "Delegate " + (G.seats.length + 1), online: !!token, hand: false, marks: {}, comment: "", jot: "" };
  G.seats.push(s); return s;
}
function fromDelegate(c, m) {
  const info = conns.get(c);
  if (!info || !G || !m || typeof m !== "object") return;
  const now = Date.now();
  if (now - info.since > 10000) { info.since = now; info.count = 0; }
  if (++info.count > 60) return;
  info.seen = now;
  if (m.t === "hello") {
    const token = str(m.token, 40);
    if (!token) return;
    let s = G.seats.find((x) => x.token === token);
    if (!s) {
      if (onlineCount() >= MAX_ONLINE) { c.send({ t: "no", why: "That room is full. It holds " + MAX_ONLINE + " delegates." }); return; }
      if (G.status === "done") { c.send({ t: "no", why: "That session has finished." }); return; }
      s = addSeat(m.name, m.country, token);
    }
    for (const [other, o] of conns) if (other !== c && o.seat === s.id) { o.seat = null; try { other.send({ t: "moved" }); } catch (e) { /* already gone */ } setTimeout(() => other.close(), 500); }
    info.seat = s.id; s.online = true; changed(); return;
  }
  const s = info.seat && seatById(info.seat);
  if (!s) return;
  if (m.t === "ping") { if (c.open) c.send({ t: "pong" }); if (!s.online) { s.online = true; changed(); } return; }
  if (m.t === "act" && m.a === "speech" && G.status !== "live") { if (c.open) c.send({ t: "nofloor", text: str(m.text, 2000) }); return; }
  if (m.t !== "act" || G.status !== "live") return;
  const debate = G.phase === "debate";
  if (m.a === "hand") { s.hand = !!m.up && debate; s.handAt = now; changed(); }
  else if (m.a === "speech") {
    const text = str(m.text, 2000);
    if (!text) return;
    if (!debate || !hasFloor(s.id)) { if (c.open) c.send({ t: "nofloor", text }); return; }
    log("speech", s.id, text); s.hand = false; changed();
  }
  else if (m.a === "paper" && debate) { if (G.directives.filter((d) => d.seat === s.id && d.round === G.round).length < 4) addPaper(s.id, m.title, m.text, m.photo); }
  else if (m.a === "note" && debate) { const text = str(m.text, 1200); if (text && G.notes.filter((n) => n.seat === s.id && n.round === G.round).length < 6) { G.notes.push({ id: uid(), seat: s.id, round: G.round, text, reply: "" }); play("tick"); changed(); } }
  else if (m.a === "vote") { const d = G.directives.find((x) => x.id === m.dir); if (d && d.status === "voting" && ["yes", "no", "abstain"].includes(m.v)) { d.votes[s.id] = m.v; changed(); } }
}

const goodPhoto = (p) => (typeof p === "string" && p.length <= PHOTO_MAX * 1.4 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p) ? p : "");
function log(kind, seat, text, extra) { G.log.push(Object.assign({ id: uid(), round: G.round, kind, seat: seat || "", text }, extra)); if (G.log.length > 400) G.log.shift(); }
function addPaper(seat, title, text, photo) {
  const pic = goodPhoto(photo), body = str(text, 3000), head = str(title, 80) || "Directive " + (G.directives.length + 1);
  if (!body && !pic) return false;
  G.directives.push({ id: uid(), seat, round: G.round, title: head, text: body, photo: pic, status: "tabled", votes: {}, outcome: "" });
  log("system", seat, "Tabled \u201c" + head + "\u201d");
  changed(); return true;
}
function tally(d) {
  const votes = Object.entries(d.votes), yes = votes.filter((v) => v[1] === "yes").length, no = votes.filter((v) => v[1] === "no").length;
  const veto = G.committee.rule === "veto" && votes.some(([id, v]) => v === "no" && PERMANENT.test((seatById(id) || {}).country || ""));
  const passed = G.committee.rule === "consensus" ? no === 0 && yes > 0 : yes > no && !veto;
  return { yes, no, abstain: votes.length - yes - no, veto, passed };
}
function setGauge(id, by) { G.gauges[id] = clamp(G.gauges[id] + by, 0, 100); }

function newSession(cfg) {
  const c = cfg.crisis, rounds = Math.min(cfg.rounds, c.rounds.length + 1);
  ui.step = 1;
  G = {
    v: 1, code: newCode(), mode: cfg.mode, status: "lobby", committee: cfg.committee, level: cfg.level, rounds, agenda: cfg.agenda,
    crisis: c, round: 0, phase: "brief", gauges: Object.fromEntries(c.gauges.map((g) => [g.id, 55])), start: {}, places: c.places.map((p) => Object.assign({}, p)),
    bulletins: [], tone: "", twists: [], seats: [], queue: [], speaking: null, debateEnds: 0, log: [], directives: [], notes: [], results: null
  };
  role = "chair"; tabKeep(null);
  G.ai = cfg.ai || null; G.busy = ""; G.wanted = cfg.rounds; pilot.publishAt = 0; pilot.key = "";
  if (cfg.mode === "online") openRoom(); else hangUp();
  changed();
}
const average = (o) => { const v = Object.values(o); return v.reduce((a, b) => a + b, 0) / (v.length || 1); };
const naturalTone = () => (average(G.gauges) > average(G.start) ? "better" : "worse");
function release() {
  const n = G.round + 1, c = G.crisis;
  let text;
  if (n === 1) text = c.open;
  else {
    const tone = G.tone || naturalTone();
    text = c.rounds[n - 2][tone];
    for (const g of c.gauges) setGauge(g.id, -LEVELS[G.level].drift);
    for (const p of G.places) if (tone === "worse" && p.state === "tense") p.state = "critical"; else if (tone === "better" && p.state === "critical") p.state = "tense";
  }
  const rumour = n === 1 && c.rumour && G.level !== "beginner" ? c.rumour[G.level] : "";
  G.status = "live"; G.round = n; G.phase = "brief"; G.tone = ""; G.speaking = null; lastFloor = null; G.queue = []; G.debateEnds = 0;
  G.start = Object.assign({}, G.gauges);
  G.bulletins.push({ round: n, text, rumour });
  for (const s of G.seats) s.hand = false;
  log("chair", "", text); play("news"); ui.tab = "room"; changed();
}
function openDebate() { ui.tab = ui.side = "floor"; G.phase = "debate"; G.debateEnds = Date.now() + LEVELS[G.level].minutes * 60000; log("chair", "", "Debate is open."); play("gavel"); changed(); }
/* Only the delegate the chair called on may speak. Five extra seconds let a speech sent on the bell arrive. */
const GRACE = 5000;
let lastFloor = null;   /* { seat, until } */
const hasFloor = (id) => !!(G.speaking && G.speaking.seat === id) || !!(lastFloor && lastFloor.seat === id && Date.now() < lastFloor.until);
function endFloor() { if (G.speaking) lastFloor = { seat: G.speaking.seat, until: Date.now() + GRACE }; G.speaking = null; }
function giveFloor(s) { endFloor(); const secs = LEVELS[G.level].speech; G.speaking = { seat: s.id, secs, endsAt: Date.now() + secs * 1000 }; s.hand = false; if (G.mode === "screen") $("speech-seat").value = s.id; play("gavel"); changed(); }
function voteOpen(d) { d.status = "voting"; d.votes = {}; d.votingAt = Date.now(); play("vote"); changed(); }
function voteClose(d) { d.status = tally(d).passed ? "passed" : "failed"; log("system", d.seat, "\u201c" + d.title + "\u201d " + d.status); play("gavel"); changed(); }
function applyOutcome(d, gauge, by, consequence) {
  const word = by > 8 ? "It worked." : by > 0 ? "It partly worked." : "It backfired.";
  d.outcome = word + (consequence ? " " + consequence : ""); setGauge(gauge, by); log("effect", d.seat, "\u201c" + d.title + "\u201d: " + word.toLowerCase() + (consequence ? " " + consequence : ""), { gauge, by }); changed();
}
function finishDebate() { G.status = "marking"; ui.mark = 0; G.speaking = null; G.debateEnds = 0; G.queue = []; for (const s of G.seats) s.hand = false; for (const d of G.directives) if (d.status === "voting") d.status = tally(d).passed ? "passed" : "failed"; play("end"); changed(); window.scrollTo(0, 0); }

/* A blank line counts as 1, "not shown". On one screen nobody can send private notes, so a blank there is left out. */
const total = (marks, mode) => {
  if (!RUBRIC.some((c) => marks[c.id])) return null;
  let w = 0, sum = 0;
  for (const c of RUBRIC) { if (!marks[c.id] && c.id === "notes" && mode === "screen") continue; w += c.weight; sum += c.weight * (marks[c.id] || 1); }
  return Math.round(sum / w * 20);
};
function publish() {
  const at = Date.now(), cards = {};
  for (const s of G.seats) cards[s.id] = { at, name: s.name, country: s.country, marks: Object.assign({}, s.marks), total: total(s.marks, G.mode), comment: s.comment, committee: G.committee.name, title: G.crisis.title, level: LEVELS[G.level].label, rounds: G.round, award: "" };
  Object.values(cards).filter((c) => c.total != null).sort((a, b) => b.total - a.total).slice(0, AWARDS.length).forEach((c, i) => { c.award = AWARDS[i]; });
  G.results = { at, cards }; G.status = "done";
  const board = load("cr-board", []);
  for (const c of Object.values(cards)) if (c.total != null) board.push({ at, name: c.name, total: c.total, committee: G.committee.short.replace(/\.$/, ""), level: G.level });
  keep("cr-board", board.slice(-300));
  keep("cr-played", [...new Set(load("cr-played", []).concat(G.crisis.id))]);
  changed(); window.scrollTo(0, 0);
}
function closeFile() { ui.step = 1;
  for (const c of conns.keys()) try { c.send({ t: "closed" }); } catch (e) { /* gone already */ }
  keep("cr-game", null); G = null; role = null;
  setTimeout(hangUp, 400); schedule(); window.scrollTo(0, 0);
}
function leave(silent) {
  if (role === "chair") return closeFile();
  role = null; V = null; joinInfo = null; tabKeep(null); hangUp(); ui.linkText = ""; schedule(); if (!silent) window.scrollTo(0, 0);
}

/* What one delegate is allowed to see. */
function viewFor(seat) {
  const c = G.crisis, done = G.status === "done";
  return {
    code: G.code, busy: G.busy || "", mode: G.mode, status: G.status, committee: G.committee, level: G.level, rounds: G.rounds, agenda: G.agenda,
    crisis: { title: c.title, place: c.place, gauges: c.gauges }, round: G.round, phase: G.phase, gauges: G.gauges, places: G.places,
    bulletins: G.bulletins, me: seat.id,
    seats: G.seats.map((s) => ({ id: s.id, name: s.name, country: s.country, online: s.online, hand: s.hand })),
    speaking: G.speaking ? { seat: G.speaking.seat, left: G.speaking.endsAt - Date.now(), secs: G.speaking.secs } : null,
    debateLeft: G.debateEnds ? Math.max(0, G.debateEnds - Date.now()) : 0,
    log: G.log.slice(-80),
    directives: G.directives.map((d) => ({ id: d.id, seat: d.seat, round: d.round, title: d.title, text: d.text, photo: d.photo, status: d.status, outcome: d.outcome, mine: d.votes[seat.id] || "", count: d.status === "voting" ? Object.keys(d.votes).length : 0, result: d.status === "passed" || d.status === "failed" ? tally(d) : null })),
    notes: G.notes.filter((n) => n.seat === seat.id),
    results: done ? { card: G.results.cards[seat.id] || null, table: Object.values(G.results.cards).filter((x) => x.total != null).map((x) => ({ name: x.name, country: x.country, total: x.total, award: x.award })).sort((a, b) => b.total - a.total) } : null
  };
}
let sendTimer = 0;
function broadcast() {
  clearTimeout(sendTimer);
  sendTimer = setTimeout(() => {
    if (!G) return;
    for (const [c, info] of conns) { const s = info.seat && seatById(info.seat); if (s && c.open) try { c.send({ t: "view", v: viewFor(s) }); } catch (e) { console.warn("Could not send to a delegate", e); } }
  }, 60);
}
function save() {
  if (!G) return;
  if (!keep("cr-game", G)) keep("cr-game", Object.assign({}, G, { directives: G.directives.map((d) => Object.assign({}, d, { photo: "" })) }));
}
function changed() { save(); broadcast(); schedule(); }

/* sounds for the delegates follow what arrives */
function cues(a, b) {
  if (!a) return;
  if (b.status === "live" && b.round !== a.round) { play("news"); ui.tab = "room"; }
  else if (a.phase !== b.phase && b.phase === "debate") play("gavel");
  else if (b.directives.filter((d) => d.status === "voting").length > a.directives.filter((d) => d.status === "voting").length) play("vote");
  else if (a.status !== b.status && b.status === "marking") play("end");
}
/* A delegate keeps their own results on their own device. */
function remember(v) {
  const card = v.status === "done" && v.results && v.results.card;
  if (!card || card.total == null) return;
  const history = load("cr-history", []);
  if (!history.some((h) => h.at === card.at)) keep("cr-history", history.concat({ at: card.at, total: card.total, committee: card.committee }).slice(-60));
}

/* ============ 3. Screens ============ */
function screenNow() {
  const s = S();
  if (!role) return "home";
  if (!s || s.status === "lobby") return "lobby";
  return s.status === "live" ? "live" : s.status === "marking" ? "marking" : "results";
}
let lastScreen = "";
function render() {
  const screen = screenNow();
  for (const n of ["home", "lobby", "live", "marking", "results"]) $("screen-" + n).hidden = n !== screen;
  document.body.classList.toggle("is-live", screen === "live");
  if (screen !== lastScreen) { lastScreen = screen; window.scrollTo(0, 0); }
  renderHeader(screen);
  if (screen === "home") renderHome();
  else if (screen === "lobby") renderLobby();
  else if (screen === "live") renderLive();
  else if (screen === "marking") renderMarking();
  else renderResults();
  effects();
}
function renderHeader(screen) {
  const s = S();
  let out = "";
  if (s && screen !== "home") {
    if (s.crisis && screen !== "lobby") out += '<span class="ttl">' + esc(s.crisis.title) + "</span><span>Round " + s.round + " of " + s.rounds + '</span>' + (s.speaking && screen === "live" ? '<span class="nowtalking">' + esc(nameOf(s.speaking.seat)) + " is speaking</span>" : "") + '<span class="timer" id="timer"></span>';
    if (s.mode === "online") out += "<span>Code " + esc(s.code) + "</span><span class=\"link-state " + (ui.linkOk ? "ok" : "") + '">' + esc(ui.linkText) + "</span>";
  }
  if (s && screen !== "home" && s.busy) out += '<span class="thinking" role="status">' + esc(s.busy) + "</span>";
  setHTML($("hd-info"), out);
  $("hd-leave").hidden = !role;
  setText($("hd-leave"), role === "chair" ? "End session" : "Leave session");
  setText($("hd-sound"), soundOn ? "Sound: on" : "Sound: off"); $("hd-sound").setAttribute("aria-pressed", String(soundOn));
  $("hd-full").hidden = !document.documentElement.requestFullscreen; setText($("hd-full"), document.fullscreenElement ? "Exit full screen" : "Full screen");
  tickClock();
}
function tickClock() {
  const s = S(), el = $("timer");
  if (!s || s.status !== "live") { if (el) setText(el, ""); return; }
  const speaking = s.speaking, ends = speaking ? speaking.endsAt : s.debateEnds;
  if (el) { setText(el, ends ? clock(ends - Date.now()) : ""); el.classList.toggle("low", !!ends && ends - Date.now() < 11000); }
  const big = $("speech-clock");
  if (big && speaking) setText(big, clock(speaking.endsAt - Date.now()));
  if (speaking) {
    const n = Math.ceil((speaking.endsAt - Date.now()) / 1000);
    if (n > 0 && n <= 5 && tickClock.last !== n) { tickClock.last = n; play("tick"); }
    if (n <= 0 && tickClock.done !== speaking.endsAt) { tickClock.done = speaking.endsAt; play("gavel"); if (role === "chair") { endFloor(); changed(); } }
  }
}

function renderHome() {
  const board = load("cr-board", []), history = load("cr-history", []);
  $("board-wrap").hidden = !board.length;
  setHTML($("board-home"), boardHTML(board));
  setHTML($("progress-home"), history.length ? "<h2>your progress.</h2>" + graphHTML(history) : "");
  const resume = load("cr-game", null);
  setHTML($("resume"), resume && resume.v === 1 ? '<div class="notice"><span>A session is still open: <strong>' + esc(resume.crisis.title) + '</strong>.</span><span class="row"><button type="button" class="primary" data-act="resume">Resume</button><button type="button" data-act="discard">Delete it</button></span></div>' : "");
  alignArt(); showStep();
}
/* setting up, one step at a time */
function showStep() {
  document.querySelectorAll("#setup .step").forEach((x) => { x.hidden = Number(x.dataset.step) !== ui.step; });
  document.querySelectorAll("#steps button").forEach((b) => { if (Number(b.dataset.n) === ui.step) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
  $("step-back").hidden = ui.step === 1; $("step-next").hidden = ui.step === 3; $("open-room").hidden = ui.step !== 3;
  const val = (n) => document.querySelector('input[name="' + n + '"]:checked').value, picked = val("crisis"), c = chosenCommittee(), known = CRISES.find((x) => x.id === picked);
  $("own").hidden = picked !== "own";
  setText($("setup-sum"), [c.id === "custom" ? str($("custom-name").value, 80) || "Your committee" : c.name, known ? known.title : { surprise: "Surprise crisis", ai: "New AI crisis", own: str($("own-title").value, 80) || "Your own crisis" }[picked], val("mode") === "online" ? "Online" : "One screen", $("set-rounds").value + " rounds"].join(" \u00b7 "));
  if (ui.step === 1) preview();
}
function goStep(n) { ui.step = clamp(n, 1, 3); showStep(); $("setup").scrollIntoView({ block: "start" }); }
function preview() {
  const c = chosenCommittee();
  $("custom-wrap").hidden = c.id !== "custom";
  showRoom($("room-preview"), { room: c.id, name: c.id === "custom" ? "crisis." : c.short, seats: ["China", "Brazil", "Egypt", "France", "India"].map((n, i) => ({ id: "p" + i, name: n })), active: null, raised: [] });
}
function boardHTML(board) {
  const people = new Map();
  for (const b of board) { const k = String(b.name).toLowerCase(), p = people.get(k) || { name: b.name, games: [] }; p.games.push(Number(b.total)); p.last = b.committee; people.set(k, p); }
  const rows = [...people.values()].map((p) => { const top = p.games.slice().sort((a, b) => b - a).slice(0, 3); return { name: p.name, n: p.games.length, last: p.last, score: Math.round(top.reduce((a, b) => a + b, 0) / top.length) }; }).sort((a, b) => b.score - a.score).slice(0, 15);
  if (!rows.length) return '<p class="muted">Sessions you chair on this device are listed here, ranked by each person\u2019s best three totals.</p>';
  return '<ol class="board">' + rows.map((p, i) => "<li><b>" + (i + 1) + "</b><span><strong>" + esc(p.name) + '</strong><span class="small muted">' + p.n + (p.n === 1 ? " session" : " sessions") + ", last in " + esc(p.last) + '</span></span><b class="pts">' + p.score + "</b></li>").join("") + '</ol><p class="small muted">Kept on this device only. <button type="button" class="link" data-act="clear-board">Clear the leaderboard</button></p>';
}

function renderLobby() {
  const chair = role === "chair", s = S();
  if (!s) {
    $("lobby-chair").hidden = true;
    setHTML($("lobby-top"), "<h2>joining.</h2><p>" + esc(ui.linkText) + "</p>");
    setHTML($("lobby-seats"), ""); setHTML($("lobby-room"), ""); return;
  }
  const online = s.mode === "online", url = location.origin + location.pathname + "?room=" + s.code;
  setHTML($("lobby-top"), chair && online ? "<h2>the room is open.</h2><p class=\"code\">" + esc(s.code) + '</p><p class="muted">Delegates open this website and type the code, or open your invite link. Keep this page open and your screen awake.</p><div class="row"><button type="button" data-act="copy-link" data-url="' + esc(url) + '">Copy invite link</button></div>'
    : chair ? "<h2>who is at the table?</h2><p class=\"muted\">Add everyone who is playing. You run the session on this screen.</p>"
    : "<h2>you are in.</h2><p class=\"muted\">Waiting for the chair to start " + esc(s.committee.name) + ".</p>");
  setHTML($("lobby-seats"), s.seats.length ? '<ul class="people">' + s.seats.map((x) => "<li><span><strong>" + esc(x.country) + '</strong><span class="small muted">' + esc(x.name) + (online && !x.online ? ", away" : "") + (x.id === s.me ? ", you" : "") + "</span></span>" + (chair ? '<button type="button" class="plain" data-act="remove" data-id="' + x.id + '" data-k="rm-' + x.id + '">Remove</button>' : "") + "</li>").join("") + "</ul>" : '<p class="muted">Nobody yet.</p>');
  setHTML($("lobby-ai"), chair ? aiStatusHTML() + (s.ai && s.ai.mode === "auto" && online ? '<p class="small">The AI will chair. To play too, open the invite link on your phone or in a second window.</p>' : "") : "");
  $("lobby-chair").hidden = !chair;
  if (chair) { $("add-form").hidden = online; $("lobby-start").disabled = !s.seats.length || pilot.working || (!!s.crisis.pending && brain.state !== "ready"); setText($("lobby-note"), s.seats.length ? s.crisis.title + ". " + s.rounds + " rounds, " + LEVELS[s.level].label.toLowerCase() + " level." : "Add at least one delegate to start."); }
  showRoom($("lobby-room"), roomState(s));
}
function roomState(s) {
  return { room: s.committee.id, name: s.committee.id === "custom" ? "crisis." : s.committee.short, seats: s.seats.map((x) => ({ id: x.id, name: x.country, you: x.id === s.me })), active: s.speaking ? s.speaking.seat : null, raised: s.seats.filter((x) => x.hand).map((x) => x.id) };
}

/* ---------- the live session ---------- */
function renderLive() {
  const s = S(), chair = role === "chair", me = s.me && seatById(s.me), debate = s.phase === "debate", b = s.bulletins[s.bulletins.length - 1];
  if (["floor", "papers", "notes"].includes(ui.tab)) ui.side = ui.tab;
  $("screen-live").dataset.show = ui.tab;
  $("screen-live").dataset.side = ui.side;
  $("screen-live").dataset.role = role;
  const waiting = { papers: s.directives.filter((d) => (chair ? d.status === "tabled" || (d.status === "passed" && !d.outcome) : d.status === "voting" && !d.mine)).length, notes: chair ? s.notes.filter((n) => !n.reply).length : 0 };
  const badge = (t) => (waiting[t] ? '<span class="count">' + waiting[t] + "</span>" : "");
  setHTML($("sidetabs"), [["floor", "Floor"], ["papers", "Directives"], ["notes", "Notes"]].map(([t, name]) => '<button type="button" data-act="tab" data-t="' + t + '" data-k="st-' + t + '" aria-pressed="' + (ui.side === t) + '">' + name + badge(t) + "</button>").join(""));
  document.querySelectorAll("#tabbar button").forEach((x) => { x.setAttribute("aria-pressed", String(x.dataset.t === ui.tab)); let dot = x.querySelector(".dot"); if (waiting[x.dataset.t] && !dot) { dot = document.createElement("i"); dot.className = "dot"; x.appendChild(dot); } else if (!waiting[x.dataset.t] && dot) dot.remove(); });

  setHTML($("bulletin"), '<div class="band-row"><span>Round ' + s.round + " bulletin, " + esc(s.crisis.place || s.committee.name) + '</span><span>Invented for practice</span></div><div class="body"><h3>' + esc(s.crisis.title) + "</h3><p>" + esc(b.text) + "</p>" + (b.rumour ? '<p class="pinned">Unconfirmed: ' + esc(b.rumour) + "</p>" : "") + (s.agenda ? '<p class="small muted">Agenda: ' + esc(s.agenda) + "</p>" : "") + '<div class="row"><button type="button" class="plain" data-act="read" data-k="read">Read aloud</button></div></div>');
  setHTML($("twist"), s.log.filter((e) => e.round === s.round && e.kind === "twist").map((e) => '<div class="notice bad"><span><strong>Twist.</strong> ' + esc(e.text) + "</span></div>").join(""));

  /* a vote is the one thing nobody should miss */
  const open = !chair && s.directives.find((d) => d.status === "voting");
  setHTML($("votebar"), open ? '<div class="votecard stack"><h3>Vote now: ' + esc(open.title) + "</h3>" + (open.text ? '<p class="pre">' + esc(open.text) + "</p>" : "") + voteButtons(open) + "</div>" : "");

  /* room or map */
  const hasMap = s.places.length > 0;
  if (!hasMap) ui.view = "room";
  setHTML($("stage-bar"), '<div class="seg"><button type="button" data-act="view" data-v="room" data-k="v-room" aria-pressed="' + (ui.view === "room") + '">Room</button>' + (hasMap ? '<button type="button" data-act="view" data-v="map" data-k="v-map" aria-pressed="' + (ui.view === "map") + '">World map</button>' : "") + "</div>");
  $("live-room").hidden = ui.view !== "room"; $("live-map").hidden = ui.view !== "map"; $("map-key").hidden = ui.view !== "map";
  if (ui.view === "room") showRoom($("live-room"), roomState(s));
  else {
    renderMap($("live-map"), s.places, s.seats.map((x) => x.country), me ? me.country : "");
    setHTML($("map-key"), '<ul class="key">' + s.places.map((p, i) => "<li>" + (chair ? '<button type="button" class="plain" data-act="place" data-i="' + i + '" data-k="pl-' + i + '">' + esc(p.name) + ": " + p.state + "</button>" : "<strong>" + esc(p.name) + "</strong> " + p.state) + "</li>").join("") + "</ul>");
  }

  /* meters and the story so far */
  const old = ui.meters && ui.meters.code === s.code ? ui.meters.values : null;
  setHTML($("gauges"), s.crisis.gauges.map((g) => { const v = s.gauges[g.id]; return '<div class="gauge' + (v <= 25 ? " low" : "") + '" data-g="' + g.id + '"><div class="n"><span>' + esc(g.name) + '</span><span class="v">' + v + '</span></div><div class="bar"><i style="width:' + v + '%"></i></div><p class="small muted">' + esc(g.meaning) + "</p>" + (chair && ui.adjust ? '<div class="row"><button type="button" class="plain" data-act="nudge" data-g="' + g.id + '" data-by="-5" data-k="n-' + g.id + '" aria-label="Lower ' + esc(g.name) + '">\u2212 5</button><button type="button" class="plain" data-act="nudge" data-g="' + g.id + '" data-by="5" data-k="p-' + g.id + '" aria-label="Raise ' + esc(g.name) + '">+ 5</button></div>' : "") + "</div>"; }).join(""));
  if (old) for (const g of s.crisis.gauges) {
    const by = s.gauges[g.id] - old[g.id], el = by && $("gauges").querySelector('[data-g="' + CSS.escape(g.id) + '"]');
    if (!el) continue;
    el.classList.add(by > 0 ? "up" : "down"); el.dataset.by = (by > 0 ? "+" : "\u2212") + Math.abs(by);
    const bar = el.querySelector(".bar i"); bar.style.width = old[g.id] + "%"; void bar.offsetWidth; bar.style.width = s.gauges[g.id] + "%";
    setTimeout(() => el.classList.remove("up", "down"), 2600);
  }
  ui.meters = { code: s.code, values: Object.assign({}, s.gauges) };
  setHTML($("adjust"), chair ? '<button type="button" class="link small" data-act="adjust" data-k="adjust">' + (ui.adjust ? "Done adjusting" : "Adjust meters") + "</button>" : "");
  const moves = s.log.filter((e) => e.kind === "effect" || e.kind === "system" || e.kind === "twist").slice().reverse();
  setHTML($("timeline"), (moves.length ? '<ol class="moves">' + moves.map((e) => '<li class="' + (e.kind === "effect" ? "result" : "") + '"><strong class="tagwho">R' + e.round + " " + esc(e.seat ? nameOf(e.seat) : "Events") + "</strong><span>" + esc(e.text) + "</span>" + chip(s, e) + "</li>").join("") + "</ol>" : '<p class="muted">Papers, results and twists are listed here.</p>'));

  /* floor */
  const sp = s.speaking, hands = s.seats.filter((x) => x.hand);
  let floor = sp ? '<div class="speaker"><div class="who"><strong>' + esc(nameOf(sp.seat)) + '</strong><span>has the floor</span><span class="wave" aria-hidden="true"><b></b><b></b><b></b><b></b></span><span class="timer" id="speech-clock">' + clock(sp.endsAt - Date.now()) + "</span></div>" + (chair ? '<div class="row"><button type="button" data-act="end-speech" data-k="end-speech">End speech</button></div>' : "") + "</div>" : "";
  if (chair) floor += "<h3>Give the floor</h3>" + (!debate ? '<p class="muted">Open debate first.</p>' : '<div class="row">' + s.seats.slice().sort((a, b) => b.hand - a.hand).map((x) => '<button type="button" class="' + (x.hand ? "danger" : "plain") + '" data-act="floor" data-id="' + x.id + '" data-k="f-' + x.id + '">' + esc(x.country) + (x.hand ? " (hand up)" : "") + " \u00b7 " + s.log.filter((e) => e.kind === "speech" && e.seat === x.id).length + "</button>").join("") + '</div><p class="small muted">The number is how many speeches have been recorded.</p>');
  else if (me) floor += '<div class="row">' + (debate && s.speaking && s.speaking.seat === s.me ? "" : debate ? '<button type="button" class="' + (me.hand ? "danger" : "primary") + '" data-act="hand" data-k="hand">' + (me.hand ? "Lower your hand" : "Raise your hand") + "</button>" : '<span class="muted">The chair is about to open debate.</span>') + (hands.length ? '<span class="small muted">Hands up: ' + hands.map((x) => esc(x.country)).join(", ") + "</span>" : "") + "</div>";
  setHTML($("floor"), floor);
  const said = s.log.filter((e) => e.kind === "speech" || e.kind === "chair").slice().reverse();
  setHTML($("record"), said.map((e) => '<li class="' + (e.kind === "chair" ? "chair" : "") + '"><span class="who">' + esc(e.seat ? nameOf(e.seat) : "Chair") + ", round " + e.round + "</span>" + esc(e.text) + "</li>").join(""));

  renderDesk(s, chair, me, debate);
  renderPapers(s, chair, debate);
  renderNotes(s, chair);
}
const voteButtons = (d) => '<div class="row">' + ["yes", "no", "abstain"].map((v) => '<button type="button" data-act="vote" data-id="' + d.id + '" data-v="' + v + '" data-k="' + v + d.id + '" aria-pressed="' + (d.mine === v) + '">' + (v === "yes" ? "For" : v === "no" ? "Against" : "Abstain") + "</button>").join("") + "</div>";
const chip = (s, e) => { const g = e.gauge && s.crisis.gauges.find((x) => x.id === e.gauge); return g ? '<span class="chip ' + (e.by > 0 ? "up" : "down") + '">' + esc(g.name) + " " + (e.by > 0 ? "+" : "\u2212") + Math.abs(e.by) + "</span>" : ""; };

function renderDesk(s, chair, me, debate) {
  let top = "";
  if (chair) {
    const last = s.round >= s.rounds, tone = s.tone || (s.round ? naturalTone() : "worse"), c = s.crisis;
    top = "<h3>Chair\u2019s desk</h3>";
    if (!debate) top += '<p>Read the bulletin to the room, then open debate.</p><div class="row"><button type="button" class="primary" data-act="open-debate" data-k="open">Open debate</button></div>';
    else {
      const ask = c.ask && c.ask.length ? [c.ask[(s.round - 1) % c.ask.length], c.ask[s.round % c.ask.length]] : [];
      if (ask.length) top += '<div class="pinned"><span><strong>Ask the room:</strong> ' + ask.map(esc).join(" ") + "</span></div>";
      if (c.rumour && s.level !== "beginner") top += '<details data-d="truth"><summary>About the unconfirmed report (only you see this)</summary><p>' + esc(s.level === "expert" ? "It is false. " + c.rumour.truth : "It is not confirmed. Reward delegates who ask for evidence before acting on it.") + "</p></details>";
      top += '<div class="row"><button type="button" class="' + (s.speaking ? "plain" : "primary") + '" data-act="' + (last ? "finish" : "next") + '" data-k="next">' + (last ? "End and mark delegates" : "Next round") + '</button><button type="button" class="plain" data-act="twist" data-k="twist">Throw a twist</button></div>';
      if (!last) top += '<p class="small muted">The next bulletin will show things getting <strong>' + tone + '</strong>, based on the meters. <button type="button" class="link" data-act="tone" data-k="tone">Make it ' + (tone === "better" ? "worse" : "better") + "</button></p>";
    }
  }
  if (chair && s.ai) top = aiStatusHTML() + '<div class="row between aibar"><span><strong>AI chair:</strong> ' + (s.ai.mode === "auto" ? (s.ai.paused ? "paused, you are in charge" : "running the room") : "helping you") + '</span><span class="row">' + (s.ai.mode === "auto" ? '<button type="button" class="plain" data-act="ai-pause" data-k="ai-pause">' + (s.ai.paused ? "Let the AI run" : "Pause AI") + "</button>" : debate ? '<button type="button" class="plain" data-act="ai-question" data-k="ai-q">Suggest a question</button>' : "") + "</span></div>" + top;
  setHTML($("desk-top"), top); $("desk-top").hidden = !top;
  const can = debate && (chair || !!me), writes = !chair || s.mode === "screen";
  $("pane-speech").hidden = !can; $("write-paper").hidden = !can || !writes; $("pane-note").hidden = !can || chair; $("pane-jot").hidden = !chair;
  setText($("write-paper-label"), chair ? "Add a directive" : "Write a directive");

  const announce = chair && s.mode === "online";
  const needs = chair && s.mode === "screen";
  document.querySelectorAll(".from").forEach((l) => { l.hidden = !needs; const sel = l.querySelector("select"); setHTML(sel, s.seats.map((x) => '<option value="' + x.id + '">' + esc(x.country + " (" + x.name + ")") + "</option>").join("")); });
  document.querySelector("#pane-jot .from").hidden = false;
  if (chair) { const sel = $("jot-seat"); setHTML(sel, s.seats.map((x) => '<option value="' + x.id + '">' + esc(x.country + " (" + x.name + ")") + "</option>").join("")); const x = seatById(sel.value); if (x && document.activeElement !== $("f-jot")) $("f-jot").value = x.jot; }
  const mayTalk = chair || !!(s.speaking && s.speaking.seat === s.me);
  setText($("speech-label"), announce ? "Say something to the whole room" : needs ? "What they said" : mayTalk ? "You have the floor. Your speech" : "Draft your speech, then raise your hand");
  setText($("speech-send"), announce ? "Announce" : needs ? "Record it" : mayTalk ? "Deliver speech" : "Wait for the floor");
  $("speech-send").classList.toggle("primary", mayTalk);
  if (announce) document.querySelector("#pane-speech .from").hidden = true;
  setHTML($("starters"), !chair && s.level === "beginner" ? STARTERS.map((t) => '<button type="button" class="plain" data-act="starter" data-t="' + esc(t) + '">' + esc(t) + "\u2026</button>").join("") : "");
}
function renderPapers(s, chair, debate) {
  const list = s.directives.slice().reverse();
  setHTML($("papers"), "<h3>Directives</h3>" + (list.length ? list.map((d) => {
    const counted = chair ? tally(d) : d.result, decided = d.status === "passed" || d.status === "failed";
    let out = '<div class="paper"><div class="row"><strong>' + esc(d.title) + '</strong><span class="tag ' + (d.status === "passed" ? "ok" : d.status === "failed" ? "no" : "") + '">' + (d.status === "voting" ? "voting now" : d.status) + '</span></div><span class="small muted">' + esc(nameOf(d.seat)) + ", round " + d.round + "</span>";
    if (d.text) out += '<p class="pre">' + esc(d.text) + "</p>";
    if (d.photo) out += '<button type="button" class="photobtn" data-act="zoom" data-id="' + d.id + '" data-k="z-' + d.id + '" aria-pressed="' + !!ui.zoom[d.id] + '"><img class="photo" alt="Handwritten paper from ' + esc(nameOf(d.seat)) + '" src="' + esc(goodPhoto(d.photo)) + '"><span class="small">' + (ui.zoom[d.id] ? "Make it smaller" : "Read it larger") + "</span></button>";
    if (decided && counted && (counted.yes || counted.no)) out += '<p class="small">' + counted.yes + " for, " + counted.no + " against, " + counted.abstain + " abstained" + (counted.veto ? ". Vetoed." : ".") + "</p>";
    if (d.outcome) out += '<p class="small"><strong>' + esc(d.outcome) + "</strong></p>";
    if (chair) {
      if (d.status === "tabled") out += '<div class="row">' + (s.mode === "online" ? '<button type="button" class="primary" data-act="vote-open" data-id="' + d.id + '" data-k="vo-' + d.id + '">Put to vote</button>' : "") + '<button type="button" data-act="decide" data-id="' + d.id + '" data-to="passed" data-k="ps-' + d.id + '">Passed</button><button type="button" class="plain" data-act="decide" data-id="' + d.id + '" data-to="failed" data-k="fl-' + d.id + '">Failed</button></div>';
      if (d.status === "voting") out += '<div class="row"><span>' + Object.keys(d.votes).length + " of " + s.seats.filter((x) => x.token).length + ' have voted</span><button type="button" class="primary" data-act="vote-close" data-id="' + d.id + '" data-k="vc-' + d.id + '">Close the vote</button></div>';
      if (d.status === "passed" && !d.outcome && s.ai) {
        const r = d.suggest, g = r && s.crisis.gauges.find((x) => x.id === r.gauge);
        out += r && g ? '<div class="pinned"><span><strong>AI suggests:</strong> ' + esc(r.word + " " + r.consequence) + " (" + esc(g.name) + " " + (r.by > 0 ? "+" : "\u2212") + Math.abs(r.by) + ')</span></div><div class="row"><button type="button" class="primary" data-act="ai-use" data-id="' + d.id + '" data-k="au-' + d.id + '">Use this</button></div>' : '<div class="row"><button type="button" data-act="ai-rule" data-id="' + d.id + '" data-k="ar-' + d.id + '">Ask the AI for a ruling</button></div>';
      }
      if (d.status === "passed" && !d.outcome) {
        const pick = ui.pick[d.id] || s.crisis.gauges[0].id;
        out += '<label class="field">What did it change?<select data-pick="' + d.id + '" data-k="pk-' + d.id + '">' + s.crisis.gauges.map((g) => '<option value="' + g.id + '"' + (g.id === pick ? " selected" : "") + ">" + esc(g.name) + '</option>').join("") + '</select></label><div class="row"><button type="button" class="primary" data-act="outcome" data-id="' + d.id + '" data-by="12" data-k="o1-' + d.id + '">It worked</button><button type="button" data-act="outcome" data-id="' + d.id + '" data-by="5" data-k="o2-' + d.id + '">Partly</button><button type="button" class="plain" data-act="outcome" data-id="' + d.id + '" data-by="-10" data-k="o3-' + d.id + '">Backfired</button></div>';
      }
    } else if (d.status === "voting") out += '<p class="small">Vote at the top of the page.</p>';
    return out + "</div>";
  }).join("") : '<p class="muted">No papers yet. ' + esc(RULES[s.committee.rule]) + "</p>"));
}
function renderNotes(s, chair) {
  const list = s.notes.slice().reverse();
  $("notes-card").hidden = !list.length && !(chair && s.mode === "online");
  setHTML($("notes"), "<h3>" + (chair ? "Private notes to you" : "Your private notes") + "</h3>" + (list.length ? "" : '<p class="muted">Nothing yet.</p>') + list.map((n) => '<div class="paper"><span class="small muted">' + esc(chair ? nameOf(n.seat) : "You") + ", round " + n.round + '</span><p class="pre">' + esc(n.text) + "</p>" + (n.reply ? '<p class="pinned">Chair: ' + esc(n.reply) + "</p>" : chair ? '<div class="row"><button type="button" data-act="reply" data-id="' + n.id + '" data-text="Approved. It is done quietly." data-k="r1-' + n.id + '">Approve</button><button type="button" data-act="reply" data-id="' + n.id + '" data-text="Not yet. Say who does it, how, with what, and by when." data-k="r2-' + n.id + '">Ask for detail</button><button type="button" class="plain" data-act="reply" data-id="' + n.id + '" data-text="Refused. Your powers do not stretch that far." data-k="r3-' + n.id + '">Refuse</button>' + (s.ai ? '<button type="button" data-act="ai-answer" data-id="' + n.id + '" data-k="r4-' + n.id + '">Let the AI answer</button>' : "") + "</div>" : '<p class="small muted">Waiting for the chair.</p>') + "</div>").join(""));
}

/* ---------- marking ---------- */
const many = (n, one, more) => n + " " + (n === 1 ? one : more || one + "s");
function renderMarking() {
  if (role !== "chair") { setHTML($("marking"), '<div class="card stack"><h2>debate is closed.</h2><p>The chair is marking. Your feedback appears here.</p></div>'); return; }
  const at = (ui.mark = clamp(ui.mark, 0, G.seats.length - 1)), end = at === G.seats.length - 1;
  const html = '<h2>mark the delegates.</h2><p class="muted">1 is not shown, 3 is solid, 5 is excellent. A blank line counts as 1.</p><div class="who-row" role="group" aria-label="Delegates">' + G.seats.map((s, i) => { const t = total(s.marks, G.mode); return '<button type="button" class="plain" data-act="mark-go" data-i="' + i + '" data-k="mg-' + i + '" aria-pressed="' + (i === at) + '">' + esc(s.country) + "<b>" + (t == null ? "\u2013" : t) + "</b></button>"; }).join("") + "</div>" + (G.ai ? aiStatusHTML() + '<div class="pinned"><span>' + (G.busy ? esc(G.busy) : "The AI can draft these from what was recorded. Read them before you trust them: a small model can be wrong.") + '</span></div><div class="row">' + (G.busy ? "" : '<button type="button" data-act="ai-mark" data-k="ai-mark">Let the AI draft the marks</button>') + (G.ai.mode === "auto" ? '<button type="button" class="plain" data-act="ai-pause" data-k="ai-pause2">' + (G.ai.paused ? "Let the AI finish" : "Pause AI") + "</button>" : "") + "</div>" : "") + G.seats.slice(at, at + 1).map((s) => {
    const speeches = G.log.filter((e) => e.kind === "speech" && e.seat === s.id), papers = G.directives.filter((d) => d.seat === s.id), notes = G.notes.filter((n) => n.seat === s.id), t = total(s.marks, G.mode);
    return '<div class="card stack"><div class="row between"><h3>' + esc(s.country) + ' <span class="muted small">' + esc(s.name) + ", " + (at + 1) + " of " + G.seats.length + '</span></h3><b class="bigscore">' + (t == null ? "\u2013" : t) + "</b></div><p class=\"small muted\">" + many(speeches.length, "speech", "speeches") + ", " + many(papers.length, "directive") + " (" + papers.filter((d) => d.status === "passed").length + " passed), " + many(notes.length, "private note") + ".</p>" +
      (s.jot ? '<p class="pinned">Your note: ' + esc(s.jot) + "</p>" : "") +
      (speeches.length || papers.length || notes.length ? '<details data-d="w-' + s.id + '"><summary>Read their work</summary>' + speeches.map((e) => '<p class="pre">Speech, round ' + e.round + ": " + esc(e.text) + "</p>").join("") + papers.map((d) => '<p class="pre">' + esc(d.title + " (" + d.status + "): " + d.text) + "</p>" + (d.photo ? '<img class="photo" alt="Their paper" src="' + esc(goodPhoto(d.photo)) + '">' : "")).join("") + notes.map((n) => '<p class="pre">Note: ' + esc(n.text) + "</p>").join("") + "</details>" : "") +
      RUBRIC.map((r) => '<div class="markrow"><div><strong>' + r.name + '</strong><span class="small muted">' + r.looks + '</span></div><div class="fives" role="group" aria-label="' + r.name + '">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" class="plain" data-act="mark" data-id="' + s.id + '" data-r="' + r.id + '" data-n="' + n + '" data-k="m-' + s.id + r.id + n + '" aria-pressed="' + (s.marks[r.id] === n) + '">' + n + "</button>").join("") + "</div></div>").join("") +
      '<label class="field">Your own words to them (optional)<textarea maxlength="600" rows="3" data-comment="' + s.id + '" data-k="c-' + s.id + '"></textarea></label></div>';
  }).join("") + '<div class="marknav"><button type="button" class="plain" data-act="mark-go" data-i="' + (at - 1) + '" data-k="mk-back"' + (at ? "" : " disabled") + ">Back</button>" + (end ? "" : '<button type="button" class="primary" data-act="mark-go" data-i="' + (at + 1) + '" data-k="mk-next">Next: ' + esc(G.seats[at + 1].country) + "</button>") + "</div>" + (end ? '<div class="start"><p>Delegates see their own feedback as soon as you publish.</p><button type="button" data-act="publish" data-k="publish">Publish results</button></div>' : "");
  setHTML($("marking"), html);
  $("marking").querySelectorAll("textarea[data-comment]").forEach((t) => { const s = seatById(t.dataset.comment); if (s && t.value !== s.comment) t.value = s.comment; });
}

/* ---------- results ---------- */
const bandOf = (n) => (n <= 2 ? 0 : n === 3 ? 1 : 2);
function points(card) {
  const marked = RUBRIC.filter((r) => card.marks[r.id]);
  return { marked, best: marked.slice().sort((a, b) => card.marks[b.id] - card.marks[a.id] || b.weight - a.weight)[0], work: marked.slice().sort((a, b) => card.marks[a.id] - card.marks[b.id] || b.weight - a.weight).slice(0, 2) };
}
function cardHTML(id, card) {
  const p = points(card), short = ui.mode === "short";
  let out = '<div class="card stack"><div class="total"><b>' + (card.total == null ? "\u2013" : card.total) + '</b><div><strong>' + esc(card.country) + "</strong><br><span class=\"muted\">" + esc(card.name) + " \u00b7 out of 100</span>" + (card.award ? '<br><span class="tag ok">' + card.award + "</span>" : "") + "</div></div>";
  if (card.comment) out += "<blockquote>" + esc(card.comment) + "</blockquote>";
  if (!p.marked.length) out += '<p class="muted">The chair did not mark any line.</p>';
  else if (short) out += "<p><strong>Strongest:</strong> " + p.best.name + "</p>" + p.work.map((r) => "<p><strong>Work on " + r.name.toLowerCase() + ":</strong> " + TIPS[r.id][bandOf(card.marks[r.id])] + "</p>").join("");
  else out += '<div class="score">' + p.marked.map((r) => "<span>" + r.name + '</span><div class="bar"><i class="' + (card.marks[r.id] < 3 ? "weak" : "") + '" style="width:' + card.marks[r.id] * 20 + '%"></i></div><span>' + card.marks[r.id] + '/5</span><p class="why">' + TIPS[r.id][bandOf(card.marks[r.id])] + "</p>").join("") + "</div>";
  if (p.marked.length && p.marked.length < RUBRIC.length) out += '<p class="small muted">Lines the chair left blank count as 1 out of 5' + (S().mode === "screen" ? ", except private notes, which are not used on one screen" : "") + '.</p>';
  return out + '<div class="row"><button type="button" class="primary" data-act="scorecard" data-id="' + id + '" data-k="sc-' + id + '">Save scorecard picture</button><button type="button" data-act="copy-feedback" data-id="' + id + '" data-k="cf-' + id + '">Copy feedback</button></div></div>';
}
const cardFor = (id) => (role === "chair" ? G.results.cards[id] : V.results.card);
function renderResults() {
  const s = S(), chair = role === "chair";
  const table = chair ? Object.values(G.results.cards).filter((x) => x.total != null).sort((a, b) => b.total - a.total) : s.results.table;
  let out = '<h2>results.</h2><div class="chips"><button type="button" data-act="mode" data-m="short" data-k="m-short" aria-pressed="' + (ui.mode === "short") + '">Short feedback</button><button type="button" data-act="mode" data-m="detailed" data-k="m-detailed" aria-pressed="' + (ui.mode === "detailed") + '">Detailed feedback</button></div>';
  if (table.length) out += '<ol class="board">' + table.map((c, i) => "<li><b>" + (i + 1) + "</b><span><strong>" + esc(c.country) + '</strong><span class="small">' + esc(c.name) + (c.award ? " \u00b7 " + c.award : "") + '</span></span><b class="pts">' + c.total + "</b></li>").join("") + "</ol>";
  if (chair) out += G.seats.slice().sort((a, b) => ((G.results.cards[b.id] || {}).total || 0) - ((G.results.cards[a.id] || {}).total || 0)).map((x) => (G.results.cards[x.id] ? cardHTML(x.id, G.results.cards[x.id]) : "")).join("") + '<div class="start"><p>Ending the session deletes this crisis. Scores stay on your leaderboard.</p><button type="button" data-act="close">End session</button></div>';
  else out += s.results.card ? cardHTML(s.me, s.results.card) + graphHTML(load("cr-history", [])) : '<p class="muted">You were not marked in this session.</p>';
  setHTML($("results"), out);
}
function feedbackText(c) {
  const p = points(c);
  return ["CrisisRoom feedback: " + c.name + " (" + c.country + ")", c.title + ", " + c.committee, "Total: " + (c.total == null ? "not marked" : c.total + " out of 100") + (c.award ? ", " + c.award : ""), c.comment ? "Chair: " + c.comment : ""].concat(p.marked.map((r) => r.name + " " + c.marks[r.id] + "/5. " + TIPS[r.id][bandOf(c.marks[r.id])])).filter(Boolean).join("\n");
}

/* ============ 4. What the buttons do ============ */
const chosenCommittee = () => { const el = document.querySelector('input[name="committee"]:checked'); return COMMITTEES.find((c) => c.id === (el && el.value)) || COMMITTEES[0]; };
/* used for any round the chair did not write an update for */
const FILLERS = ["The situation has moved on. What has your plan changed, and what now?", "New pressure is building. Which of your steps are working, and which are not?", "Time is running short. What must be settled first, and who will do it?", "The committee must now settle what happens next. What is your final plan?"];
function ownCrisis() {
  const title = str($("own-title").value, 80), open = str($("own-open").value, 800), more = $("own-more").value.split("\n").map((l) => str(l, 500)).filter(Boolean);
  if (!title || !open) return null;
  return { id: "own-" + uid(), type: "Your own", title, place: "", places: [], gauges: [GA("safe", "Safety", "People protected"), GA("money", "Economy", "Money and trade"), GA("unity", "Cooperation", "States working together"), GA("calm", "Public calm", "Order at home")], open, rounds: more.concat(FILLERS.slice(more.length)).map((t) => ({ better: t, worse: t })), ask: ["Who acts, and by when?", "What will it cost, and who pays?", "Who could stop this, and how will you win them over?"] };
}
const G_ = (id, name, meaning) => ({ id, name, meaning });

function start(e) {
  e.preventDefault();
  if (ui.step !== 3 && e.type === "submit") { goStep(ui.step + 1); return; }   /* Enter in a box moves on, it does not open the room */
  const picked = document.querySelector('input[name="crisis"]:checked').value;
  const who = document.querySelector('input[name="who"]:checked').value, size = document.querySelector('input[name="size"]:checked').value;
  if (picked === "ai" && !who) { toast("A new AI crisis needs the AI. Choose who chairs, or pick another crisis."); return; }
  let crisis;
  if (picked === "ai") crisis = pendingCrisis();
  else if (picked === "own") { crisis = ownCrisis(); if (!crisis) { goStep(2); toast("Give your crisis a title and an opening update."); return; } }
  else if (picked === "surprise") { const played = load("cr-played", []), fresh = CRISES.filter((c) => !played.includes(c.id)), pool = fresh.length ? fresh : CRISES; crisis = pool[Math.floor(Math.random() * pool.length)]; }
  else crisis = CRISES.find((c) => c.id === picked);
  if (load("cr-game", null) && !confirm("Starting a new session deletes the one still open. Continue?")) return;
  const c = chosenCommittee(), name = c.id === "custom" ? str($("custom-name").value, 80) || "Your committee" : c.name;
  newSession({ committee: { id: c.id, short: c.short, name, rule: c.rule }, crisis: JSON.parse(JSON.stringify(crisis)), level: document.querySelector('input[name="level"]:checked').value, rounds: Number($("set-rounds").value), mode: document.querySelector('input[name="mode"]:checked').value, agenda: str($("set-agenda").value, 200), ai: who ? { mode: who, size, paused: false } : null });
  if (G.ai) { wakeAudio(); aiWake(); }
}

const ACTIONS = {
  goto: (b) => $(b.dataset.to).scrollIntoView({ behavior: "smooth" }),
  "to-join": () => { $("join").scrollIntoView({ behavior: calmMotion.matches ? "auto" : "smooth" }); $("join-code").focus({ preventScroll: true }); },
  step: (b) => goStep(Number(b.dataset.n)),
  "step-next": () => goStep(ui.step + 1),
  "step-back": () => goStep(ui.step - 1),
  "all-committees": (b) => { $("committees").classList.add("all"); b.hidden = true; },
  adjust: () => { ui.adjust = !ui.adjust; schedule(); },
  "mark-go": (b) => { ui.mark = Number(b.dataset.i); schedule(); window.scrollTo(0, 0); },
  full: () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).then(schedule, () => toast("Full screen is not available here.")); },
  sound: () => { soundOn = !soundOn; keep("cr-sound", soundOn); schedule(); },
  leave: () => { if (role === "chair" ? confirm("End this session? The crisis is deleted for good and delegates are disconnected.") : confirm("Leave this session?")) leave(); },
  close: () => ACTIONS.leave(),
  resume: () => { const g = load("cr-game", null); if (!g) return; G = g; role = "chair"; G.busy = ""; if (G.ai) aiWake(); for (const s of G.seats) if (s.token) s.online = false; if (G.mode === "online") openRoom(); schedule(); },
  discard: () => { if (confirm("Delete the open session?")) { keep("cr-game", null); schedule(); } },
  "clear-board": () => { if (confirm("Clear every score on this device's leaderboard?")) { keep("cr-board", null); schedule(); } },
  "copy-link": (b) => copy(b.dataset.url, "Invite link copied."),
  remove: (b) => { const i = G.seats.findIndex((s) => s.id === b.dataset.id); if (i < 0) return; const [s] = G.seats.splice(i, 1); for (const [c, info] of conns) if (info.seat === s.id) { info.seat = null; try { c.send({ t: "no", why: "The chair removed you from the room." }); } catch (e) { /* gone */ } } changed(); },
  begin: () => { if (G.ai) aiBegin(); else if (G.seats.length) release(); },
  "ai-retry": () => { brain.state = "off"; G.ai.paused = false; aiWake(); },
  "ai-light": () => { G.ai.size = "light"; G.ai.paused = false; brain.state = "off"; aiWake(); changed(); },
  "ai-drop": () => dropAI(),
  "ai-pause": () => { G.ai.paused = !G.ai.paused; pilot.publishAt = 0; if (G.ai.paused && window.speechSynthesis) speechSynthesis.cancel(); changed(); },
  "ai-question": () => { const e = G.log.filter((x) => x.kind === "speech").pop(); if (e) aiQuestion(e); else toast("Record a speech first."); },
  "ai-rule": (b) => aiRule(G.directives.find((x) => x.id === b.dataset.id), false),
  "ai-use": (b) => { const d = G.directives.find((x) => x.id === b.dataset.id); if (d && d.suggest && !d.outcome) applyOutcome(d, d.suggest.gauge, d.suggest.by, d.suggest.consequence); },
  "ai-answer": (b) => aiAnswer(G.notes.find((x) => x.id === b.dataset.id)),
  "ai-mark": () => { for (const s of G.seats) s.judged = false; aiMarkAll(); },
  "open-debate": () => openDebate(),
  next: () => (G.ai ? aiNext() : release()),
  finish: () => { if (confirm("End the debate and start marking?")) finishDebate(); },
  tone: () => { G.tone = (G.tone || naturalTone()) === "better" ? "worse" : "better"; changed(); },
  twist: () => { const left = TWISTS.filter((t) => !G.twists.includes(t)), t = (left.length ? left : TWISTS)[Math.floor(Math.random() * (left.length || TWISTS.length))]; G.twists.push(t); log("twist", "", t); play("news"); ui.tab = "room"; changed(); },
  floor: (b) => { const s = seatById(b.dataset.id); if (s) giveFloor(s); },
  "end-speech": () => { endFloor(); play("gavel"); changed(); },
  hand: () => { const me = seatById(V.me); sendChair({ t: "act", a: "hand", up: !me.hand }); },
  nudge: (b) => { setGauge(b.dataset.g, Number(b.dataset.by)); changed(); },
  place: (b) => { const p = G.places[Number(b.dataset.i)], order = ["calm", "tense", "critical"]; p.state = order[(order.indexOf(p.state) + 1) % 3]; changed(); },
  view: (b) => { ui.view = b.dataset.v; schedule(); },
  tab: (b) => { ui.tab = b.dataset.t; schedule(); if (b.closest("#tabbar")) window.scrollTo(0, 0); },
  starter: (b) => { const t = $("f-speech"); t.value = (t.value ? t.value.trimEnd() + " " : "") + b.dataset.t + " "; t.focus(); },
  "vote-open": (b) => voteOpen(G.directives.find((x) => x.id === b.dataset.id)),
  "vote-close": (b) => voteClose(G.directives.find((x) => x.id === b.dataset.id)),
  decide: (b) => { const d = G.directives.find((x) => x.id === b.dataset.id); d.status = b.dataset.to; log("system", d.seat, "\u201c" + d.title + "\u201d " + d.status); play("gavel"); changed(); },
  outcome: (b) => { const d = G.directives.find((x) => x.id === b.dataset.id); if (d && !d.outcome) applyOutcome(d, ui.pick[d.id] || G.crisis.gauges[0].id, Number(b.dataset.by), ""); },
  vote: (b) => sendChair({ t: "act", a: "vote", dir: b.dataset.id, v: b.dataset.v }),
  reply: (b) => { const n = G.notes.find((x) => x.id === b.dataset.id); n.reply = b.dataset.text; changed(); },
  read: () => { const s = S(); if (!window.speechSynthesis) { toast("This browser cannot read aloud."); return; } if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; } const b = s.bulletins[s.bulletins.length - 1]; const u = new SpeechSynthesisUtterance(b.text + (b.rumour ? " Unconfirmed: " + b.rumour : "")); u.lang = "en-GB"; u.rate = 0.95; speechSynthesis.speak(u); },
  mark: (b) => { const s = seatById(b.dataset.id), n = Number(b.dataset.n); if (s.marks[b.dataset.r] === n) delete s.marks[b.dataset.r]; else s.marks[b.dataset.r] = n; changed(); },
  publish: () => { const blank = G.seats.filter((s) => total(s.marks, G.mode) == null).length; if (!blank || confirm(blank + " delegate(s) have no marks. Publish anyway?")) publish(); },
  mode: (b) => { ui.mode = b.dataset.m; schedule(); },
  "copy-feedback": (b) => copy(feedbackText(cardFor(b.dataset.id)), "Feedback copied."),
  scorecard: async (b) => {
    try {
      const c = cardFor(b.dataset.id), url = URL.createObjectURL(await scorecard(c)), a = document.createElement("a");
      a.href = url; a.download = "CrisisRoom " + (c.name.replace(/[^\p{L}\p{N} ]/gu, "").trim() || "scorecard") + ".png";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) { toast("The picture could not be made on this device."); }
  },
  mic: (b) => dictate(b),
  zoom: (b) => { ui.zoom[b.dataset.id] = !ui.zoom[b.dataset.id]; schedule(); }
};
function copy(text, done) {
  (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(done)).catch(() => prompt("Copy this:", text));
}

/* speaking instead of typing, where the browser allows it */
const Recognise = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function stopDictation() { if (rec) { const r = rec; rec = null; r.stop(); } document.querySelectorAll('[data-act="mic"]').forEach((b) => { b.textContent = "Speak it"; b.setAttribute("aria-pressed", "false"); }); }
function dictate(button) {
  if (rec) { stopDictation(); return; }
  const box = $(button.dataset.for);
  rec = new Recognise(); rec.lang = "en-US"; rec.continuous = true; rec.interimResults = false;
  rec.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) box.value = (box.value ? box.value.trimEnd() + " " : "") + e.results[i][0].transcript.trim(); };
  rec.onerror = (e) => { if (e.error === "not-allowed") toast("Allow the microphone for this site, then try again."); stopDictation(); };
  rec.onend = () => { if (rec) stopDictation(); };
  try { rec.start(); button.textContent = "Stop listening"; button.setAttribute("aria-pressed", "true"); } catch (e) { stopDictation(); }
}

/* a photo of a handwritten paper, made small enough to send */
let photo = "";
function clearPhoto() { photo = ""; $("f-photo").value = ""; setHTML($("photo-state"), ""); }
async function takePhoto(file) {
  if (!file) return;
  try {
    const img = await createImageBitmap(file);
    let side = 1100, quality = 0.75, out = "";
    for (let i = 0; i < 6; i++) {
      const k = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); out = c.toDataURL("image/jpeg", quality);
      if (out.length <= PHOTO_MAX) break;
      side *= 0.82; quality -= 0.07;
    }
    photo = goodPhoto(out);
    if (!photo) throw new Error("too big");
    setHTML($("photo-state"), '<img alt="Your paper" src="' + photo + '"><span>Photo ready. It goes with the paper.</span>');
  } catch (e) { clearPhoto(); toast("That picture could not be read. Try a JPG or PNG."); }
}

function wire() {
  document.addEventListener("click", (e) => { wakeAudio(); const b = e.target.closest("[data-act]"); if (b && ACTIONS[b.dataset.act]) ACTIONS[b.dataset.act](b); if (!e.target.closest("#menu") || (b && b.id !== "hd-sound")) $("menu").open = false; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("menu").open = false; });
  document.addEventListener("fullscreenchange", schedule);
  document.addEventListener("visibilitychange", () => effects());
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.pick) { ui.pick[t.dataset.pick] = t.value; schedule(); }
    else if (t.id === "jot-seat") { const s = seatById(t.value); $("f-jot").value = s ? s.jot : ""; }
    else if (t.id === "f-photo") takePhoto(t.files[0]);
    else if (t.name === "who") { $("ai-size").hidden = !t.value; const fresh = document.querySelector('input[name="crisis"][value="ai"]'), now = document.querySelector('input[name="crisis"]:checked'); if (t.value && now.value === "surprise") fresh.checked = true; else if (!t.value && now.value === "ai") document.querySelector('input[name="crisis"][value="surprise"]').checked = true; }
    else if (t.name === "level") setText($("level-note"), LEVELS[t.value].note);
    else if (t.name === "crisis" && t.value === "ai" && !document.querySelector('input[name="who"]:checked').value) {
      const helper = document.querySelector('input[name="who"][value="assist"]');
      if (helper.disabled) { document.querySelector('input[name="crisis"][value="surprise"]').checked = true; toast("This device cannot run the AI. Pick another crisis."); }
      else { helper.checked = true; $("ai-size").hidden = false; toast("The AI will help you chair. You can change that in Settings."); }
    }
    if (t.closest("#setup")) showStep();
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "own-title" || t.id === "custom-name") showStep();
    if (t.dataset.comment) { const s = seatById(t.dataset.comment); s.comment = t.value.slice(0, 600); save(); }
    else if (t.id === "f-jot") { const s = seatById($("jot-seat").value); if (s) { s.jot = t.value.slice(0, 600); save(); } }
  });
  $("setup").addEventListener("submit", start);
  $("join-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = $("join-code").value.toUpperCase().replace(/[^A-Z0-9]/g, ""), name = str($("join-name").value, 30);
    if (code.length !== 6 || !name) { toast("Type the 6-character code and your name."); return; }
    const old = load("cr-seat", null), token = old && old.code === code && old.name === name ? old.token : uid() + uid();
    keep("cr-seat", { code, name, token });
    wakeAudio(); joinRoom({ code, token, name, country: str($("join-country").value, 40) });
  });
  $("add-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (G.seats.length >= MAX_SCREEN) { toast("The table holds " + MAX_SCREEN + " delegates."); return; }
    addSeat($("add-name").value, $("add-country").value); $("add-name").value = ""; $("add-country").value = ""; $("add-name").focus(); changed();
  });
  $("pane-speech").addEventListener("submit", (e) => {
    e.preventDefault(); stopDictation();
    const box = $("f-speech"), text = str(box.value, 2000);
    if (!text) return;
    if (role === "chair") { if (G.mode === "screen") log("speech", $("speech-seat").value, text); else log("chair", "", text); changed(); }
    else if (!V.speaking || V.speaking.seat !== V.me) { toast("Raise your hand and wait for the chair to give you the floor. Your words are kept here."); return; }
    else if (!sendChair({ t: "act", a: "speech", text })) return;
    box.value = ""; toast(role === "chair" ? "Added to the record." : "Speech delivered.");
  });
  $("pane-paper").addEventListener("submit", (e) => {
    e.preventDefault(); stopDictation();
    const title = $("f-title").value, text = $("f-paper").value;
    if (!str(text, 10) && !photo) { toast("Write the paper or add a photo of it."); return; }
    if (role === "chair") addPaper($("paper-seat").value, title, text, photo);
    else if (!sendChair({ t: "act", a: "paper", title, text, photo })) return;
    $("f-title").value = ""; $("f-paper").value = ""; clearPhoto(); $("write-paper").open = false; toast("Directive tabled.");
  });
  $("pane-note").addEventListener("submit", (e) => {
    e.preventDefault(); stopDictation();
    const text = str($("f-note").value, 1200);
    if (text && sendChair({ t: "act", a: "note", text })) { $("f-note").value = ""; toast("Sent privately to the chair."); }
  });
  $("pane-jot").addEventListener("submit", (e) => { e.preventDefault(); toast("Saved. You will see it when marking."); });
  addEventListener("resize", schedule);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && role === "delegate" && hostConn && hostConn.open) { heard = Date.now(); hostConn.send({ t: "ping" }); } });
  addEventListener("pointermove", (e) => { const h = $("hero"); if (!h.offsetParent || e.pointerType === "touch") return; h.style.setProperty("--mx", (e.clientX / innerWidth * 2 - 1).toFixed(3)); h.style.setProperty("--my", (e.clientY / innerHeight * 2 - 1).toFixed(3)); });
  addEventListener("beforeunload", (e) => { if (role === "chair" && G && G.mode === "online" && G.status !== "done") e.preventDefault(); });
  setInterval(tickClock, 500);
  setInterval(() => {
    if (role === "delegate" && hostConn && hostConn.open) { if (Date.now() - heard > 25000 && !document.hidden) { link("Lost the chair. Trying again\u2026"); dial(); } else hostConn.send({ t: "ping" }); }
    if (role === "chair" && G && G.mode === "online") {
      let gone = false;
      for (const s of G.seats) if (s.token && s.online && ![...conns.values()].some((i) => i.seat === s.id && Date.now() - i.seen < 90000)) { s.online = false; gone = true; }
      if (gone) changed();
    }
  }, 5000);
}

function build() {
  $("committees").innerHTML = COMMITTEES.map((c, i) => '<label class="pick' + (["unsc", "disec", "nato", "who", "unhrc", "custom"].includes(c.id) ? "" : " more") + '"><input type="radio" name="committee" value="' + c.id + '"' + (i === 0 ? " checked" : "") + '><span><strong>' + c.name + "</strong>" + (c.short.replace(".", "") === c.name.toLowerCase() ? "" : '<span class="n">' + (c.id === "custom" ? "Name it yourself" : c.short.replace(".", "").toUpperCase()) + "</span>") + "</span></label>").join("");
  const played = load("cr-played", []);
  const pick = (value, head, sub, on) => '<label class="pick"><input type="radio" name="crisis" value="' + value + '"' + (on ? " checked" : "") + "><span><strong>" + head + '</strong><span class="small muted">' + sub + "</span></span></label>";
  $("crises").innerHTML = pick("surprise", "Surprise me", "A ready-made crisis nobody sees until you start", true) + pick("ai", "New crisis by the AI", "Written fresh for this session. Needs the AI chair or helper") + CRISES.map((c) => pick(c.id, c.title, c.type + " \u00b7 " + c.place + (played.includes(c.id) ? " \u00b7 played here" : ""))).join("") + pick("own", "Write your own", "Use your own title and updates below");
  $("set-level").innerHTML = Object.entries(LEVELS).map(([k, l]) => '<label><input type="radio" name="level" value="' + k + '"' + (k === "beginner" ? " checked" : "") + "><span>" + l.label + "</span></label>").join("");
  setText($("level-note"), LEVELS.beginner.note);
  $("founders").innerHTML = FOUNDERS.map((f) => "<div><strong>" + f[1] + "</strong><span>" + f[0] + "</span><a href=\"mailto:aliulislam210110@gmail.com\" style=\"display:inline-flex;align-items:center;min-height:44px\">Contact: aliulislam210110@gmail.com</a></div>").join("");
  canRunAI().then((yes) => { if (yes) return; $("ai-size").hidden = true; document.querySelectorAll('input[name="who"]').forEach((x) => { if (x.value) x.disabled = true; }); setText($("ai-note"), "This device cannot run the AI. Use a laptop or desktop with an up-to-date Chrome or Edge. You can still chair."); $("ai-size").after($("ai-note")); });
  document.querySelectorAll('[data-act="mic"]').forEach((b) => { b.hidden = !Recognise; });
}

build();
wire();
const invited = new URLSearchParams(location.search).get("room");
let back = null;
try { back = JSON.parse(sessionStorage.getItem("cr-join")); } catch (e) { back = null; }
if (invited) { $("join-code").value = invited.toUpperCase().slice(0, 6); }
if (back && back.code && back.token && (!invited || invited.toUpperCase() === back.code)) joinRoom(back);
else render();
if (invited && !role) setTimeout(() => { $("join").scrollIntoView(); $("join-name").focus({ preventScroll: true }); }, 100);
