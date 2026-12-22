/* /dreamer/: the pause menu of a game that was never made. Behind it, a field of grass at night, drawn
   only in type: every blade is one character, and the character it is depends on which way the wind has it leaning.
   Two parts: the field (a canvas, nothing to do with the page's content) and the menu (the page's own buttons and
   sections, moved through with arrows, a pointer or a finger). */
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ───────── the menu ─────────
   Three columns deep: the commands, a section's own list, and the text of what is picked. With a keyboard the mouse
   does nothing at all, as on the machine this is borrowed from; on a phone or a tablet everything is tapped. */
const touch = matchMedia("(pointer: coarse)").matches;
let setScene = () => {};                                 // the field fills this in, further down
const body = document.body, cmds = $$("#cmd button"), say = $("#say"), pane = $("#pane");
const moreUp = $("#more-up"), moreDown = $("#more-down"), crumbs = $("#crumbs");
const state = { col: "cmd", cmd: 0, list: { quit: 1 } };   // on the way out the hand starts on No
const secOf = (i) => { const id = cmds[i].dataset.sec; return id ? document.getElementById(id) : null; };
const entries = (sec) => (sec ? $$(".list button", sec) : []);
const reader = (sec) => (sec ? $(".detail", sec) || sec : null);          // the part of a section that scrolls

/* ── sound: all of it made here. Effects are a few oscillators each; the music is a short loop played by a scheduler ── */
const audio = { ctx: null, sfx: false, music: false, bus: null, fx: null, timer: 0, step: 0, next: 0 };
const store = (k, v, session) => { try { const s = session ? sessionStorage : localStorage; if (v === undefined) return s.getItem(k); s.setItem(k, v); } catch {} return null; };
function ctx() {
  if (!audio.ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    audio.ctx = new C();
    /* a hall, made from nothing: three seconds of noise dying away is what a large room does to a click */
    const c = audio.ctx, len = Math.floor(c.sampleRate * 3.2), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let n = 0; n < len; n++) { const k = n / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.4 * k); d[n] = lp * Math.pow(1 - k, 2.6) * (n < 400 ? n / 400 : 1); } }
    const hall = c.createConvolver(), wet = c.createGain(), bus = c.createGain(), fx = c.createGain();
    hall.buffer = ir;
    wet.gain.value = 0.55;
    hall.connect(wet).connect(c.destination);
    bus.gain.value = 0;                                  // music: dry to the speakers, and a good share into the hall
    bus.connect(c.destination);
    bus.connect(hall);
    fx.gain.value = 1;                                   // effects: the same hall, so they belong to the same room
    fx.connect(c.destination);
    const send = c.createGain();
    send.gain.value = 0.2;                               // only a trace of the hall on them
    fx.connect(send).connect(hall);
    audio.bus = bus;
    audio.fx = fx;
  }
  if (audio.ctx.state === "suspended") audio.ctx.resume();
  return audio.ctx;
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
/* a plucked string: the note, its octave and its twelfth, each dying faster than the one below it, with a tick of
   noise where the finger lets go */
function pluck(c, out, m, at, vol, long = 1) {
  const f = hz(m);
  for (const [mult, g, dec] of [[1, 1, 1.5], [2, 0.42, 0.9], [3, 0.16, 0.5], [4.01, 0.06, 0.3]]) {
    const o = c.createOscillator(), a = c.createGain();
    o.type = mult === 1 ? "triangle" : "sine";
    o.frequency.value = f * mult;
    a.gain.setValueAtTime(0.0001, at);
    a.gain.exponentialRampToValueAtTime(vol * g, at + 0.004);
    a.gain.exponentialRampToValueAtTime(0.0001, at + dec * long);
    o.connect(a).connect(out);
    o.start(at);
    o.stop(at + dec * long + 0.05);
  }
}
/* a small bell: partials that are not quite in tune with each other, which is what makes metal sound like metal */
function bell(c, out, f, at, vol, len = 0.9) {
  for (const [mult, g, dec] of [[1, 1, 1], [2.76, 0.5, 0.55], [5.4, 0.28, 0.3], [8.93, 0.12, 0.16]]) {
    if (f * mult > 15000) continue;                      // above what anyone hears, and above what the machine allows
    const o = c.createOscillator(), a = c.createGain();
    o.type = "sine";
    o.frequency.value = f * mult;
    a.gain.setValueAtTime(0.0001, at);
    a.gain.exponentialRampToValueAtTime(vol * g, at + 0.003);
    a.gain.exponentialRampToValueAtTime(0.0001, at + len * dec);
    o.connect(a).connect(out);
    o.start(at);
    o.stop(at + len * dec + 0.05);
  }
}
function tick(c, out, at, vol, f = 5200) {
  const n = c.createBufferSource(), b = c.createBuffer(1, 600, c.sampleRate), d = b.getChannelData(0), bp = c.createBiquadFilter(), a = c.createGain();
  for (let i = 0; i < 600; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 90);
  n.buffer = b;
  bp.type = "bandpass";
  bp.frequency.value = f;
  bp.Q.value = 2;
  a.gain.value = vol;
  n.connect(bp).connect(a).connect(out);
  n.start(at);
}
function blip(c, out, f0, f1, at, len, vol) {
  const o = c.createOscillator(), a = c.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(f0, at);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + len);
  a.gain.setValueAtTime(0.0001, at);
  a.gain.exponentialRampToValueAtTime(vol, at + 0.004);
  a.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(a).connect(out);
  o.start(at);
  o.stop(at + len + 0.02);
}
function sfx(kind) {
  if (!audio.sfx) return;
  const c = ctx();
  if (!c) return;
  const t = c.currentTime, out = audio.fx;
  /* glass and small bells, but short and quiet: a menu is passed through, nothing in it is an ending.
     No sound here climbs; the two-note one stays almost level. */
  if (kind === "move") { tick(c, out, t, 0.12); bell(c, out, 2093, t, 0.016, 0.14); }
  else if (kind === "pick") { tick(c, out, t, 0.1, 4600); bell(c, out, 1568, t, 0.028, 0.26); }
  else if (kind === "use") { tick(c, out, t, 0.1, 4600); bell(c, out, 1568, t, 0.028, 0.24); bell(c, out, 1760, t + 0.06, 0.024, 0.3); }
  else if (kind === "back") bell(c, out, 1175, t, 0.026, 0.22);
  else if (kind === "edge") { const o = c.createOscillator(), a = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(196, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.09); a.gain.setValueAtTime(0.04, t); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.11); o.connect(a).connect(out); o.start(t); o.stop(t + 0.13); }
}
/* the music, written for this page: a harp turning over one chord to the bar, low strings under it, and after the
   first time round a slow tune on something like a flute. Eight bars in D, 66 beats a minute, then again. */
const BARS = [
  { harp: [50, 57, 62, 64, 66, 69, 74, 76], pad: [50, 57, 66], tune: [[0, 78, 8], [8, 81, 4], [12, 76, 4]] },
  { harp: [47, 54, 59, 62, 66, 69, 71, 74], pad: [47, 54, 62], tune: [[0, 74, 12], [12, 78, 4]] },
  { harp: [43, 50, 55, 59, 62, 66, 67, 71], pad: [43, 50, 59], tune: [[0, 71, 8], [8, 74, 8]] },
  { harp: [45, 52, 57, 61, 64, 66, 69, 73], pad: [45, 52, 61], tune: [[0, 73, 14]] },
  { harp: [42, 49, 54, 57, 61, 64, 66, 69], pad: [42, 49, 57], tune: [[0, 81, 8], [8, 78, 8]] },
  { harp: [43, 50, 55, 59, 62, 66, 67, 71], pad: [43, 50, 59], tune: [[0, 79, 8], [8, 83, 4], [12, 81, 4]] },
  { harp: [40, 47, 52, 55, 59, 62, 66, 67], pad: [40, 47, 55], tune: [[0, 79, 8], [8, 76, 8]] },
  { harp: [45, 52, 57, 62, 64, 69, 73, 76], pad: [45, 52, 61], tune: [[0, 76, 10], [10, 74, 6]] },
];
const ROLL = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 4, 5, 3, 2];       // the harp's figure: up the chord, part of the way back, and round
const SIXTEENTH = 60 / 66 / 4;
function schedule() {
  const c = audio.ctx;
  while (audio.next < c.currentTime + 0.3) {
    const pass = Math.floor(audio.step / 128), bar = BARS[Math.floor(audio.step / 16) % 8], s = audio.step % 16;
    /* nobody plays a harp like a clock: each note is a hair early or late, and the first of each beat is fuller */
    const at = audio.next + (Math.random() - 0.5) * 0.012;
    pluck(c, audio.bus, bar.harp[ROLL[s]], at, s % 4 === 0 ? 0.085 : 0.055, s === 0 ? 1.4 : 1);
    if (s === 0) {
      pluck(c, audio.bus, bar.harp[0] - 12, at, 0.12, 2.2);
      for (const m of bar.pad) for (const dt of [-5, 5]) {
        const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
        o.type = "sawtooth";
        o.frequency.value = hz(m);
        o.detune.value = dt;
        f.type = "lowpass";
        f.frequency.value = 620;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.012, at + SIXTEENTH * 7);
        g.gain.linearRampToValueAtTime(0.0001, at + SIXTEENTH * 17);
        o.connect(f).connect(g).connect(audio.bus);
        o.start(at);
        o.stop(at + SIXTEENTH * 17.5);
      }
    }
    if (pass % 2 === 1) for (const [when, m, len] of bar.tune) if (when === s) {
      /* the flute: a pure tone with a little breath of vibrato that comes in after the note has started */
      const o = c.createOscillator(), o2 = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = c.createGain(), g2 = c.createGain(), dur = SIXTEENTH * len;
      o.type = "sine";
      o2.type = "triangle";
      o.frequency.value = o2.frequency.value = hz(m);
      v.frequency.value = 5.2;
      vg.gain.setValueAtTime(0, at);
      vg.gain.linearRampToValueAtTime(hz(m) * 0.006, at + Math.min(0.5, dur * 0.6));
      v.connect(vg);
      vg.connect(o.frequency);
      vg.connect(o2.frequency);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.07, at + 0.09);
      g.gain.setValueAtTime(0.07, at + dur * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, at + dur * 1.05);
      g2.gain.value = 0.22;
      o.connect(g);
      o2.connect(g2).connect(g);
      g.connect(audio.bus);
      for (const n of [o, o2, v]) { n.start(at); n.stop(at + dur * 1.1); }
    }
    audio.next += SIXTEENTH;
    audio.step++;
  }
}
function setMusic(on) {
  audio.music = on;
  const c = on ? ctx() : audio.ctx;
  clearInterval(audio.timer);
  if (!c) return;
  audio.bus.gain.cancelScheduledValues(c.currentTime);
  audio.bus.gain.setTargetAtTime(on ? 0.8 : 0, c.currentTime, on ? 0.6 : 0.15);
  if (on) { audio.next = c.currentTime + 0.1; audio.step = 0; audio.timer = setInterval(schedule, 70); schedule(); }
}
const switches = { sfx: $("#sfx"), music: $("#music") };
function setSwitch(k, on, quiet) {
  if (k === "sfx") audio.sfx = on; else setMusic(on);
  switches[k].toggleAttribute("data-checked", on);
  switches[k].toggleAttribute("data-unchecked", !on);
  switches[k].setAttribute("aria-pressed", String(on));
  store("menu-" + k, on ? "on" : "off");
  if (!quiet && on && k === "sfx") sfx("use");
}
for (const k of ["sfx", "music"]) switches[k].addEventListener("click", () => setSwitch(k, !audio[k]));
/* a choice made on an earlier visit comes back, but a browser will not play a note before the first key or tap */
const wanted = { sfx: store("menu-sfx") === "on", music: store("menu-music") === "on" };
if (wanted.sfx) setSwitch("sfx", true, true);
if (wanted.music) { const go = (e) => { removeEventListener("keydown", go); removeEventListener("pointerup", go); if (!audio.music && !(e.target.closest && e.target.closest("#music")) && e.key !== "m" && e.key !== "M") setSwitch("music", true, true); }; addEventListener("keydown", go); addEventListener("pointerup", go); }
document.addEventListener("visibilitychange", () => { if (audio.ctx && audio.music) { if (document.hidden) { clearInterval(audio.timer); audio.ctx.suspend(); } else { audio.ctx.resume(); audio.next = audio.ctx.currentTime + 0.08; audio.timer = setInterval(schedule, 70); } } });

/* the line at the bottom types itself out, as those lines did */
let typing = 0;
function tell(text) {
  clearInterval(typing);
  if (calm || !text) { say.textContent = text || ""; return; }
  let n = 0;
  say.textContent = "";
  typing = setInterval(() => { n += 2; say.textContent = text.slice(0, n); if (n >= text.length) clearInterval(typing); }, 16);
}

/* the two arrows beside the text: there only while the keys are reading it, and only the way there is more */
const strip = $(".strip"), wayUp = $("#way-up"), wayDn = $("#way-dn");
function arrows() {
  const sec = secOf(state.cmd), r = reader(sec);
  /* the strip with the keys is only there when what is open is longer than its window. It is measured with the strip
     away, so that the strip's own height can never be the reason it appears */
  strip.hidden = true;
  const long = !touch && !!r && r.scrollHeight > r.clientHeight + 2;
  strip.hidden = !long;
  if (long) { wayUp.classList.toggle("on", r.scrollTop > 2); wayDn.classList.toggle("on", r.scrollTop + r.clientHeight < r.scrollHeight - 2); }
  const on = state.col === "detail" && r && !touch;
  moreUp.hidden = !(on && r.scrollTop > 2);
  moreDown.hidden = !(on && r.scrollTop + r.clientHeight < r.scrollHeight - 2);
  if (!on) return;
  const a = r.getBoundingClientRect(), p = pane.getBoundingClientRect();
  moreUp.style.left = moreDown.style.left = a.left - p.left - 12 + "px";
  moreUp.style.top = a.top - p.top + 2 + "px";
  moreDown.style.top = a.bottom - p.top - 16 + "px";
}

function render(spoken = true) {
  const sec = secOf(state.cmd), list = entries(sec);
  /* the library draws its hand on [data-highlighted] (live, bobbing) and on [data-selected] (still) */
  const mark = (b, on, live) => { b.setAttribute("aria-current", String(on)); b.toggleAttribute("data-selected", on); b.toggleAttribute("data-highlighted", on && live); };
  cmds.forEach((b, i) => mark(b, i === state.cmd, state.col === "cmd"));
  /* a command with nothing to show (quit) leaves the last section on screen */
  if (sec) $$(".sec").forEach((s) => s.classList.toggle("on", s === sec));
  const at = sec ? state.list[sec.id] ?? 0 : 0;
  list.forEach((b, i) => mark(b, i === at, state.col === "list"));
  if (list.length && list[at].dataset.for) $$(".detail article", sec).forEach((a) => a.classList.toggle("on", a.id === list[at].dataset.for));
  /* in the text, the hand moves to the one thing there is to use */
  $$(".go").forEach((a) => a.toggleAttribute("data-highlighted", state.col === "detail" && a.closest(".sec") === sec && (a.closest("article")?.classList.contains("on") ?? true)));
  body.dataset.col = state.col;
  /* the trail in the title window: the name, the section, and the entry once the hand is inside one */
  const trail = ["DELIRIUM", cmds[state.cmd].textContent.trim()];
  if (state.col !== "cmd" && list.length && list[at].dataset.for) trail.push(list[at].firstChild.textContent.trim());
  crumbs.replaceChildren(...trail.flatMap((name, i) => {
    const li = document.createElement("li"), sp = document.createElement("span");
    li.className = "mako-breadcrumb-item";
    sp.className = i === trail.length - 1 && i > 0 ? "mako-breadcrumb-page" : "mako-breadcrumb-link";
    sp.textContent = name;
    if (i > 0) { const sep = document.createElement("span"); sep.className = "mako-breadcrumb-sep"; sep.setAttribute("aria-hidden", "true"); sep.textContent = ">"; li.append(sep); }
    li.append(sp);
    return [li];
  }));
  setScene(cmds[state.cmd].dataset.sec || "quit", at, list.length);
  if (sec) navAt.textContent = cmds[state.cmd].textContent.trim();
  const here = state.col === "cmd" ? cmds[state.cmd] : list[at] || cmds[state.cmd];
  if (spoken) tell(state.col === "detail" ? ($(".sec.on .go[data-highlighted]") ? "Up and down to read. Enter opens it." : "Up and down to read.") : here.dataset.help);
  if (state.col !== "detail") here.scrollIntoView({ block: "nearest" });
  arrows();
}

const canRead = (sec) => { const r = reader(sec); return !!r && (r.scrollHeight > r.clientHeight + 2 || !!$(".go", r)); };
function move(d) {
  const sec = secOf(state.cmd);
  if (state.col === "cmd") state.cmd = (state.cmd + d + cmds.length) % cmds.length;
  else if (state.col === "list") { const n = entries(sec).length; state.list[sec.id] = ((state.list[sec.id] ?? 0) + d + n) % n; reader(sec).scrollTop = 0; }
  else {
    const r = reader(sec), before = r.scrollTop;
    r.scrollBy({ top: d * 64, behavior: calm ? "auto" : "smooth" });
    setTimeout(arrows, 220);
    if ((d < 0 && before <= 0) || (d > 0 && before + r.clientHeight >= r.scrollHeight - 2)) { sfx("edge"); return; }
  }
  sfx("move");
  render(state.col !== "detail");
}
function follow(a) { if (a) { sfx("use"); a.click(); } }
function pick() {
  const b = cmds[state.cmd], sec = secOf(state.cmd), list = entries(sec);
  if (state.col === "cmd") {
    if (b.dataset.href) { sfx("use"); setTimeout(() => { location.href = b.dataset.href; }, audio.sfx ? 180 : 0); return; }
    if (list.length) state.col = "list";
    else if (canRead(sec)) state.col = "detail";
    else { sfx("edge"); return; }
  } else if (state.col === "list") {
    const e = list[state.list[sec.id] ?? 0];
    if (e.dataset.act) { follow(document.getElementById(e.dataset.act)); return; }
    if ("back" in e.dataset) { stay(); return; }
    if (!canRead(sec)) { sfx("edge"); return; }
    state.col = "detail";
  } else { const a = $(".sec.on .go[data-highlighted]"); if (a) follow(a); else sfx("edge"); return; }
  sfx("pick");
  render();
}
/* No: back to the top of the menu, and the hand returns to No for next time */
function stay() { state.col = "cmd"; state.cmd = 0; state.list.quit = 1; sfx("back"); render(); }
function back() {
  if (state.col === "cmd") { sfx("edge"); return; }
  state.col = state.col === "detail" && entries(secOf(state.cmd)).length ? "list" : "cmd";
  sfx("back");
  render();
}

/* the title card. Shown once per visit to the site: the field, the stone and the name. Any key, click or tap opens
   the menu, window after window. That first press is also what lets a browser play sound. */
const titleEl = $("#title");
let titled = !store("menu-seen-session", undefined, true);
if (titled) { titleEl.hidden = false; body.classList.add("titled"); }
function begin(e) {
  if (!titled) return;
  if (e.type === "keydown" && (e.metaKey || e.ctrlKey || e.altKey || e.key === "Tab")) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  titled = false;
  store("menu-seen-session", "1", true);
  titleEl.hidden = true;
  body.classList.add("boot");
  body.classList.remove("titled");
  if (wanted.music && !audio.music) setSwitch("music", true, true);
  sfx("use");
  setTimeout(() => { body.classList.remove("boot"); arrows(); }, 900);
  render();
}
addEventListener("keydown", begin, true);
addEventListener("pointerup", begin, true);
/* a mouse lying still must not steal the hand when the list scrolls or changes under it: hovering only counts
   after the mouse has really moved since the last key press, and on a command only after it has rested a moment */
let mouseMoved = false, hoverTimer = 0;
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) mouseMoved = true; });
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  mouseMoved = false;
  clearTimeout(hoverTimer);
  /* a control that has the focus is pressed by the browser itself; the arrows take the hand back from it */
  const held = document.activeElement !== body && document.activeElement?.closest("button, a");
  if (held && (e.key === "Enter" || e.key === " ")) return;
  if (held && e.key.startsWith("Arrow")) held.blur();
  const k = e.key, choosing = state.col === "list" && secOf(state.cmd)?.classList.contains("choice");
  /* two answers side by side: left and right choose between them, and nothing wraps round */
  if (choosing && (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown")) {
    const to = k === "ArrowLeft" || k === "ArrowUp" ? 0 : 1;
    if (state.list.quit !== to) { state.list.quit = to; sfx("move"); render(); } else sfx("edge");
  }
  else if (k === "ArrowDown") move(1);
  else if (k === "ArrowUp") move(-1);
  else if (k === "ArrowRight" || k === "Enter" || k === " ") pick();
  else if (k === "ArrowLeft" || k === "Escape" || k === "Backspace") back();
  else if (k === "s" || k === "S") setSwitch("sfx", !audio.sfx);
  else if (k === "m" || k === "M") setSwitch("music", !audio.music);
  else return;
  e.preventDefault();
});
const nav = $("#nav"), navAt = $("#nav-at"), cmdBox = $("#cmd");
const openNav = (on) => { cmdBox.classList.toggle("open", on); nav.toggleAttribute("data-open", on); nav.setAttribute("aria-expanded", String(on)); };
if (touch) {
  nav.addEventListener("click", () => { openNav(!cmdBox.classList.contains("open")); sfx("pick"); });
  addEventListener("pointerdown", (e) => { if (!e.target.closest("#cmd, #nav")) openNav(false); });
}
/* Tab moves the hand too, so that there is only ever one */
addEventListener("focusin", (e) => {
  const b = e.target;
  if (!b.matches(":focus-visible")) return;
  const i = cmds.indexOf(b), sec = b.closest(".sec"), n = sec ? entries(sec).indexOf(b) : -1;
  if (i >= 0) { state.col = "cmd"; state.cmd = i; render(); }
  else if (n >= 0) { atEntry(sec, n); render(); }
});
const atEntry = (sec, i) => { state.col = "list"; state.cmd = cmds.findIndex((c) => c.dataset.sec === sec.id); state.list[sec.id] = i; };
cmds.forEach((b, i) => {
  /* a mouse resting on a command moves the hand there; a finger taps */
  b.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" || !mouseMoved || (state.col === "cmd" && state.cmd === i)) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => { if (!mouseMoved) return; state.col = "cmd"; state.cmd = i; sfx("move"); render(); }, 130);
  });
  b.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
  b.addEventListener("click", () => {
    state.col = "cmd"; state.cmd = i; openNav(false);
    if (b.dataset.href) { pick(); return; }
    render(false);
    if (touch) { sfx("pick"); if (entries(secOf(i)).length) state.col = "list"; render(false); } else pick();
  });
});
$$(".sec").forEach((sec) => entries(sec).forEach((b, i) => {
  b.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse" || !mouseMoved || (state.col === "list" && state.cmd === cmds.findIndex((c) => c.dataset.sec === sec.id) && state.list[sec.id] === i)) return; atEntry(sec, i); sfx("move"); render(); });
  b.addEventListener("click", () => {
    atEntry(sec, i);
    if (b.dataset.act) { follow(document.getElementById(b.dataset.act)); return; }
    if ("back" in b.dataset) { stay(); return; }
    if (touch) { sfx("pick"); render(); } else { render(false); pick(); }
  });
}));
/* under a finger on a narrow screen, a section with a list becomes an accordion: each name opens its own text */
if (touch && (innerWidth <= 760 || innerHeight <= 480)) $$(".sec.split").forEach((sec) => {
  const acc = document.createElement("div"), list = entries(sec);
  acc.className = "mako-accordion";
  const open = (i) => { $$(".mako-accordion-trigger", acc).forEach((t, k) => { const on = k === i; t.toggleAttribute("data-open", on); t.setAttribute("aria-expanded", String(on)); t.parentElement.nextElementSibling.hidden = !on; }); };
  list.forEach((b, i) => {
    const item = document.createElement("div"), head = document.createElement("h3"), trig = document.createElement("button"), panel = document.createElement("div"), caret = document.createElement("span");
    item.className = "mako-accordion-item";
    head.className = "mako-accordion-header";
    trig.type = "button";
    trig.className = "mako-accordion-trigger";
    caret.className = "mako-accordion-caret";
    caret.textContent = ">";
    trig.append(caret, ...[...b.childNodes].map((n) => n.cloneNode(true)));
    panel.className = "mako-accordion-panel";
    panel.append(document.getElementById(b.dataset.for));
    head.append(trig);
    item.append(head, panel);
    acc.append(item);
    trig.addEventListener("click", () => { const was = trig.hasAttribute("data-open"); open(was ? -1 : i); atEntry(sec, i); sfx("pick"); render(false); if (!was) item.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }); });
  });
  sec.classList.add("acc");
  sec.append(acc);
  open(0);
});
/* the wheel reads whatever text is open, wherever the pointer is */
addEventListener("wheel", (e) => { if (e.target.closest && e.target.closest(".detail, .sec, #cmd")) return; const r = reader(secOf(state.cmd)); if (r) { r.scrollTop += e.deltaY; arrows(); } }, { passive: true });
$$(".detail, .sec").forEach((r) => r.addEventListener("scroll", arrows, { passive: true }));
addEventListener("resize", arrows);
render();

/* the clock counts this visit; the level is years since the first job */
const t0 = performance.now(), clock = $("#clock");
$("#lv").textContent = $("#lv2").textContent = String(new Date().getFullYear() - 2018);
setInterval(() => { const s = Math.floor((performance.now() - t0) / 1000), p = (n) => String(n).padStart(2, "0"); clock.textContent = `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; }, 1000);

/* ───────── the emblem ─────────
   In the frame where a face would go: a cut stone, turning, the way a machine of that year drew an object: few
   pixels, few colours, and a checker of two colours wherever it wanted a third. Nothing is stored. Each pixel is a
   ray sent at a shape given by a formula; the facet it lands on, and how that facet faces the lamp, pick its blue. */
const sg = $("#sigil"), sx = sg.getContext("2d");
const SW = 96, SHT = 84;
sg.width = SW;
sg.height = SHT;
const simg = sx.createImageData(SW, SHT);
const INKS = ["#070a2c", "#101a6e", "#1b34b4", "#2a5ce6", "#38a8ee", "#7cf4ff", "#e8fdff"].map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function sigilSize() {}
function stone(x, y, z, ca, sa, cb, sb) {
  /* turn about the upright axis, lean a little, then: a long eight-sided bipyramid with its girdle cut flat */
  let X = x * ca - z * sa, Z = x * sa + z * ca, Y = y * cb - Z * sb;
  Z = y * sb + Z * cb;
  const ax = Math.abs(X), az = Math.abs(Z), ay = Math.abs(Y);
  const body = (Math.max(ax, az) * 0.92 + Math.min(ax, az) * 0.38) * 0.86 + ay * 0.5 - 0.56;
  return Math.max(body, Math.max(ax, az) - 0.47);
}
function drawSigil(t) {
  const a = t * 0.6, ca = Math.cos(a), sa = Math.sin(a), b = 0.34 + Math.sin(t * 0.4) * 0.05, cb = Math.cos(b), sb = Math.sin(b);
  const bob = Math.sin(t * 1.2) * 0.05, d = simg.data, depth = new Float32Array(SW * SHT), lumA = new Float32Array(SW * SHT);
  let glints = [];
  for (let py = 0; py < SHT; py++) for (let px = 0; px < SW; px++) {
    const u = ((px + 0.5) / SW * 2 - 1) * 1.14, v = (1 - (py + 0.5) / SHT * 2) * 1.0 + 0.08 - bob, k = py * SW + px;
    let z = -1.7, hit = false;
    for (let i = 0; i < 26; i++) { const dd = stone(u, v, z, ca, sa, cb, sb); if (dd < 0.003) { hit = true; break; } z += dd * 0.92; if (z > 1.7) break; }
    if (!hit) {
      /* under it, the shadow it throws on nothing in particular; around it, a little of its own light */
      const sh = Math.hypot(u / 0.62, (v + bob + 0.93) / 0.1), halo = Math.max(0, 1 - Math.hypot(u, v) / 1.05);
      lumA[k] = sh < 1 ? -1 : halo * halo * 0.2;
      depth[k] = 9;
      continue;
    }
    const e = 0.006, d0 = stone(u, v, z, ca, sa, cb, sb);
    let nx = stone(u + e, v, z, ca, sa, cb, sb) - d0, ny = stone(u, v + e, z, ca, sa, cb, sb) - d0, nz = stone(u, v, z + e, ca, sa, cb, sb) - d0;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const diff = Math.max(0, nx * -0.5 + ny * 0.62 + nz * -0.6), rim = Math.pow(1 - Math.max(0, -nz), 3);
    const spec = Math.pow(Math.max(0, (nx * -0.5 + ny * 0.62 + nz * -1.6) / 1.79), 40);
    /* a cut stone is darker at the bottom, and the light inside it shifts as it turns */
    const inner = 0.07 * Math.sin((u * ca + z * sa) * 9 + t * 1.3);
    lumA[k] = Math.min(1, 0.13 + diff * 0.66 + rim * 0.16 + spec * 1.1 + inner + v * 0.07);
    depth[k] = z;
    if (spec > 0.75) glints.push([px, py, spec]);
  }
  for (let py = 0; py < SHT; py++) for (let px = 0; px < SW; px++) {
    const k = py * SW + px, o = k * 4, l = lumA[k];
    let c;
    if (depth[k] === 9) {
      /* an outline one pixel wide, as a hand-drawn sprite would have */
      const edge = (px > 0 && depth[k - 1] < 9) || (px < SW - 1 && depth[k + 1] < 9) || (py > 0 && depth[k - SW] < 9) || (py < SHT - 1 && depth[k + SW] < 9);
      if (edge) c = [2, 3, 16];
      else if (l < 0) c = (px + py) & 1 ? [3, 4, 20] : [8, 12, 52];
      else { const q = l * 3.2, lv = Math.floor(q) + (q - Math.floor(q) > (BAYER[(py & 3) * 4 + (px & 3)] + 0.5) / 16 ? 1 : 0); c = lv <= 0 ? null : INKS[Math.min(2, lv)]; }
    } else { const q = l * (INKS.length - 1), lv = Math.floor(q) + (q - Math.floor(q) > (BAYER[(py & 3) * 4 + (px & 3)] + 0.5) / 16 ? 1 : 0); c = INKS[Math.max(0, Math.min(INKS.length - 1, lv))]; }
    if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } else d[o + 3] = 0;
  }
  sx.putImageData(simg, 0, 0);
  /* where the lamp is caught square on: a four-point glint, for as long as that facet faces it */
  if (glints.length) {
    const [gx, gy] = glints.reduce((m, q) => (q[2] > m[2] ? q : m));
    sx.fillStyle = "#ffffff";
    const r = 3 + Math.round(Math.sin(t * 9) * 1);
    sx.fillRect(gx - r, gy, r * 2 + 1, 1);
    sx.fillRect(gx, gy - r, 1, r * 2 + 1);
    sx.fillRect(gx - 1, gy - 1, 3, 3);
  }
}

/* ───────── the field ─────────
   A meadow at night, in type. It is also the menu's stage: each section changes what is out there. Status has the
   moon to itself. Quests lights a row of lanterns down a path, one for each job. Items sets five lights adrift.
   Skills draws a constellation. Journal has a fire. Contact has a beacon turning. Credits has the northern lights,
   and over Quit the day starts to come up. Every one of these is a weight between 0 and 1 that eases in and out. */
const cv = $("#field"), g = cv.getContext("2d");
const fract = (x) => x - Math.floor(x);
const hash = (a, b = 0) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const noise = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, s) * (1 - u) + hash(i + 1, s) * u; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
/* a colour between two others. Either may be "#rrggbb" or the "rgb(r,g,b)" this returns, so mixes can be mixed again */
const rgbOf = (h) => (h[0] === "#" ? [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)) : h.slice(4, -1).split(",").map(Number));
/* Colours come out in steps of 8. Every character is cached once per colour (see glyph), so a colour that changed
   smoothly with time made a new cached picture for every cell on every frame, without end. */
const mixHex = (a, b, t) => { const p = rgbOf(a), q = rgbOf(b); return `rgb(${[0, 1, 2].map((i) => Math.min(255, Math.round(lerp(p[i], q[i], clamp(t)) / 8) * 8)).join(",")})`; };

const BLADES = ["\\", "(", "|", ")", "/"];              // leaning hard left … upright … hard right
const TUFTS = [",", "'", "`", "\"", "v", "w", "y"];      // short things that do not lean
const SHADES = 9, ramp = (a, b, p = 1.1) => Array.from({ length: SHADES }, (_, i) => mixHex(a, b, Math.pow(i / (SHADES - 1), p)));
const GRASS = ramp("#1a3027", "#d6e8a2"), WARM = ramp("#3a2a14", "#ffd98a", 0.9), COOL = ramp("#14283a", "#a8f0ff", 0.9), DAY = ramp("#2a3a26", "#f1e6b0", 0.9);
let W = 0, H = 0, dpr = 1, cw = 8, ch = 14, cols = 0, rows = 0, top = 0, atlas = new Map(), flies = [], fx = 0;

/* which weights each section asks for; anything not named goes to 0. The moon has two places only: large and
   lower for Status, and up in the top right corner for everything else, where it stays */
const SCENES = {
  status: { moon: 1, stone: 1, wind: 0.8, mx: 0.8, my: 0.3, ms: 1.25 }, quests: { lanterns: 1, moon: 0.5, wind: 1, mx: 0.955, my: 0.16, ms: 0.7 },
  items: { wisps: 1, moon: 0.45, wind: 0.7, mx: 0.955, my: 0.16, ms: 0.7 }, skills: { stars: 1, moon: 0.4, wind: 0.6, mx: 0.955, my: 0.16, ms: 0.7 },
  journal: { fire: 1, moon: 0.5, wind: 0.45, mx: 0.955, my: 0.16, ms: 0.7 }, contact: { beacon: 1, moon: 0.4, wind: 1.35, mx: 0.955, my: 0.16, ms: 0.7 },
  credits: { aurora: 1, moon: 0.35, wind: 0.75, mx: 0.955, my: 0.16, ms: 0.7 }, quit: { gate: 1, moon: 0.45, wind: 0.5, mx: 0.955, my: 0.16, ms: 0.7 },
};
const KEYS = ["moon", "lanterns", "wisps", "stars", "fire", "beacon", "aurora", "dawn", "gate", "stone", "wind", "mx", "my", "ms"];
const wt = Object.fromEntries(KEYS.map((k) => [k, SCENES.status[k] || 0]));
const stage = { id: "status", idx: 0, n: 0, tPrev: 0, windT: 0 };
let titleW = titled ? 1 : 0, fxWant = 0;                 // 1 while the title card is up
/* the menu calls this whenever the cursor lands somewhere new */
setScene = (id, idx, n) => { stage.id = SCENES[id] ? id : "quit"; stage.idx = idx; stage.n = n; if (calm) { titleW = titled ? 1 : 0; fx = titled ? W * 0.5 : fxWant; for (const k of KEYS) wt[k] = SCENES[stage.id][k] || 0; draw(0); } };

/* each character in each colour is drawn once and stamped from then on: far cheaper than setting type 20,000 times a frame */
function glyph(c, color) {
  const key = c + color;
  let s = atlas.get(key);
  if (!s) {
    if (atlas.size > 6000) atlas.clear();                // a ceiling, whatever else goes wrong
    s = document.createElement("canvas");
    s.width = Math.ceil(cw * dpr);
    s.height = Math.ceil(ch * dpr);
    const x = s.getContext("2d");
    x.scale(dpr, dpr);
    x.font = `${ch - 1}px ui-monospace, Menlo, Consolas, monospace`;
    x.textBaseline = "top";
    x.fillStyle = color;
    x.fillText(c, 0, 0);
    atlas.set(key, s);
  }
  return s;
}
const put = (c, color, col, y) => g.drawImage(glyph(c, color), Math.round(col * cw * dpr), Math.round(y * dpr));
const glow = (x, y, r, color, a) => { if (a <= 0.004) return; const gr = g.createRadialGradient(x * dpr, y * dpr, 0, x * dpr, y * dpr, r * dpr); gr.addColorStop(0, color); gr.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = Math.min(1, a); g.fillStyle = gr; g.fillRect((x - r) * dpr, (y - r) * dpr, r * 2 * dpr, r * 2 * dpr); g.globalAlpha = 1; };

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  /* the canvas's own box, which on a phone is the tallest the screen gets, not what is showing this instant */
  const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
  if (w === W && h === H && atlas.size) return;          // a phone's bars sliding in and out change nothing here
  W = w;
  H = h;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  ch = W < 760 ? 9 : 10;                                 // small type, so there is a great deal of grass
  g.font = `${ch - 1}px ui-monospace, Menlo, Consolas, monospace`;
  cw = g.measureText("M").width || ch * 0.6;
  cols = Math.ceil(W / cw) + 1;
  top = Math.round(H * 0.54);                            // where the grass begins
  rows = Math.ceil((H - top) / ch) + 1;
  /* where things happen: the open side of the screen, to the right of the menu when there is one */
  fxWant = W >= 1100 ? W * 0.79 : W * 0.5;
  if (!fx) fx = titled ? W * 0.5 : fxWant;
  atlas = new Map();
  flies = Array.from({ length: Math.round(cols / 9) }, (_, i) => ({ x: hash(i, 1) * cols, y: hash(i, 2), p: hash(i, 3) * 6.28, s: 0.3 + hash(i, 4) * 0.7 }));
  if (calm) draw(0);
}

/* the shape Skills draws in the sky: eight stars, one for each row of the table, and the lines between them */
const FIGURE = [[-0.62, 0.62], [-0.3, 0.3], [0.02, 0.42], [0.3, 0.12], [0.62, 0.3], [0.44, 0.7], [0.06, 0.82], [-0.28, 0.66]];
const LINES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 1], [2, 6]];

function draw(t) {
  const dt = Math.min(0.1, Math.max(0, t - stage.tPrev));
  stage.tPrev = t;
  const want = SCENES[stage.id];
  for (const k of KEYS) wt[k] += ((want[k] || 0) - wt[k]) * Math.min(1, dt * 1.8);
  titleW += ((titled ? 1 : 0) - titleW) * Math.min(1, dt * 2.2);
  fx += ((titled ? W * 0.5 : fxWant) - fx) * Math.min(1, dt * 2.2);
  stage.windT += dt * (0.4 + wt.wind * 0.75);            // the wind's own clock: it speeds up and slows down, it never jumps
  const wT = stage.windT;

  /* sky: dark, and warmer from the horizon up as day comes */
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mixHex("#070a10", "#1b2740", wt.dawn));
  sky.addColorStop(0.5, mixHex("#0e1620", "#a8684a", wt.dawn * 0.85));
  sky.addColorStop(0.56, mixHex("#0b1213", "#3c3a2a", wt.dawn * 0.7));
  sky.addColorStop(1, "#0a1110");
  g.fillStyle = sky;
  g.fillRect(0, 0, cv.width, cv.height);
  const skyRows = Math.ceil(top / ch), fc = fx / cw;
  if (wt.dawn > 0.02) glow(fx, top + 6, W * 0.42, "rgba(255, 196, 120, 0.9)", wt.dawn * 0.5);

  /* stars: full stops and plus signs; they go out as the sky lightens */
  for (let r = 0; r < skyRows; r++) for (let c = 0; c < cols; c++) {
    const h = hash(c * 3.7, r * 9.1);
    if (h > 0.972) { const tw = 0.5 + 0.5 * Math.sin(t * (0.6 + h * 3) + h * 90), a = clamp(0.25 + tw * 0.75) * (1 - (r / skyRows) * 0.6) * (1 - wt.dawn * 0.9); if (a > 0.06) put(h > 0.994 ? "*" : h > 0.985 ? "+" : ".", mixHex("#1b2634", "#cfd6e0", a), c, r * ch); }
  }
  /* the northern lights: curtains hung from a wavering line, brightest at the bottom edge, green going to violet */
  if (wt.aurora > 0.02) for (let c = 0; c < cols; c += 1) {
    const u = c * cw / W, band = noise(u * 5 + t * 0.07, 71), fold = Math.sin(u * 9 + t * 0.35 + band * 5);
    const amp = clamp(band * 1.6 - 0.35) * wt.aurora * clamp(1.2 - Math.abs(c * cw - fx) / (W * 0.55));
    if (amp < 0.05) continue;
    const y0 = Math.round(skyRows * (0.16 + 0.1 * fold)), len = Math.round((6 + 16 * band) * amp + 3);
    for (let k = 0; k < len; k++) {
      const f = k / len, a = amp * (0.25 + 0.75 * f) * (0.7 + 0.3 * Math.sin(t * 2.3 + c * 0.7 + k));
      if (a < 0.12 || hash(c, k + Math.floor(t * 3)) > 0.85) continue;
      put(f > 0.85 ? "|" : f > 0.5 ? ":" : ".", mixHex(mixHex("#3a1f6a", "#2fd39a", f), "#d8fff0", clamp(a - 0.6) * 1.6), c, (y0 + k) * ch);
    }
  }
  /* the constellation: lines of dots that draw themselves, then the stars at their joints */
  if (wt.stars > 0.02) {
    const sc = Math.min(W * 0.17, top * 0.42), ox = fx, oy = top * 0.08, P = FIGURE.map(([a, b]) => [ox + a * sc * 1.25, oy + b * sc * 1.05]);
    LINES.forEach(([a, b], li) => {
      const prog = clamp(wt.stars * LINES.length - li * 0.8), n = Math.round(Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]) / (cw * 1.6));
      for (let k = 1; k < n * prog; k++) put("·", mixHex("#3a4e6e", "#c4dcff", 0.55 + 0.35 * Math.sin(t * 2 + k * 0.6 + li)), Math.round(lerp(P[a][0], P[b][0], k / n) / cw), Math.round(lerp(P[a][1], P[b][1], k / n) / ch) * ch);
    });
    P.forEach(([x, y], i) => {
      const on = clamp(wt.stars * 2.2 - i * 0.12), pulse = 0.75 + 0.25 * Math.sin(t * 1.7 + i * 1.9);
      if (on <= 0) return;
      glow(x, y, 34, "rgba(160, 205, 255, 0.9)", 0.34 * on * pulse);
      const c = Math.round(x / cw), yy = Math.round(y / ch) * ch;
      put("*", mixHex("#7aa6e6", "#ffffff", on * pulse), c, yy);
      put("-", mixHex("#1b2634", "#9cc4ff", on * 0.8), c - 1, yy);
      put("-", mixHex("#1b2634", "#9cc4ff", on * 0.8), c + 1, yy);
      put("'", mixHex("#1b2634", "#9cc4ff", on * 0.8), c, yy - ch);
    });
  }
  /* the moon, made of letters. It has a different place in the sky for every section, and drifts between them, so it
     is never standing where that section's scene is */
  if (wt.moon > 0.03) {
    const wide = W >= 1100, R = ((W < 760 ? 26 : 40) * wt.ms) / ch, m = 0.35 + wt.moon * 0.65;
    const mxp = wide ? wt.mx * W : (0.5 + (wt.mx - 0.8) * 1.4) * W, mc = Math.round(mxp / cw), mr = Math.max(Math.round(R + 5), Math.round(skyRows * wt.my));
    glow(mc * cw, mr * ch, R * ch * 3.2, "rgba(200, 214, 235, 0.9)", 0.16 * wt.moon);
    for (let dy = -Math.ceil(R); dy <= Math.ceil(R); dy++) for (let dx = -Math.ceil(R * 2); dx <= Math.ceil(R * 2); dx++) {
      const d = Math.hypot(dx * (cw / ch), dy), cut = Math.hypot((dx - R * 1.1) * (cw / ch), dy + R * 0.3);
      if (d < R && cut > R * 0.92) put(d > R - 1 ? "o" : hash(dx, dy) > 0.5 ? "@" : "0", mixHex("#141c28", mixHex("#8f9aa8", "#f1ecd8", clamp(1.15 - d / R)), m), mc + dx, (mr + dy) * ch);
    }
  }
  /* far hills: two lines of them, cut out of carets and underscores */
  for (const [k, amp, base, col] of [[0.013, 7, 5, "#223444"], [0.027, 4, 2, "#1a2c36"]]) for (let c = 0; c < cols; c++) {
    const hh = base + Math.round(amp * noise(c * k * cw * 0.12 + 5, k * 1000));
    for (let r = 0; r < hh; r++) put(r === hh - 1 ? (noise(c * 0.9, 7) > 0.5 ? "^" : "_") : hash(c, r + k * 100) > 0.6 ? ":" : ".", mixHex(r === hh - 1 ? mixHex(col, "#5b7184", 0.6) : col, "#6a4a3a", wt.dawn * 0.5), c, top - (r + 1) * ch + ch * 0.5);
  }

  /* the lights that fall on the grass this frame: [x, y, reach, strength, warm or cool] */
  const lights = [], ground = (d) => top + d * (H - top);
  if (wt.stone > 0.02) lights.push([fx - W * 0.07 * (1 - titleW), ground(0.36), 300, wt.stone * (0.75 + 0.1 * Math.sin(t * 1.2)), 0]);
  if (wt.gate > 0.02) { lights.push([fx, ground(0.2) + 30, 210, wt.gate * 0.9, 0]); lights.push([fx, ground(0.55), 260, wt.gate * 0.55, 0]); }
  if (wt.fire > 0.02) lights.push([fx, ground(0.34), 460, wt.fire * (0.85 + 0.15 * Math.sin(t * 11) * Math.sin(t * 7.3)), 1]);
  const lamps = [];
  /* the path: where it is at a given depth, and how wide it has been worn there */
  const pathX = (depth) => fx + (0.42 - Math.sqrt(clamp((depth - 0.06) / 0.8))) * W * 0.2 + Math.sin(depth * 7) * 14 * depth;
  const pathW = (depth) => 5 + depth * 62;
  if (wt.lanterns > 0.02) {
    /* lamps on alternate sides of it: the first is the open job, close and bright; the rest are done, and further off */
    const n = Math.max(1, stage.id === "quests" ? stage.n : 6);
    for (let i = 0; i < n; i++) {
      const depth = 0.9 * Math.pow(1 - i / n, 1.7) + 0.05, side = i % 2 ? 1 : -1, x = pathX(depth) + side * (pathW(depth) * 0.5 + 8 + depth * 26), y = ground(depth);
      const sel = stage.id === "quests" && i === stage.idx, lit = wt.lanterns * (i === 0 ? 0.7 + 0.15 * Math.sin(t * 9 + 1) * Math.sin(t * 5.1) : 0.38) * (sel ? 2 : 1);
      lamps.push([x, y, 0.3 + depth * 1.5, lit, sel, side]);
      lights.push([x - side * 10, y + 4, 90 + depth * 330, lit, 1]);
    }
  }
  const wisps = [];
  if (wt.wisps > 0.02) {
    const n = Math.max(1, stage.id === "items" ? stage.n : 5);
    for (let i = 0; i < n; i++) {
      const sel = stage.id === "items" && i === stage.idx, u = (i - (n - 1) / 2) / n, depth = 0.3 + 0.16 * Math.cos(i * 2.1);
      const x = fx + u * W * 0.34 + Math.sin(t * 0.5 + i * 2.2) * 16, y = ground(depth) - 32 - (sel ? 28 : 0) + Math.sin(t * 1.1 + i * 1.7) * 11;
      wisps.push([x, y, sel, i]);
      lights.push([x, ground(depth) + 8, sel ? 230 : 135, wt.wisps * (sel ? 1 : 0.55), 0]);
    }
  }
  let beam = null;
  if (wt.beacon > 0.02) beam = { x: fx, y: ground(0.1), a: t * 0.5, w: wt.beacon, h: Math.round(Math.min(top * 0.62, 190) / ch) };

  /* the grass. One wave of wind crosses from the left, slower at the back than at the front; a second, longer one
     rides on it; each blade is late or early by an amount of its own. A blade is lightest as it turns over. */
  for (let r = 0; r < rows; r++) {
    const depth = r / (rows - 1), y = top + r * ch, speed = 0.55 + depth * 0.55;
    for (let c = 0; c < cols; c++) {
      const h = hash(c * 1.31, r * 7.77);
      if (h > 0.5 + depth * 0.5) continue;                 // sparse far away, thick up close
      const own = hash(c * 5.3, r * 2.9), x = c * cw;
      const ph = wT * speed * 1.6 - c * 0.085 + Math.sin(r * 0.55 + wT * 0.21) * 1.1 + own * 0.55;
      const gust = (Math.sin(ph) * 0.62 + Math.sin(ph * 0.31 + r * 0.17 + 1.7) * 0.38) * (0.55 + wt.wind * 0.5);
      const turn = Math.max(0, Math.cos(ph)) * (0.5 + 0.5 * Math.sin(ph * 0.31 + r * 0.17 + 1.7));
      let chr, lit = 0.26 + depth * 0.46 + turn * 0.34 * (0.4 + depth) - own * 0.1, warm = 0, cool = 0;
      for (const [lx, ly, reach, str, kind] of lights) { const dx = x - lx, dy = (y - ly) * 2.1, d2 = (dx * dx + dy * dy) / (reach * reach); if (d2 < 1) { const f = (1 - d2) * (1 - d2) * str; if (kind) warm += f; else cool += f; } }
      if (beam) {
        /* the beacon's light: a narrow fan from the tower's foot, turning; it shows on the grass it crosses */
        const dx = x - beam.x, dy = (y - beam.y) * 2.6, ang = Math.atan2(dy, dx), dist = Math.hypot(dx, dy);
        const da = Math.abs(((ang - (Math.sin(beam.a) * 1.3 + Math.PI / 2) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (da < 0.26 && dist < W * 0.8) warm += (1 - da / 0.26) * beam.w * clamp(1.2 - dist / (W * 0.8)) * 1.2;
        if (dist < 150) warm += (1 - dist / 150) * beam.w * 0.5;
      }
      lit += warm * 0.55 + cool * 0.5 + wt.dawn * (0.1 + 0.12 * (1 - depth));
      if (own > 0.93) { chr = TUFTS[Math.floor(own * 53) % TUFTS.length]; lit -= 0.08; }
      else chr = BLADES[clamp(Math.round(gust * 2.2 + (own - 0.45) * 0.7) + 2, 0, 4)];
      if (r === 0) { chr = own > 0.5 ? "'" : ","; lit = 0.2 + warm * 0.3; }
      /* on the path the grass is worn down to dust and a few stalks */
      if (wt.lanterns > 0.05) { const off = Math.abs(x - pathX(depth)) / (pathW(depth) * 0.5); if (off < 1 && hash(c * 3.1, r * 5.7) < wt.lanterns * (1.15 - off * off)) { put(own > 0.8 ? "," : own > 0.45 ? "." : ":", mixHex("#3a3626", "#e8cf98", clamp(0.16 + depth * 0.3 + warm * 0.7)), c, y); continue; } }
      /* a few flowers, which nod and do not lean */
      if (own < 0.012 && depth > 0.25) { put("*", gust > 0.2 ? "#f0d9a0" : "#d8c088", c, y + (gust > 0.5 ? 1 : 0)); continue; }
      const pal = warm > 0.14 && warm >= cool ? WARM : cool > 0.14 ? COOL : wt.dawn > 0.5 ? DAY : GRASS;
      put(chr, pal[clamp(Math.round(lit * (SHADES - 1)), 0, SHADES - 1)], c, y);
    }
  }

  /* the things themselves, standing in the grass */
  lamps.sort((a, b) => a[1] - b[1]);
  for (const [x, y, size, lit, sel, side] of lamps) {
    /* a post lit down its lamp side, an arm reaching over the path, and a lantern hung from it: cap, lit panes, foot */
    const c = Math.round(x / cw), hgt = Math.max(4, Math.round(size * 10)), arm = Math.max(2, Math.round(size * 2.6)), lc = c - side * arm, ly = y - (hgt - 2) * ch, big = size > 0.7;
    const dark = mixHex("#2a2620", "#6a5a44", clamp(lit)), rim = mixHex("#5a5040", "#f0d8a0", clamp(lit * 0.9)), pane = mixHex("#8a6a24", "#fff6d0", clamp(lit));
    glow(lc * cw + cw / 2, ly + ch, 34 + size * 100, "rgba(255, 190, 90, 0.95)", Math.min(1, lit * 0.6));
    for (let k = 0; k < hgt; k++) { put(k === 0 ? "A" : "|", rim, c, y - k * ch); if (big) put(k === 0 ? "A" : "|", dark, c + side, y - k * ch); }
    for (let k = 0; k <= arm; k++) put(k === arm ? "+" : "=", rim, c - side * k, y - hgt * ch);
    put("|", rim, lc, ly - ch);
    if (big) {
      for (const dx of [-1, 0, 1]) { put(dx ? "/\\"[(dx + 1) / 2] : "^", rim, lc + dx, ly - ch * 0); }
      for (let r = 1; r <= 2; r++) { put("[", rim, lc - 1, ly + r * ch); put(r === 1 ? "@" : "O", pane, lc, ly + r * ch); put("]", rim, lc + 1, ly + r * ch); }
      for (const dx of [-1, 0, 1]) put("=", rim, lc + dx, ly + ch * 3);
    } else { put("^", rim, lc, ly); put("O", pane, lc, ly + ch); put("v", rim, lc, ly + ch * 2); }
    if (sel) { const bob = Math.round(Math.sin(t * 5) * 3); for (const [dx, chx] of [[-1, "\\"], [0, "V"], [1, "/"]]) put(chx, "#fff6d0", lc + dx, ly - ch * 3 + bob); put("|", "#fff6d0", lc, ly - ch * 4 + bob); put("|", "#fff6d0", lc, ly - ch * 5 + bob); }
  }
  for (const [x, y, sel, i] of wisps) {
    const tint = ["#7cf4ff", "#b8a8ff", "#8dffc8", "#ffd98a", "#ff9ec8"][i % 5], c = Math.round(x / cw), col = mixHex("#101820", tint, wt.wisps), yy = Math.round(y);
    glow(x, y, sel ? 78 : 42, tint, wt.wisps * (sel ? 0.55 : 0.28));
    put(sel ? "@" : "O", col, c, yy);
    put("(", col, c - 1, yy);
    put(")", col, c + 1, yy);
    if (sel) { put("_", col, c, yy - ch); for (let k = 0; k < 8; k++) { const a = t * 1.6 + k * 0.785; put(k % 2 ? "·" : "+", mixHex("#101820", tint, 0.85 * wt.wisps), c + Math.round(Math.cos(a) * 4.4), Math.round(y + Math.sin(a) * 19)); } }
    for (let k = 1; k < 6; k++) put(k < 3 ? ":" : ".", mixHex("#101820", tint, 0.55 * wt.wisps * (1 - k / 6)), c, Math.round(y + k * ch * 1.2 + Math.sin(t * 3 + k + i) * 2));
  }
  if (wt.fire > 0.02) {
    const c0 = Math.round(fx / cw), y0 = ground(0.34), a = wt.fire;
    glow(fx, y0 - 50, 300, "rgba(255, 150, 60, 0.95)", a * 0.42);
    for (let dx = -11; dx <= 11; dx++) put(Math.abs(dx) > 8 ? (dx % 2 ? "o" : "O") : Math.abs(dx) > 6 ? "~" : dx % 3 ? "=" : "#", Math.abs(dx) > 8 ? mixHex("#14181c", "#7a7468", a) : mixHex("#1a1208", "#6a3a18", a), c0 + dx, y0);
    for (let k = 0; k < 15; k++) for (let dx = -9 + Math.round(k * 0.55); dx <= 9 - Math.round(k * 0.55); dx++) {
      const f = noise(dx * 0.5 + k * 0.3 - t * 4.2, 9 + dx) * (1 - k / 15.5) * (1 - Math.abs(dx) / 10.5) * 1.3;
      if (f > 0.16) put(f > 0.5 ? "@" : f > 0.36 ? "W" : f > 0.26 ? "^" : "'", mixHex(mixHex("#8a2a10", "#ffb040", clamp(f * 2)), "#fff6c8", clamp(f * 2 - 1)), c0 + dx, y0 - (k + 1) * ch);
    }
    for (let k = 0; k < 16; k++) {                       // sparks go up, drift, and go out
      const life = fract(t * (0.22 + hash(k, 5) * 0.2) + hash(k, 6)), sxk = fx + (hash(k, 7) - 0.5) * 50 + Math.sin(t * 2 + k) * 10 * life + life * 26;
      put(life < 0.5 ? "*" : ".", mixHex("#ffd070", "#4a1c0a", life), Math.round(sxk / cw), Math.round(y0 - 100 - life * 190));
    }
    for (let k = 0; k < 9; k++) { const life = fract(t * 0.09 + k / 9); put(life > 0.5 ? ":" : "·", mixHex("#3a3a40", "#0e1620", life), Math.round((fx + 24 * life + Math.sin(t * 0.7 + k * 2) * 12 * life + life * 40) / cw), Math.round(y0 - 80 - life * top * 0.5)); }
  }
  if (beam) {
    /* the tower: wide at the foot, banded red and white, a gallery, the lamp room, a cap. Then the light itself:
       two arms of it going round, long enough to cross the sky */
    const c0 = Math.round(beam.x / cw), hgt = beam.h, y0 = beam.y, w = beam.w, swing = Math.sin(beam.a * 1.0);
    for (let k = 0; k < hgt; k++) {
      const half = Math.round(lerp(3.2, 1.4, k / hgt)), band = Math.floor(k / Math.max(2, hgt / 5)) % 2;
      for (let dx = -half; dx <= half; dx++) {
        const edge = Math.abs(dx) === half, shade = 0.55 + 0.45 * (1 - (dx + half) / (half * 2 + 0.01));      // lit from the left by the moon
        put(edge ? (dx < 0 ? "[" : "]") : band ? "#" : "=", mixHex("#0e141c", band ? mixHex("#5a2420", "#c8584a", shade) : mixHex("#5a6068", "#e8e6dc", shade), w), c0 + dx, y0 - k * ch);
      }
      if (k === 2) { put("n", mixHex("#0e141c", "#1a1410", w), c0, y0 - k * ch); }
    }
    const top0 = y0 - hgt * ch, on = 0.55 + 0.45 * Math.abs(Math.cos(beam.a));
    for (let dx = -3; dx <= 3; dx++) put(Math.abs(dx) === 3 ? "+" : "=", mixHex("#0e141c", "#8a8f96", w), c0 + dx, top0);
    glow(beam.x, top0 - ch * 1.5, 110, "rgba(255, 236, 170, 0.95)", w * on * 0.7);
    put("[", mixHex("#0e141c", "#8a8f96", w), c0 - 2, top0 - ch);
    put("]", mixHex("#0e141c", "#8a8f96", w), c0 + 2, top0 - ch);
    for (const [dx, chx] of [[-1, "("], [0, "@"], [1, ")"]]) put(chx, mixHex("#3a3220", "#fff8d8", w * on), c0 + dx, top0 - ch);
    for (const [dx, chx] of [[-2, "/"], [-1, "-"], [0, "^"], [1, "-"], [2, "\\"]]) put(chx, mixHex("#0e141c", "#7a4038", w), c0 + dx, top0 - ch * 2);
    put("|", mixHex("#0e141c", "#7a4038", w), c0, top0 - ch * 3);
    for (const dir of [1, -1]) {
      /* one arm: it shortens as it turns toward or away from us, which is all a turning light looks like from the side */
      const reach = swing * dir, len = Math.abs(reach) * W * 0.42, lx = beam.x, ly = top0 - ch;
      if (len < 30) continue;
      for (let d = 26; d < len; d += cw) {
        const u = d / len, spread = 2 + u * 15, a = w * (1 - u) * (0.5 + 0.5 * Math.abs(reach));
        for (let v = -spread; v <= spread; v += ch) { const f = a * (1 - Math.abs(v) / (spread + 1)); if (f > 0.1 && hash(Math.round(d), Math.round(v) + Math.floor(t * 9)) < 0.5 + f * 0.5) put(f > 0.55 ? "=" : f > 0.3 ? "-" : ".", mixHex("#0e1620", "#fff4c4", f), Math.round((lx + Math.sign(reach) * d) / cw), Math.round((ly + v + u * 10) / ch) * ch); }
      }
    }
  }
  if (wt.stone > 0.02) {
    /* Status: the stone from the portrait, large, hanging over the meadow and turning. The same picture, drawn bigger
       in whole pixels, with its light on the grass under it */
    const k = Math.max(2, Math.round(Math.min(W * 0.2, (H - top) * 0.85) / SW)), w = SW * k, h = SHT * k, x = fx - W * 0.07 * (1 - titleW) - w / 2, y = ground(0.36) - h * 1.3 + Math.sin(t * 1.2) * 7;
    glow(x + w / 2, y + h * 0.5, w * 0.8, "rgba(90, 170, 255, 0.9)", wt.stone * 0.3);
    g.imageSmoothingEnabled = false;
    g.globalAlpha = wt.stone;
    g.drawImage(sg, Math.round(x * dpr), Math.round(y * dpr), Math.round(w * dpr), Math.round(h * dpr));
    g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { const life = fract(t * (0.08 + hash(i, 61) * 0.08) + hash(i, 62)); put(life > 0.5 ? "." : "+", mixHex("#e8fdff", "#16233a", life), Math.round((x + w * (0.2 + hash(i, 63) * 0.6) + Math.sin(t + i) * 8) / cw), Math.round((y + h * (0.9 - life * 0.9)) / ch) * ch); }
  }
  if (wt.gate > 0.02) {
    /* two standing stones and a lintel, with light in the opening and a long pale carpet of it on the grass */
    const a = wt.gate, c0 = Math.round(fx / cw), y0 = ground(0.2), hgt = Math.round(Math.min(top * 0.5, 150) / ch), half = 5, breathe = 0.8 + 0.2 * Math.sin(t * 1.3);
    glow(fx, y0 - hgt * ch * 0.5, hgt * ch * 1.5, "rgba(190, 220, 255, 0.95)", a * 0.36 * breathe);
    for (let k = 0; k <= hgt; k++) for (let dx = -half + 1; dx <= half - 1; dx++) {
      const f = (1 - Math.abs(dx) / half) * (0.55 + 0.45 * noise(dx * 0.7 + k * 0.5 - t * 0.9, 31)) * breathe;
      put(f > 0.62 ? "#" : f > 0.42 ? "|" : f > 0.25 ? ":" : ".", mixHex("#101a2a", mixHex("#4a78c8", "#f4fbff", clamp(f * 1.3)), a), c0 + dx, y0 - k * ch);
    }
    for (let k = 0; k <= hgt + 1; k++) for (const sd of [-1, 1]) for (let wdt = 0; wdt < 2; wdt++) put(hash(k, sd * 7 + wdt) > 0.7 ? "%" : "#", mixHex("#0e141c", wdt === 0 ? "#8e949c" : "#4a5058", a), c0 + sd * (half + wdt), y0 - k * ch);
    for (let dx = -half - 3; dx <= half + 3; dx++) for (let k = 0; k < 2; k++) put(k ? "=" : "#", mixHex("#0e141c", k ? "#a2a8b0" : "#5a6068", a), c0 + dx, y0 - (hgt + 2 + k) * ch);
    for (let k = 0; k < 14; k++) { const life = fract(t * (0.1 + hash(k, 41) * 0.1) + hash(k, 42)); put(life > 0.6 ? "." : "+", mixHex("#f4fbff", "#16233a", life), c0 + Math.round((hash(k, 43) - 0.5) * half * 1.6), Math.round((y0 - life * hgt * ch * 1.1) / ch) * ch); }
  }
  /* fireflies: one amber point each, wandering, going out and coming back; fewer once there is real light about */
  const dimmed = 1 - 0.7 * Math.max(wt.fire, wt.gate * 0.6, wt.beacon * 0.5);
  for (const f of flies) {
    const on = (Math.sin(t * f.s * 1.3 + f.p) * 0.5 + 0.5) * dimmed;
    if (on < 0.35) continue;
    const x = (f.x + Math.sin(t * 0.13 * f.s + f.p) * 6 + t * 0.4 * f.s) % cols, y = top + (0.08 + f.y * 0.8) * (H - top) + Math.sin(t * 0.5 * f.s + f.p * 2) * ch * 1.5;
    glow(x * cw, y, 14, "rgba(242, 185, 80, 0.9)", (on - 0.35) * 0.4);
    put("•", mixHex("#7a5a1c", "#ffd77a", clamp((on - 0.35) * 1.6)), Math.round(x), y);
  }
}

let raf = 0, last = 0;
function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - last < 33) return;                            // thirty frames a second is plenty for grass
  last = now;
  draw(now / 1000);
  if ($("#status").classList.contains("on")) drawSigil(now / 1000);
}
addEventListener("resize", () => { resize(); fx = titled ? W * 0.5 : fxWant; });
/* a browser may take a canvas's drawing surface away (too many, too large, the tab asleep). Ask for it back, and
   when it comes, throw away the cached characters, which went with it, and start clean */
cv.addEventListener("contextlost", (e) => e.preventDefault());
cv.addEventListener("contextrestored", () => { atlas = new Map(); resize(); });
document.addEventListener("visibilitychange", () => { cancelAnimationFrame(raf); if (!document.hidden && !calm) raf = requestAnimationFrame(loop); });
resize();
drawSigil(2);
setScene(stage.id, stage.idx, stage.n);
if (!calm) raf = requestAnimationFrame(loop);
