/* The AI chair at work. It runs on the chair's device and presses the same buttons a person would,
   so a person can pause it or take over at any moment. */
"use strict";

const pilot = { working: false, key: "", since: 0, publishAt: 0, failed: new Set() };
const pace = () => window.CR_PACE || 30000;
const aiOn = () => role === "chair" && !!(G && G.ai);
const auto = () => aiOn() && G.ai.mode === "auto" && !G.ai.paused;
const aiWake = () => loadBrain(G.ai.size, schedule);

function say(text) {
  if (!soundOn || !window.speechSynthesis || document.hidden) return;
  const u = new SpeechSynthesisUtterance(text); u.lang = "en-GB"; u.rate = 0.95; speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* One AI job at a time. Everyone at the table is told what it is doing. */
async function withAI(label, job, onFail) {
  if (pilot.working || !aiOn()) return;
  pilot.working = true;
  const session = G;
  session.busy = label; changed();
  try {
    if (!(await aiWake())) throw new Error(brain.error || "the AI is not ready");
    if (G === session) await job(session);
  } catch (e) {
    console.warn("AI:", e && e.message);
    if (G === session) { toast("The AI could not do that. Do it yourself, or try again."); if (onFail) onFail(session); }
  } finally {
    pilot.working = false;
    if (G === session) { session.busy = ""; changed(); }
  }
}

const pendingCrisis = () => ({ id: "pending", pending: true, type: "", title: "A new crisis from the AI", place: "", places: [], gauges: [], open: "", rounds: [{}, {}, {}, {}], ask: [] });
function useCrisis(crisis) {
  G.crisis = crisis;
  G.gauges = Object.fromEntries(crisis.gauges.map((g) => [g.id, 55]));
  G.places = crisis.places.map((p) => Object.assign({}, p));
  G.rounds = Math.min(G.wanted, crisis.rounds.length + 1);
}
const readyMade = () => { const played = load("cr-played", []), fresh = CRISES.filter((c) => !played.includes(c.id)), pool = fresh.length ? fresh : CRISES; return JSON.parse(JSON.stringify(pool[Math.floor(Math.random() * pool.length)])); };
function dropAI() { G.ai = null; G.busy = ""; if (G.crisis.pending) useCrisis(readyMade()); changed(); }

/* ---- the chair's moves ---- */
function aiBegin() {
  if (!G.seats.length) return;
  if (!G.crisis.pending) { release(); if (auto()) say(G.bulletins[0].text); return; }
  withAI("The AI chair is writing your crisis\u2026", async (session) => {
    const crisis = await writeCrisis(session, load("cr-titles", []));
    if (G !== session || G.status !== "lobby") return;
    keep("cr-titles", load("cr-titles", []).concat(crisis.title).slice(-12));
    useCrisis(crisis); release(); if (auto()) say(G.bulletins[0].text);
  }, () => { G.ai.paused = true; });
}
function aiNext() {
  const round = G.round, tone = G.tone || naturalTone();
  const stillHere = (session) => G === session && G.status === "live" && G.round === round;
  const moveOn = () => { release(); if (auto()) say(G.bulletins[G.bulletins.length - 1].text); };
  withAI("The AI chair is writing the next update\u2026", async (session) => {
    const news = await writeUpdate(session, tone);
    if (!stillHere(session)) return;
    session.crisis.rounds[round - 1] = { better: news, worse: news };
    moveOn();
  }, () => { if (G.status === "live" && G.round === round) moveOn(); });   /* fall back to the written update */
}
function aiRule(d, apply) {
  withAI("The AI chair is judging \u201c" + d.title + "\u201d\u2026", async (session) => {
    const r = await ruleOn(session, d);
    if (G !== session || d.outcome) return;
    d.suggest = r;
    if (apply) applyOutcome(d, r.gauge, r.by, r.consequence);
  }, () => pilot.failed.add(d.id));
}
function aiAnswer(n) {
  withAI("The AI chair is reading a private note\u2026", async (session) => {
    const reply = await answerNote(session, n);
    if (G === session && !n.reply) n.reply = reply;
  }, () => pilot.failed.add(n.id));
}
function aiQuestion(speech) {
  speech.asked = true;
  withAI("The AI chair is thinking about that speech\u2026", async (session) => {
    const q = await askAbout(session, speech);
    if (G === session && G.status === "live" && G.round === speech.round) { log("chair", "", q); if (auto()) say(q); }
  });
}
function aiMarkAll() {
  withAI("The AI chair is marking\u2026", async (session) => {
    for (const seat of session.seats) {
      if (G !== session || G.status !== "marking") return;
      if (seat.judged || Object.keys(seat.marks).length) { seat.judged = true; continue; }   /* never overwrite a person's marks */
      session.busy = "The AI chair is marking " + seat.country + "\u2026"; changed();
      const r = await judge(session, seat);
      if (G !== session || Object.keys(seat.marks).length) continue;
      seat.marks = r.marks; if (!seat.comment) seat.comment = r.comment; seat.judged = true; changed();
    }
  }, () => { G.ai.paused = true; });
}

/* ---- when the AI runs the room by itself ---- */
function autopilot() {
  if (!auto() || pilot.working) return;
  if (brain.state === "off") { aiWake(); return; }
  if (brain.state !== "ready") return;
  const now = Date.now();
  if (G.status === "marking") {
    if (G.seats.some((s) => !s.judged)) { pilot.publishAt = 0; aiMarkAll(); return; }
    if (!pilot.publishAt) { pilot.publishAt = now + pace(); toast("Publishing soon. Press Pause AI to check the marks first."); }
    else if (now >= pilot.publishAt) { pilot.publishAt = 0; publish(); }
    return;
  }
  if (G.status !== "live") return;
  if (G.phase !== "debate") {
    const key = G.code + G.round;
    if (pilot.key !== key) { pilot.key = key; pilot.since = now; }
    else if (now - pilot.since >= pace()) openDebate();
    return;
  }
  const online = G.mode === "online", over = G.debateEnds && now >= G.debateEnds;
  const note = G.notes.find((n) => !n.reply && !pilot.failed.has(n.id));
  if (note) return aiAnswer(note);
  const unruled = G.directives.find((d) => d.status === "passed" && !d.outcome && !pilot.failed.has(d.id));
  if (unruled) return aiRule(unruled, true);
  const voting = G.directives.find((d) => d.status === "voting");
  if (voting) {
    const voters = G.seats.filter((s) => s.token && s.online).length;
    if (!voting.votingAt) voting.votingAt = now;
    if ((voters && Object.keys(voting.votes).length >= voters) || now - voting.votingAt >= pace() * 2) voteClose(voting);
    return;
  }
  if (G.speaking) return;
  const tabled = online && G.directives.find((d) => d.status === "tabled");
  const hand = G.seats.filter((s) => s.hand).sort((a, b) => (a.handAt || 0) - (b.handAt || 0))[0];
  const speech = G.log.filter((e) => e.kind === "speech" && e.round === G.round).pop();
  if (!over && speech && !speech.asked && !hand) return aiQuestion(speech);
  if (!over && hand) return giveFloor(hand);
  if (tabled) return voteOpen(tabled);
  if (over) { if (G.round >= G.rounds) finishDebate(); else aiNext(); }
}
setInterval(autopilot, window.CR_PACE ? 200 : 1500);

/* ---- what the screens show ---- */
function aiStatusHTML() {
  if (!aiOn()) return "";
  if (brain.state === "loading") return '<div class="pinned"><span><strong>Getting the AI ready: ' + Math.round(brain.progress * 100) + "%.</strong> The first time takes a while. Keep this page open.</span></div>";
  if (brain.state === "error") return '<div class="notice bad"><span>' + esc(brain.error) + '</span><span class="row"><button type="button" data-act="ai-retry" data-k="ai-retry">Try again</button><button type="button" data-act="ai-light" data-k="ai-light">Use Light</button><button type="button" data-act="ai-drop" data-k="ai-drop">Chair it myself</button></span></div>';
  return "";
}
