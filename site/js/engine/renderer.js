// Canvas renderer: turns a Field into glyphs via a pre-tinted atlas, then adds
// cursor gravity-lens, click shockwaves, scene-change decode transitions and bloom.

import { Field, GLYPHS, RAMP_IDX, RAMP_LEN, G, hash1, SLICES, GLYPH_COUNT, CJK_FONT, DOT_BASE } from "./util.js";

export const RES = { ultra: 4, hi: 5, med: 6, lo: 8, pond: 7, pondS: 5 }; // cell width in css px
const LEVELS = 8;
const THEME_HUES = 5; // fg, main, alt, hot, white from the theme; a scene may add its own after these
const FILLS = 16; // steps of cell-background opacity
const ATLAS_MAX = 4096; // texture limit to stay under on mobile GPUs
const MAX_FPS = 60; // ProMotion screens would otherwise run every scene at 120
const FONT = '"JetBrains Mono", ui-monospace, Menlo, "Noto Sans JP", "Hiragino Sans", monospace';
const NOISE_GLYPHS = Array.from("!<>-_\\/[]{}=+*^?#%&$01░▒").map(G);
const TRANSITION = 0.75;
const SMEAR = Array.from("│|│¦:'").map(G);
const SPARKLE = Array.from("░▒▓#%&@*+=x01").map(G);

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function parseColor(str) {
  str = str.trim();
  if (str.startsWith("#")) {
    const h = str.length === 4 ? str.replace(/#(.)(.)(.)/, "#$1$1$2$2$3$3") : str;
    return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const m = str.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : [255, 255, 255];
}

export class Renderer {
  /** cjk: false skips the 2-cell CJK sign glyphs, cutting the atlas to about a third (for scenes that never use them) */
  constructor(canvas, stage, { onStats, cjk = true } = {}) {
    this.glyphCount = cjk ? GLYPH_COUNT : GLYPHS.length;
    this.canvas = canvas;
    this.stage = stage;
    this.ctx = canvas.getContext("2d");
    this.atlas = document.createElement("canvas");
    // the glyph layer keeps last frame's cells: each frame only redraws the cells that changed
    this.layer = document.createElement("canvas");
    this.lctx = this.layer.getContext("2d");
    this.keys = new Float64Array(1);
    this.nkeys = new Float64Array(1);
    this.b1 = document.createElement("canvas");
    this.b2 = document.createElement("canvas");
    this.field = new Field(1, 1);
    this.tmpV = new Float32Array(1);
    this.tmpH = new Uint8Array(1);
    this.tmpG = new Int16Array(1);
    this.onStats = onStats;
    this.scene = null;
    this.sceneT = 0;
    this.res = "hi";
    this.bloom = true;
    this.lens = true;
    this.motion = true;
    this.paused = false;
    this.suspended = false; // owner-controlled stop (e.g. a layer that is currently hidden)
    this.transitions = true; // the decode effect on scene changes
    this.visible = true;
    this.input = { x: -999, y: -999, inside: false, vx: 0, vy: 0, down: false, shocks: [] };
    this.frames = 0;
    this.statT = 0;
    this.slowFrames = 0;
    this.degraded = false;
    this.fpsCap = MAX_FPS;
    this.palette = null;
    this.raf = 0;
    this.last = 0;
    this.loop = this.loop.bind(this);

    new ResizeObserver(() => this.resize()).observe(stage);
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      this.kick();
    }).observe(stage);
    document.addEventListener("visibilitychange", () => this.kick());
    this.bindInput();
  }

  bindInput() {
    const inp = this.input;
    let lx = 0, ly = 0;
    window.addEventListener(
      "pointermove",
      (e) => {
        const r = this.canvas.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * this.field.cols;
        const y = ((e.clientY - r.top) / r.height) * this.field.rows;
        inp.vx = x - lx;
        inp.vy = y - ly;
        lx = inp.x = x;
        ly = inp.y = y;
        inp.inside = x >= 0 && y >= 0 && x < this.field.cols && y < this.field.rows && e.pointerType !== "touch";
      },
      { passive: true }
    );
    document.addEventListener("pointerleave", () => (inp.inside = false));
    window.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      if (e.target.closest("a,button,input,summary,label,select,textarea,[data-noshock]")) return;
      const r = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * this.field.cols;
      const y = ((e.clientY - r.top) / r.height) * this.field.rows;
      if (x < 0 || y < 0 || x >= this.field.cols || y >= this.field.rows) return;
      inp.down = true;
      inp.shocks.push({ x, y, t: performance.now() / 1000 });
      if (inp.shocks.length > 4) inp.shocks.shift();
      this.kick();
    });
    window.addEventListener("pointerup", () => (inp.down = false));
  }

  setPalette(p) {
    this.theme = p;
    this.palette = {
      bg: parseColor(p.bg),
      hues: [p.fg, p.main, p.alt, p.hot, p.white, ...(this.extraHues || [])].map(parseColor),
      // fill-only colours: cell backgrounds can use them, glyphs can't (keeps the glyph atlas small)
      fill: (this.fillHues || []).map(parseColor),
      // dot-cell colours: never in the atlas, so a scene can bring many
      dots: (this.dotHues || []).map(parseColor),
    };
    this.nHues = this.palette.hues.length;
    this.buildAtlas();
    this.kick(true);
  }

  /** sensor bleed for `ms` milliseconds (see postprocess) */
  glitch(ms) {
    this.glStart = performance.now() / 1000;
    this.glDur = ms / 1000;
    this.glSeed = (Math.random() * 1e6) | 0;
    this.kick(true);
  }

  setRes(res) {
    this.res = res in RES ? res : "hi";
    this.resize(true);
  }

  setOptions({ bloom, lens, motion }) {
    if (bloom !== undefined) this.bloom = bloom;
    if (lens !== undefined) this.lens = lens;
    if (motion !== undefined) this.motion = motion;
    this.kick(true);
  }

  setScene(scene) {
    if (!scene || scene === this.scene) return;
    // scenes can bring fixed colours of their own (hue indices 5, 6, …), independent of the theme:
    // extraHues for glyphs and backgrounds, fillHues (indexed after them) for backgrounds only
    const extra = scene.extraHues || [], fill = scene.fillHues || [], dots = scene.dotHues || [];
    if (extra.join() !== (this.extraHues || []).join() || fill.join() !== (this.fillHues || []).join() || dots.join() !== (this.dotHues || []).join()) {
      this.extraHues = extra;
      this.fillHues = fill;
      this.dotHues = dots;
      if (this.theme) this.setPalette(this.theme);
    }
    this.scene = scene;
    this.sceneT = 0;
    // a scene that has to stay legible (text, labels) can ask for cells at least this big
    if (this.cellW() !== this.cw) this.resize(true);
    // the eco fallback is per scene: a heavy scene (or a busy moment) must not degrade the next one
    this.slowFrames = 0;
    this.autoNoBloom = false;
    if (this.degraded) {
      this.degraded = false;
      this.resize(true);
    }
    this.field.clear();
    // cell backgrounds are opt-in per scene: drop the previous scene's
    this.field.useBg = false;
    this.field.bgGap = 0;
    scene.init?.(this.field, this.S());
    if (!this.motion) this.prewarm();
    this.kick(true);
  }

  S() {
    return { cols: this.field.cols, rows: this.field.rows, ax: this.cw / this.ch, cw: this.cw, ch: this.ch };
  }

  /** run the scene forward without drawing, for still (reduced-motion) mode */
  prewarm() {
    const S = this.S();
    for (let i = 0; i < 90; i++) {
      this.sceneT += 1 / 30;
      this.scene.frame(this.field, this.sceneT, 1 / 30, S, this.input);
    }
    this.sceneT = Math.max(this.sceneT, TRANSITION + 0.01);
  }

  /** cell width: the chosen density, or the scene's own minimum (`scene.res`) if that is coarser */
  cellW() {
    return Math.max(RES[this.res], RES[this.scene?.res] || 0) + (this.degraded ? 1 : 0);
  }

  resize(force = false) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = this.cellW();
    const ch = Math.round(cw / 0.6);
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    const cols = Math.max(8, Math.floor(w / cw));
    const rows = Math.max(6, Math.floor(h / ch));
    if (!force && cols === this.field.cols && rows === this.field.rows && dpr === this.dpr && cw === this.cw) return;
    const atlasStale = dpr !== this.dpr || cw !== this.cw;
    this.dpr = dpr;
    this.cw = cw;
    this.ch = ch;
    this.tw = Math.round(cw * dpr);
    this.th = Math.round(ch * dpr);
    this.canvas.width = cols * this.tw;
    this.canvas.height = rows * this.th;
    this.canvas.style.width = (cols * this.tw) / dpr + "px";
    this.canvas.style.height = (rows * this.th) / dpr + "px";
    this.field.resize(cols, rows);
    this.tmpV = new Float32Array(this.field.n);
    this.tmpH = new Uint8Array(this.field.n);
    this.tmpG = new Int16Array(this.field.n);
    this.tmpB = new Float32Array(this.field.n);
    this.tmpBH = new Uint8Array(this.field.n);
    this.layer.width = this.canvas.width;
    this.layer.height = this.canvas.height;
    this.keys = new Float64Array(this.field.n).fill(-1);
    this.nkeys = new Float64Array(this.field.n);
    this.b1.width = Math.max(1, this.canvas.width >> 2);
    this.b1.height = Math.max(1, this.canvas.height >> 2);
    this.b2.width = Math.max(1, this.canvas.width >> 4);
    this.b2.height = Math.max(1, this.canvas.height >> 4);
    if (atlasStale && this.palette) this.buildAtlas();
    this.scene?.init?.(this.field, this.S());
    if (this.scene && !this.motion) this.prewarm();
    this.kick(true);
  }

  /**
   * Atlas = white glyph mask tinted once per (hue, level). Glyph g lives at column g % ATLAS_COLS of
   * glyph row floor(g / ATLAS_COLS). Hues are laid out side by side and each glyph row stacks its
   * LEVELS tints below it, which keeps the texture under 4096px on both axes at every density
   * (mobile GPUs reject or slowly emulate taller textures, which shows up as a blank canvas).
   */
  buildAtlas() {
    if (!this.tw || !this.palette) return;
    const { tw, th, atlas } = this;
    // glyphs per atlas row: as many as fit while all hue bands together stay under the texture limit
    const HUES = this.nHues || THEME_HUES;
    const ATLAS_COLS = Math.max(16, Math.floor(ATLAS_MAX / (HUES * tw)));
    this.atlasCols = ATLAS_COLS;
    const blocks = Math.ceil(this.glyphCount / ATLAS_COLS);
    const W = ATLAS_COLS * tw;

    const mask = document.createElement("canvas");
    mask.width = W;
    mask.height = blocks * th;
    const m = mask.getContext("2d");
    m.fillStyle = "#fff";
    m.textAlign = "center";
    m.textBaseline = "middle";
    m.font = `${(this.cw / 0.6) * this.dpr}px ${FONT}`;
    const at = (g) => [(g % ATLAS_COLS) * tw, ((g / ATLAS_COLS) | 0) * th];
    for (let g = 0; g < GLYPHS.length; g++) {
      const [x, y] = at(g);
      if (GLYPHS[g] === "█") {
        m.fillRect(x, y, tw, th);
        continue;
      }
      m.save();
      m.beginPath();
      m.rect(x, y, tw, th);
      m.clip();
      m.fillText(GLYPHS[g], x + tw / 2, y + th / 2 + th * 0.04);
      m.restore();
    }
    // CJK: render each char once per size, then cut it into cell-sized slices
    const big = document.createElement("canvas");
    const b = big.getContext("2d");
    let lastKey = "";
    if (this.glyphCount > GLYPHS.length) SLICES.forEach((s, k) => {
      const bw = s.w * tw, bh = s.h * th;
      const key = s.size + s.ch;
      if (key !== lastKey) {
        lastKey = key;
        big.width = bw;
        big.height = bh;
        b.fillStyle = "#fff";
        b.textAlign = "center";
        b.textBaseline = "middle";
        b.font = `700 ${Math.floor(Math.min(bw, bh * 1.15) * 0.92)}px ${CJK_FONT}`;
        b.fillText(s.ch, bw / 2, bh / 2 + bh * 0.04);
      }
      const [x, y] = at(GLYPHS.length + k);
      m.drawImage(big, s.sx * tw, s.sy * th, tw, th, x, y, tw, th);
    });

    atlas.width = HUES * W;
    atlas.height = blocks * LEVELS * th;
    const a = atlas.getContext("2d");
    a.clearRect(0, 0, atlas.width, atlas.height);
    const tint = document.createElement("canvas");
    tint.width = W;
    tint.height = mask.height;
    const tc = tint.getContext("2d");
    const { bg, hues } = this.palette;
    for (let h = 0; h < HUES; h++) {
      for (let l = 0; l < LEVELS; l++) {
        const c = mix(bg, hues[h], 0.2 + 0.8 * Math.pow(l / (LEVELS - 1), 0.85));
        tc.globalCompositeOperation = "copy";
        tc.drawImage(mask, 0, 0);
        tc.globalCompositeOperation = "source-in";
        tc.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        tc.fillRect(0, 0, W, tint.height);
        for (let blk = 0; blk < blocks; blk++) {
          a.drawImage(tint, 0, blk * th, W, th, h * W, (blk * LEVELS + l) * th, W, th);
        }
      }
    }
    // new tints: every cell of the glyph layer is stale
    this.keys.fill(-1);
    // per-glyph lookup: source x within a hue band, and the glyph row's first level row
    this.hueW = W;
    this.gx = new Int32Array(this.glyphCount);
    this.gb = new Int32Array(this.glyphCount);
    for (let g = 0; g < this.glyphCount; g++) {
      this.gx[g] = (g % ATLAS_COLS) * tw;
      this.gb[g] = ((g / ATLAS_COLS) | 0) * LEVELS;
    }
    // dot cells: one colour per (hue, level), and the sub-cell dot positions for this cell size
    this.dotFill = [];
    for (const hue of [...hues, ...this.palette.dots]) {
      for (let l = 0; l < LEVELS; l++) {
        const c = mix(bg, hue, 0.2 + 0.8 * Math.pow(l / (LEVELS - 1), 0.85));
        this.dotFill.push(`rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`);
      }
    }
    const ds = Math.max(1, Math.round(tw * 0.26));
    this.dotSize = ds;
    this.dotX = [Math.round(tw * 0.27 - ds / 2), Math.round(tw * 0.73 - ds / 2)];
    this.dotY = [0.14, 0.38, 0.62, 0.86].map((f) => Math.round(th * f - ds / 2));
    // cell background fills: each hue blended over the page background, from faint to solid
    this.bgFill = [];
    for (const hue of [...hues, ...this.palette.fill]) {
      for (let l = 0; l < FILLS; l++) {
        const c = mix(bg, hue, l / (FILLS - 1));
        this.bgFill.push(`rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`);
      }
    }
  }

  /** (re)start the loop if it should be running; draw once if forced */
  kick(force = false) {
    const should = this.scene && this.visible && !document.hidden && !this.paused && !this.suspended && this.motion;
    if (should && !this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    } else if (!should && force && this.scene && this.palette) {
      this.draw(performance.now() / 1000);
    }
  }

  loop(now) {
    this.raf = 0;
    const should = this.scene && this.visible && !document.hidden && !this.paused && !this.suspended && this.motion;
    if (!should) return;
    if (now - this.last < 1000 / this.fpsCap - 2) {
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    this.sceneT += dt;
    const t0 = performance.now();
    this.scene.frame(this.field, this.sceneT, dt, this.S(), this.input);
    if (this.scene.cut) {
      // the scene asked for a hard cut (e.g. a wrapper switching parts): replay the decode transition
      this.scene.cut = false;
      this.sceneT = 0;
    }
    this.draw(now / 1000);
    this.govern(performance.now() - t0, now, dt * 1000);
    this.raf = requestAnimationFrame(this.loop);
  }

  /**
   * Step down when the device can't keep up: bloom off, then a 30fps cap, then larger cells.
   * Judged on the real frame interval as well as JS time: Safari defers canvas work to the
   * compositor, so a struggling phone can look cheap in JS while dropping frames on screen.
   */
  govern(ms, now, interval) {
    this.frames++;
    const target = 1000 / this.fpsCap;
    const slow = ms > 20 || interval > target * 1.6;
    this.slowFrames = slow ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
    if (this.slowFrames > 75) {
      this.slowFrames = 0;
      if (this.bloom && !this.autoNoBloom) {
        this.autoNoBloom = true;
      } else if (this.fpsCap > 30) {
        this.fpsCap = 30; // kept for the session: a device that needed it once will again
      } else if (!this.degraded) {
        this.degraded = true;
        this.resize(true);
      }
    }
    if (now - this.statT > 500) {
      const fps = Math.round((this.frames * 1000) / (now - this.statT || 1));
      this.frames = 0;
      this.statT = now;
      this.onStats?.({ fps, cols: this.field.cols, rows: this.field.rows, degraded: this.degraded || this.autoNoBloom || this.fpsCap < MAX_FPS });
    }
  }


  draw(time) {
    if (!this.palette || !this.atlas.width) return;
    const f = this.field;
    const { cols, rows, n } = f;
    let V = f.v, H = f.h, Gs = f.g;

    const post = this.postprocess(time);
    if (post) {
      V = this.tmpV;
      H = this.tmpH;
      Gs = this.tmpG;
    }

    const ctx = this.ctx, lc = this.lctx;
    const { tw, th, atlas, gx, gb, hueW } = this;
    if (!gx || this.keys.length !== n) return;
    // Each cell's look is one key: glyph, brightness level, hue and background fill. Most cells look
    // the same as last frame, so the glyph layer keeps them and only changed cells are redrawn
    // (cells never paint outside their own rect, so a cell can be cleared and drawn on its own).
    const useBg = f.useBg, B = post ? this.tmpB : f.b, BH = post ? this.tmpBH : f.bh, fills = this.bgFill;
    // optional gap between filled cells (fraction of a cell), for tile maps
    const gap = useBg ? f.bgGap || 0 : 0;
    if (gap !== this.lastGap) (this.lastGap = gap), this.keys.fill(-1);
    const gw = tw - Math.round(tw * gap), gh = th - Math.round(th * gap);
    const K = this.keys, NK = this.nkeys, rl = RAMP_LEN - 1, ramp0 = RAMP_IDX[0];
    let changed = 0;
    for (let i = 0; i < n; i++) {
      let key = 0;
      let v = V[i];
      if (v >= 0.03) {
        if (v > 1) v = 1;
        let g = Gs[i];
        if (g < 0) g = RAMP_IDX[Math.round(v * rl)];
        if (g !== ramp0 || Gs[i] >= 0) key = ((g * LEVELS + Math.min(LEVELS - 1, (v * LEVELS) | 0)) * 256 + H[i] + 1) * 8192;
      }
      if (useBg && B[i] >= 0.03) key += BH[i] * FILLS + Math.min(FILLS - 1, Math.round(B[i] * (FILLS - 1))) + 1;
      NK[i] = key;
      if (key !== K[i]) changed++;
    }
    // a frame where most cells changed (a transition, a full-field effect) is cheaper drawn whole
    const whole = changed > n * 0.4;
    if (whole) lc.clearRect(0, 0, this.layer.width, this.layer.height);
    if (changed) {
      const ds = this.dotSize, dotX = this.dotX, dotY = this.dotY, dotFill = this.dotFill;
      for (let y = 0, i = 0; y < rows; y++) {
        const py = y * th;
        for (let x = 0, px = 0; x < cols; x++, i++, px += tw) {
          const key = NK[i];
          if (key === K[i] && !whole) continue;
          if (!whole) lc.clearRect(px, py, tw, th);
          if (!key) continue;
          const bk = key % 8192;
          if (bk) {
            lc.fillStyle = fills[bk - 1];
            lc.fillRect(px, py, gw, gh);
          }
          const gk = (key - bk) / 8192;
          if (!gk) continue;
          const h = (gk - 1) & 255, gl = (gk - 1) >> 8, l = gl & 7, g = gl >> 3;
          if (g >= DOT_BASE) {
            // a dot cell: up to eight sub-cell dots
            const bits = g - DOT_BASE;
            lc.fillStyle = dotFill[h * LEVELS + l];
            for (let k = 0; k < 8; k++) if (bits & (1 << k)) lc.fillRect(px + dotX[k & 1], py + dotY[k >> 1], ds, ds);
          } else lc.drawImage(atlas, gx[g] + h * hueW, (gb[g] + l) * th, tw, th, px, py, tw, th);
        }
      }
      this.keys = NK;
      this.nkeys = K;
    }
    ctx.globalCompositeOperation = "copy";
    ctx.globalAlpha = 1;
    ctx.drawImage(this.layer, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    if (this.bloom && !this.autoNoBloom) {
      const { b1, b2 } = this;
      const c1 = b1.getContext("2d"), c2 = b2.getContext("2d");
      c1.clearRect(0, 0, b1.width, b1.height);
      c1.drawImage(this.layer, 0, 0, b1.width, b1.height);
      c2.clearRect(0, 0, b2.width, b2.height);
      c2.drawImage(b1, 0, 0, b2.width, b2.height);
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.45;
      ctx.drawImage(b1, 0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 0.6;
      ctx.drawImage(b2, 0, 0, this.canvas.width, this.canvas.height);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
  }

  /** writes lens / shockwave / transition into tmp buffers; returns false if untouched */
  postprocess(time) {
    const f = this.field;
    const { cols, rows, n } = f;
    const inp = this.input;
    inp.shocks = inp.shocks.filter((s) => time - s.t < 1.4);
    const lensOn = this.lens && inp.inside && this.motion;
    const trans = this.motion && this.transitions && this.sceneT < TRANSITION;
    // sensor bleed envelope: snaps in, flickers and drops out for a frame now and then, fades away
    let gl = 0;
    if (this.glDur && this.motion) {
      const p = (time - this.glStart) / this.glDur;
      if (p >= 0 && p <= 1) {
        const fl = hash1(Math.floor(time * 14) + this.glSeed);
        gl = Math.min(1, p / 0.06) * (1 - Math.max(0, (p - 0.7) / 0.3)) * (fl < 0.12 ? 0.15 : 0.6 + 0.4 * fl);
      } else if (p > 1) this.glDur = 0;
    }
    if (!lensOn && !inp.shocks.length && !trans && gl <= 0) return false;

    const sV = f.v, sH = f.h, sG = f.g;
    const V = this.tmpV, H = this.tmpH, Gs = this.tmpG;
    V.set(sV);
    H.set(sH);
    Gs.set(sG);
    if (f.useBg) {
      this.tmpB.set(f.b);
      this.tmpBH.set(f.bh);
    }
    const ax = this.cw / this.ch;

    const sample = (i, sx, sy) => {
      sx = Math.round(sx);
      sy = Math.round(sy);
      if (sx < 0 || sy < 0 || sx >= cols || sy >= rows) {
        V[i] = 0;
        return;
      }
      const j = sy * cols + sx;
      V[i] = sV[j];
      H[i] = sH[j];
      Gs[i] = sG[j];
    };

    // cursor: tiny black hole with lensing ring
    if (lensOn) {
      const R = 11, rh = 1.3, ring = 2.4;
      const mx = inp.x, my = inp.y;
      const y0 = Math.max(0, Math.floor(my - R * ax)), y1 = Math.min(rows - 1, Math.ceil(my + R * ax));
      const x0 = Math.max(0, Math.floor(mx - R)), x1 = Math.min(cols - 1, Math.ceil(mx + R));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - mx, dy = (y - my) / ax;
          const d = Math.hypot(dx, dy);
          if (d > R) continue;
          const i = y * cols + x;
          if (d < rh) {
            V[i] = 0;
            continue;
          }
          const k = 1 - d / R;
          const pull = 1 + 2.2 * k * k;
          sample(i, mx + dx * pull, my + dy * pull * ax);
          const rd = Math.abs(d - ring);
          if (rd < 0.75) {
            V[i] = Math.max(V[i], 0.95 - rd * 0.6);
            H[i] = 4;
            Gs[i] = -1;
          } else if (d < ring) {
            V[i] *= 0.35;
          }
        }
      }
    }

    // click shockwaves
    for (const s of inp.shocks) {
      const age = time - s.t;
      const r = age * 48;
      const life = 1 - age / 1.4;
      const w = 2.2;
      const y0 = Math.max(0, Math.floor(s.y - (r + w) * ax)), y1 = Math.min(rows - 1, Math.ceil(s.y + (r + w) * ax));
      const x0 = Math.max(0, Math.floor(s.x - r - w)), x1 = Math.min(cols - 1, Math.ceil(s.x + r + w));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - s.x, dy = (y - s.y) / ax;
          const d = Math.hypot(dx, dy) || 1;
          const off = d - r;
          if (Math.abs(off) > w) continue;
          const i = y * cols + x;
          const push = Math.cos((off / w) * Math.PI * 0.5) * 3 * life;
          sample(i, x - (dx / d) * push, y - (dy / d) * push * ax);
          V[i] = Math.max(V[i], life * 0.7 * (1 - Math.abs(off) / w));
          if (Math.abs(off) < 0.8) H[i] = 2;
        }
      }
    }

    // scene-change decode: cells resolve in random order, with a sweeping scanline
    if (trans) {
      const p = this.sceneT / TRANSITION;
      const scan = Math.floor(p * rows * 1.1);
      const tick = Math.floor(time * 24);
      for (let i = 0; i < n; i++) {
        const y = (i / cols) | 0;
        const r = hash1(i * 7 + 13);
        if (y === scan) {
          V[i] = 0.9;
          H[i] = 2;
          Gs[i] = G("─");
          continue;
        }
        if (r > p) {
          const rr = hash1(i + tick * 977);
          if (rr < 0.12 * (1 - p)) {
            V[i] = 0.4 + rr * 4;
            H[i] = rr < 0.03 ? 3 : 1;
            Gs[i] = NOISE_GLYPHS[(rr * 1000) % NOISE_GLYPHS.length | 0];
          } else V[i] *= p * 0.3;
        } else if (p - r < 0.06) {
          V[i] = Math.max(V[i], 0.85);
          H[i] = 4;
        }
      }
    }
    if (gl > 0) this.sensorBleed(time, gl);
    return true;
  }

  /**
   * CCD-style sensor bleed: bright cells leak charge down their column. The streak keeps the
   * source colour, drifts to cyan then magenta as it fades, and breaks into coloured noise where it
   * dies. On top: an offset colour ghost and a few torn bands of rows.
   */
  sensorBleed(time, gl) {
    const f = this.field;
    const { cols, rows } = f;
    const V = this.tmpV, H = this.tmpH, Gs = this.tmpG;
    const useB = f.useBg, B = this.tmpB, BH = this.tmpBH;
    const sV = f.v, sH = f.h, sG = f.g, sB = f.b, sBH = f.bh;
    const seed = this.glSeed;
    const tick = Math.floor(time * 20);
    const thr = 0.5;

    // offset colour ghost (RGB split): magenta one cell left, cyan one cell right of bright cells
    if (gl > 0.3) {
      for (let y = 0; y < rows; y++) {
        const r = y * cols;
        for (let x = 1; x < cols - 1; x++) {
          const v = sV[r + x];
          if (v < 0.35) continue;
          const l = r + x - 1, q = r + x + 1;
          if (V[l] < v * 0.4 * gl) {
            V[l] = v * 0.4 * gl;
            H[l] = 3;
            Gs[l] = sG[r + x];
          }
          if (V[q] < v * 0.4 * gl) {
            V[q] = v * 0.4 * gl;
            H[q] = 2;
            Gs[q] = sG[r + x];
          }
        }
      }
    }

    // vertical bleed, column by column
    for (let x = 0; x < cols; x++) {
      const hx = hash1(x * 131 + seed);
      if (hx < 0.25) continue; // not every column leaks
      const decay = 0.86 + 0.12 * hash1(x * 977 + seed); // some columns bleed much longer
      let carry = 0, peak = 0, hue = 0, dist = 0, bleedB = 0, bhue = 0;
      for (let y = 0; y < rows; y++) {
        const i = y * cols + x;
        const src = Math.max(sV[i], useB ? sB[i] : 0);
        if (src > thr) {
          const c = ((src - thr) / (1 - thr)) * gl * 1.15;
          if (c > carry) {
            carry = c;
            peak = c;
            hue = sH[i];
            dist = 0;
            if (useB && sB[i] > 0.3) {
              bleedB = sB[i];
              bhue = sBH[i];
            }
          }
          continue;
        }
        if (carry <= 0) continue;
        carry *= decay;
        dist++;
        if (carry > 0.07) {
          // colour drifts away from the source as the streak runs on
          const hh = dist < 4 ? hue : dist < 10 ? 2 : 3;
          const v = carry * (0.8 + 0.2 * hash1(i + tick * 31));
          if (v > V[i]) {
            V[i] = v;
            H[i] = hh;
            Gs[i] = SMEAR[(hash1(i * 7 + tick) * SMEAR.length) | 0];
          }
          if (useB && bleedB > 0) {
            const b = bleedB * (carry / Math.max(peak, 0.01)) * 0.85;
            if (b > B[i]) {
              B[i] = b;
              BH[i] = dist < 6 ? bhue : hh;
            }
          }
        } else {
          // the streak dies in a burst of coloured noise
          if (peak > 0.25) {
            const len = 2 + ((hash1(x + seed * 3) * 5) | 0);
            for (let k = 0; k < len && y + k < rows; k++) {
              const j = (y + k) * cols + x;
              const h = hash1(j * 13 + tick * 7);
              if (h < 0.75) {
                V[j] = 0.5 + 0.5 * h;
                H[j] = [1, 2, 3, 4][(h * 40) & 3];
                Gs[j] = SPARKLE[(h * 997) % SPARKLE.length | 0];
                if (useB) {
                  B[j] = 0.3 + 0.4 * h;
                  BH[j] = [1, 2, 3][(h * 70) % 3 | 0];
                }
              }
            }
          }
          carry = 0;
          peak = 0;
          bleedB = 0;
        }
      }
    }

    // torn bands: a few groups of rows slide sideways, re-rolled every few frames
    const bands = Math.round(gl * 4);
    const roll = Math.floor(time * 7);
    const tmp = this.tearRow && this.tearRow.length >= cols ? this.tearRow : (this.tearRow = new Float32Array(cols * 3));
    for (let b = 0; b < bands; b++) {
      const r1 = hash1(seed + roll * 17 + b * 101), r2 = hash1(seed + roll * 29 + b * 53);
      const y0 = Math.floor(r1 * rows), hgt = 1 + Math.floor(r2 * 4);
      const shift = Math.round((r2 - 0.5) * 2 * (2 + gl * 8));
      if (!shift) continue;
      for (let y = y0; y < Math.min(rows, y0 + hgt); y++) {
        const r = y * cols;
        for (let x = 0; x < cols; x++) {
          tmp[x] = V[r + x];
          tmp[cols + x] = H[r + x];
          tmp[2 * cols + x] = Gs[r + x];
        }
        for (let x = 0; x < cols; x++) {
          const sx = (((x - shift) % cols) + cols) % cols;
          V[r + x] = tmp[sx];
          H[r + x] = tmp[cols + sx];
          Gs[r + x] = tmp[2 * cols + sx];
        }
        if (useB) {
          const rowB = B.slice(r, r + cols), rowBH = BH.slice(r, r + cols);
          for (let x = 0; x < cols; x++) {
            const sx = (((x - shift) % cols) + cols) % cols;
            B[r + x] = rowB[sx];
            BH[r + x] = rowBH[sx];
          }
        }
      }
    }
  }
}
