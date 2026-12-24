/* What makes the room feel real: sounds made in the browser, breaking news, vote stamps, a room that reacts.
   Nothing is downloaded. Sound follows the Sound switch, and motion is skipped for people who ask their device for less of it. */
"use strict";

const calmMotion = matchMedia("(prefers-reduced-motion: reduce)");

/* ---- sound ---- */
const hall = { wet: null, hiss: null, air: null };
function hiss() {   /* two seconds of noise, the raw material for claps, paper and voices */
  if (hall.hiss) return hall.hiss;
  const b = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (hall.hiss = b);
}
function echo() {   /* the size of the room */
  if (hall.wet) return hall.wet;
  const n = Math.round(audio.sampleRate * 1.7), b = audio.createBuffer(2, n, audio.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
  const v = audio.createConvolver(), g = audio.createGain(); v.buffer = b; g.gain.value = 0.35; v.connect(g).connect(audio.destination);
  return (hall.wet = v);
}
function burst(at, len, freq, q, vol, type, to) {
  const t = audio.currentTime + at, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = hiss(); f.type = type || "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g); g.connect(audio.destination); g.connect(echo()); s.start(t, Math.random() * 1.5); s.stop(t + len + 0.02);
}
function note(at, len, freq, to, vol, type) {
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(audio.destination); g.connect(echo()); o.start(t); o.stop(t + len + 0.02);
}
const wood = (at) => { burst(at, 0.05, 1900, 0.8, 0.5); note(at, 0.2, 330, 150, 0.5); note(at, 0.11, 820, 460, 0.22, "triangle"); };
const clapping = (many, secs, vol) => { for (let i = 0; i < many; i++) { const at = Math.pow(Math.random(), 1.35) * secs; burst(at, 0.03 + Math.random() * 0.03, 1000 + Math.random() * 1500, 1.1, vol * (0.4 + Math.random() * 0.6) * (1 - 0.6 * at / secs)); } };
Object.assign(SOUNDS, {
  gavel: () => wood(0),
  vote: () => { wood(0); wood(0.34); },
  end: () => { wood(0); wood(0.34); wood(0.78); },
  news: () => { note(0, 1.5, 58, 40, 0.55); burst(0, 0.7, 300, 0.6, 0.3, "lowpass", 90); [0.12, 0.27, 0.42].forEach((t) => note(t, 0.12, 880, 876, 0.12, "triangle")); note(0.6, 0.9, 1174, 1168, 0.13, "triangle"); },
  alarm: () => { [0, 0.62, 1.24].forEach((t) => { note(t, 0.3, 620, 610, 0.13, "sawtooth"); note(t + 0.3, 0.3, 466, 460, 0.13, "sawtooth"); }); note(0, 1.8, 52, 38, 0.5); },
  paper: () => { burst(0, 0.16, 3600, 0.7, 0.16, "highpass"); burst(0.13, 0.24, 2700, 0.6, 0.13, "highpass"); note(0.36, 0.09, 150, 90, 0.3); },
  mic: () => { burst(0, 0.03, 1500, 2, 0.25); note(0.03, 0.12, 120, 88, 0.25); },
  clap: () => clapping(60, 1.7, 0.16),
  applause: () => clapping(210, 4.6, 0.2)
});

/* a low hum of air and far-off voices, quieter while somebody speaks */
function ambience(level) {
  if (!audio || audio.state !== "running") return;
  if (!hall.air) {
    if (!level) return;
    const out = audio.createGain(); out.gain.value = 0; out.connect(audio.destination); out.connect(echo());
    const voice = (freq, q, vol, speed) => {
      const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), lfo = audio.createOscillator(), depth = audio.createGain();
      s.buffer = hiss(); s.loop = true; s.playbackRate.value = 0.9 + Math.random() * 0.2; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; lfo.frequency.value = speed; depth.gain.value = vol * 0.8;
      lfo.connect(depth).connect(g.gain); s.connect(f).connect(g).connect(out); s.start(); lfo.start();
    };
    voice(110, 0.5, 0.5, 0.07); voice(360, 3, 0.35, 2.3); voice(520, 4, 0.3, 3.1); voice(760, 5, 0.16, 1.7);
    hall.air = out;
  }
  if (hall.level === level) return;
  hall.level = level; hall.air.gain.setTargetAtTime(level, audio.currentTime, 0.8);
}

/* ---- what fills the screen for a moment ---- */
let flashTimer = 0;
function clearFlash() { clearTimeout(flashTimer); const f = $("flash"); if (f) f.remove(); }
function breaking(tag, title, text) {
  clearFlash();
  if (calmMotion.matches || document.hidden) return;
  const el = document.createElement("div"); el.id = "flash"; el.setAttribute("aria-hidden", "true");   /* the same words are in the bulletin */
  el.innerHTML = '<span class="tagline">' + esc(tag) + "</span><h2>" + esc(title) + "</h2><p>" + esc(text) + "</p><small>Tap to continue</small>";
  el.addEventListener("click", clearFlash); document.body.appendChild(el);
  flashTimer = setTimeout(() => { el.classList.add("out"); flashTimer = setTimeout(clearFlash, 380); }, 4800);
}
addEventListener("keydown", (e) => { if (e.key === "Escape") clearFlash(); });
function stamp(word, under, bad) {
  const old = $("stamp"); if (old) old.remove();
  if (calmMotion.matches || document.hidden) return;
  const el = document.createElement("div"); el.id = "stamp"; el.className = bad ? "failed" : ""; el.setAttribute("aria-hidden", "true");
  el.innerHTML = esc(word) + "<span>" + esc(under) + "</span>"; document.body.appendChild(el); setTimeout(() => el.remove(), 2000);
}
function shake() { if (calmMotion.matches) return; const m = document.querySelector("main"); m.classList.remove("shake"); void m.offsetWidth; m.classList.add("shake"); setTimeout(() => m.classList.remove("shake"), 420); }
const buzz = (pattern) => { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* no motor */ } };
const redAlert = () => { if (stage3d.room && stage3d.room.alert) stage3d.room.alert(); };

/* ---- compares what is on screen with a moment ago, so the chair and every delegate feel the same event ---- */
let seen = null;
function effects() {
  const s = S(), live = !!s && s.status === "live";
  ambience(!soundOn || !s || document.hidden ? 0 : live ? (s.speaking ? 0.02 : 0.05) : s.status === "lobby" ? 0.035 : 0);
  if (!s) { seen = null; clearFlash(); return; }
  const twist = s.log ? s.log.filter((e) => e.kind === "twist").pop() : null;
  const now = { code: s.code, status: s.status, round: s.round, speaking: s.speaking ? s.speaking.seat : "", twist: twist ? twist.id : "", papers: s.directives.length, votes: Object.fromEntries(s.directives.map((d) => [d.id, d.status])) };
  if (!live) clearFlash();
  const was = seen; seen = now;
  if (!was || was.code !== now.code) return;
  if (live && now.round !== was.round) {
    const b = s.bulletins[s.bulletins.length - 1], first = (b.text.match(/^.*?[.!?](?=\s|$)/) || [b.text])[0];
    breaking("Breaking news. Round " + s.round, s.crisis.title, first); redAlert(); buzz([60, 60, 60]); return;
  }
  if (live && now.twist && now.twist !== was.twist) { play("alarm"); breaking("New development", "Twist.", twist.text); redAlert(); shake(); buzz([120, 60, 120]); return; }
  if (live && now.papers > was.papers) play("paper");
  if (live) for (const d of s.directives) {
    const before = was.votes[d.id];
    if (before === d.status || !before || (d.status !== "passed" && d.status !== "failed")) continue;
    const r = role === "chair" ? tally(d) : d.result, ok = d.status === "passed";
    stamp(ok ? "Passed" : "Failed", d.title + (r && r.yes + r.no ? ". " + r.yes + " for, " + r.no + " against" : ""), !ok); shake();
    if (role !== "chair") play("gavel");
    if (ok) setTimeout(() => play("clap"), 350);
  }
  if (live && now.speaking && now.speaking !== was.speaking) {
    setTimeout(() => play("mic"), 380);
    if (role === "delegate" && s.me === now.speaking) { ui.tab = ui.side = "floor"; toast("You have the floor."); buzz([200, 80, 200]); schedule(); }
  }
  if (now.status === "done" && was.status !== "done") play("applause");
}
