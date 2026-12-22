/* /worlds/: the back room of an office that closed in the nineties and was never cleared. One tired lamp over a desk, a
   beige computer still showing static, and floppy disks in front of it, one per layout of this site. Click a disk: it goes into the
   drive, the picture rolls, and that layout loads. The camera follows the pointer: down to the disks, up to the room.
   Everything is built from geometry and canvases here; nothing is downloaded but the thumbnails already on the page.
   The disks are read from the page's own links (a.world), so adding a layout is adding a link: where they lie and where
   the camera stands are both worked out from how many there are and from the shape of the window. */
import * as THREE from "three";

const canvas = document.getElementById("room");
const links = [...document.querySelectorAll("a.world")];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = matchMedia("(pointer: coarse)").matches;
const query = new URLSearchParams(location.search);
const hold = query.has("hold");                           // ?hold: load the disk but stay, to look at the screen
const shotDisk = +(query.get("disk") ?? -1);              // ?disk=N: a close portrait of one disk, for the link-preview pictures; ?disk=9: the whole row
const forceEgg = query.get("egg");                        // ?egg=door|eyes|face: do that one now, and keep doing it
const PLASTIC = ["#34506e", "#23262b", "#8a6f48", "#3d5a44", "#5a4a70", "#6b3d36"];

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch {
  renderer = null;
}
if (renderer && links.length) start();
else document.documentElement.classList.remove("room-wait");

function start() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;                 // only the disks ever move: the frame loop asks for a new map when they do
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.debug.checkShaderErrors = false;              // asking makes the page wait for the compiler, a tenth of a second before the first picture

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#050608");
  scene.fog = new THREE.FogExp2("#050608", 0.1);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 30);

  /* ── small helpers ── */
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const ease = (x) => x * x * (3 - 2 * x), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (t, a, b) => ease(clamp((t - a) / (b - a)));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  /* What things are made of. All of it is one material: a vertex carries its colour and four numbers (how rough, how
     metallic, which substance, how worn its edges are) and the shader does the rest, so the whole room is one draw. */
  const PLASTICS = 0, WOOD = 1, CARD = 2, PAINT = 3, LINO = 4, CLOTH = 5, STEEL = 6, METAL = 7, CLEAN = 8, LIGHT = 9;
  const of = (color, kind = PLASTICS, rough = 0.7, metal = 0, wear = 1) => ({ c: new THREE.Color(color), kind, rough, metal, wear });

  /* everything that never moves goes in here, and is poured into one mesh before the first frame */
  const still = new THREE.Group();
  const add = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const box = (parent, w, h, d, mat, x = 0, y = 0, z = 0) => add(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  /* the same, with its edges eased: nothing made of plastic or wood has a perfectly sharp corner. The eased part is
     also where paint and colour wear off first, so its vertices are marked. */
  const OFF = [-1, -0.414, 0, 0, 0.414, 1], SIGN = [-1, -1, -1, 1, 1, 1];
  const FACES = [[0, 1, 2, 1], [1, 0, 2, -1], [1, 2, 0, 1], [2, 1, 0, -1], [2, 0, 1, 1], [0, 2, 1, -1]];
  const rounded = (w, h, d, r) => {
    const half = [w / 2 - r, h / 2 - r, d / 2 - r], P = new Float32Array(648), N = new Float32Array(648), W = new Float32Array(216), I = new Uint16Array(900);
    const o = [0, 0, 0], s = [0, 0, 0];
    let v = 0, n = 0;
    for (const [a, b, c, f] of FACES) {
      const first = v;
      for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
        o[a] = OFF[i]; o[b] = OFF[j]; o[c] = f;
        s[a] = SIGN[i]; s[b] = SIGN[j]; s[c] = f;
        const l = Math.hypot(o[0], o[1], o[2]);
        for (let k = 0; k < 3; k++) { N[v * 3 + k] = o[k] / l; P[v * 3 + k] = s[k] * half[k] + (o[k] / l) * r; }
        W[v++] = Math.min(1, (1 - 1 / l) * 3.4);
      }
      for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
        const q = first + j * 6 + i;
        I.set([q, q + 1, q + 7, q, q + 7, q + 6], n);
        n += 6;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    g.setAttribute("worn", new THREE.BufferAttribute(W, 1));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    return g;
  };
  const rbox = (parent, w, h, d, mat, x = 0, y = 0, z = 0, r = 0.004) => add(parent, rounded(w, h, d, Math.min(r, w / 2, h / 2, d / 2)), mat, x, y, z);
  const cyl = (parent, rt, rb, h, mat, x = 0, y = 0, z = 0, n = 20) => add(parent, new THREE.CylinderGeometry(rt, rb, h, n), mat, x, y, z);
  const lathe = (parent, pts, mat, x = 0, y = 0, z = 0, n = 32) => add(parent, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n), mat, x, y, z);
  const tube = (parent, pts, r, mat, n = 48, k = 6, closed = false) => add(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed), n, r, k, closed), mat, 0, 0, 0);
  const UP = V(0, 1, 0);
  const rod = (parent, a, b, r, mat, n = 10, r2 = r) => {
    const A = V(...a), B = V(...b), m = cyl(parent, r2, r, A.distanceTo(B), mat, 0, 0, 0, n);
    m.position.copy(A).lerp(B, 0.5);
    m.quaternion.setFromUnitVectors(UP, B.sub(A).normalize());
    return m;
  };
  /* one mesh out of a whole tree of them. `shade` on a group darkens it by place: the back of a shelf gets no light */
  const pour = (root, material, uv = false) => {
    root.updateMatrixWorld(true);
    const lists = [[], []];
    const walk = (o, shade) => {
      shade = o.userData.shade || shade;
      if (o.isMesh) lists[o.castShadow ? 0 : 1].push([o, shade]);
      for (const c of o.children) walk(c, shade);
    };
    walk(root, null);
    const p = V(), nm = new THREE.Matrix3();
    return lists.filter((l) => l.length).map((list) => {
      list.reverse();                                      // the walls were put up first: draw them last, behind everything
      let nv = 0, ni = 0;
      for (const [m] of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), S = new Float32Array(nv * 4), T = uv && new Float32Array(nv * 2), I = new Uint32Array(ni);
      let v = 0, i = 0;
      for (const [m, shade] of list) {
        const g = m.geometry, a = g.attributes, count = a.position.count, { c, rough, metal, kind, wear } = m.material, worn = a.worn?.array;
        const from = a.position.array, up = a.normal.array, M = m.matrixWorld.elements, K = nm.getNormalMatrix(m.matrixWorld).elements;
        if (g.index) { const x = g.index.array; for (let j = 0; j < x.length; j++) I[i++] = x[j] + v; }
        else for (let j = 0; j < count; j++) I[i++] = v + j;
        /* a hundred thousand corners before the first picture: plain numbers here, no vectors */
        for (let j = 0; j < count; j++, v++) {
          const x = from[j * 3], y = from[j * 3 + 1], z = from[j * 3 + 2], q = up[j * 3], r = up[j * 3 + 1], t = up[j * 3 + 2], o = v * 3, w = v * 4;
          P[o] = p.x = M[0] * x + M[4] * y + M[8] * z + M[12];
          P[o + 1] = p.y = M[1] * x + M[5] * y + M[9] * z + M[13];
          P[o + 2] = p.z = M[2] * x + M[6] * y + M[10] * z + M[14];
          const nx = K[0] * q + K[3] * r + K[6] * t, ny = K[1] * q + K[4] * r + K[7] * t, nz = K[2] * q + K[5] * r + K[8] * t, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          N[o] = nx * l; N[o + 1] = ny * l; N[o + 2] = nz * l;
          if (uv) { T[v * 2] = a.uv.array[j * 2]; T[v * 2 + 1] = a.uv.array[j * 2 + 1]; }
          if (!c) continue;
          const f = shade ? shade(p) : 1;
          C[o] = c.r * f; C[o + 1] = c.g * f; C[o + 2] = c.b * f;
          S[w] = rough; S[w + 1] = metal; S[w + 2] = kind; S[w + 3] = worn ? worn[j] * wear : 0;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(P, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
      g.setAttribute("color", new THREE.BufferAttribute(C, 3));
      g.setAttribute("surf", new THREE.BufferAttribute(S, 4));
      if (uv) g.setAttribute("uv", new THREE.BufferAttribute(T, 2));
      g.setIndex(new THREE.BufferAttribute(I, 1));
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = list === lists[0];
      mesh.receiveShadow = true;
      return mesh;
    });
  };
  const paper = (w, h, draw, read = false) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d", { willReadFrequently: read }), w, h);
    return c;
  };

  /* ── the grain of everything: one small tile of noise, looked up at different sizes and stretches.
     r: broad clouds, g: finer ones, b: single specks, a: scratches ── */
  const grain = (() => {
    const N = 256, data = new Uint8Array(N * N * 4), sum = new Float32Array(N * N), X0 = new Uint16Array(N), X1 = new Uint16Array(N), TX = new Float32Array(N);
    const clouds = (ch, sizes, gain) => {
      sum.fill(0);
      let amp = 1, all = 0;
      for (const n of sizes) {
        const l = new Float32Array(n * n), step = n / N;
        for (let i = 0; i < l.length; i++) l[i] = rnd();
        for (let x = 0; x < N; x++) { const f = x * step; X0[x] = f; X1[x] = (X0[x] + 1) % n; TX[x] = ease(f - X0[x]); }
        for (let y = 0, i = 0; y < N; y++) {
          const ty = TX[y], a = X0[y] * n, b = X1[y] * n;
          for (let x = 0; x < N; x++, i++) {
            const x0 = X0[x], x1 = X1[x], tx = TX[x], p = l[a + x0], q = l[b + x0];
            const top = p + (l[a + x1] - p) * tx;
            sum[i] += amp * (top + (q + (l[b + x1] - q) * tx - top) * ty);
          }
        }
        all += amp;
        amp *= gain;
      }
      for (let i = 0; i < sum.length; i++) data[i * 4 + ch] = 255 * clamp((sum[i] / all - 0.5) * 2 + 0.5);
    };
    clouds(0, [4, 8, 16, 32, 64], 0.55);
    clouds(1, [16, 32, 64, 128], 0.62);
    const s = paper(N, N, (g) => {
      for (let i = 0; i < 90; i++) {
        const x = rnd() * N, y = rnd() * N, a = rnd() * 6.3, l = 8 + rnd() * rnd() * 90;
        g.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.75})`;
        g.lineWidth = 0.5 + rnd() * 0.7;
        g.beginPath();
        for (const [ox, oy] of [[0, 0], [-N, 0], [0, -N], [-N, -N]]) { g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 + rnd() * 6, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); }
        g.stroke();
      }
    }, true).getContext("2d").getImageData(0, 0, N, N).data;
    for (let i = 0; i < N * N; i++) { data[i * 4 + 2] = rnd() * 255; data[i * 4 + 3] = s[i * 4 + 3]; }
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  })();
  /* what polished things have to reflect: the room, in a few strokes. Left to right is all the way round: the window in
     the back wall a quarter of the way in, the wall behind you at three quarters, the lamp where the ends meet */
  const around = (() => {
    const c = paper(128, 64, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, 64);
      for (const [o, s] of [[0, "#15171c"], [0.45, "#23262d"], [0.55, "#1c1a18"], [1, "#2a1c10"]]) sky.addColorStop(o, s);
      g.fillStyle = sky;
      g.fillRect(0, 0, 128, 64);
      const spot = (x, y, r, col) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, col); s.addColorStop(1, "transparent"); g.fillStyle = s; g.fillRect(0, 0, 128, 64); };
      spot(28, 24, 14, "rgba(120,150,190,.95)");
      spot(12, 26, 16, "rgba(255,196,120,.9)");
      spot(120, 26, 16, "rgba(255,196,120,.5)");
      spot(96, 27, 26, "rgba(120,110,96,.55)");
      spot(64, 30, 18, "rgba(200,140,80,.35)");
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  })();

  const RW = 6.4, RD = 5.6, RH = 2.7;                    // the room
  const TOP = 0.74, CASE_H = 0.15, CASE_F = 0.09;        // the desk top; height of the computer's case and z of its front face
  const FEET = 5, feet = Array.from({ length: FEET }, () => new THREE.Vector4(0, 0, -9, -9));   // what stands on the desk (x, z, half width, half depth): it is darker around them
  const stands = (i, x, z, w, d) => feet[i].set(x, z, w / 2, d / 2);
  const lit = { value: 1 };                              // how much of the lamp is on
  const near = { tubeAt: { value: V() }, tubeLight: { value: new THREE.Color() }, deskAt: { value: V() }, deskLight: { value: new THREE.Color() } };   // two soft lights with no shadows; where they are, as the eye sees it
  const matter = (extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, dithering: true, ...extra });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { grain: { value: grain }, around: { value: around }, feet: { value: feet }, lit }, near);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 surf; varying vec4 vS; varying vec3 vP, vN;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvS = surf; vP = position; vN = normal;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec4 vS; varying vec3 vP, vN; uniform sampler2D grain, around; uniform vec4 feet[${FEET}]; uniform float lit;
          float cap(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
          float block(vec2 p, vec2 b){ vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }`)
        .replace("#include <shadowmap_pars_fragment>", `#include <shadowmap_pars_fragment>
          uniform vec3 tubeAt, tubeLight, deskAt, deskLight;
          void shed(vec3 n, vec3 e, vec3 l, vec3 c, float a, vec3 f0, inout vec3 flat_, inout vec3 shine){
            c *= saturate(dot(n, l));
            vec3 h = normalize(l + e);
            float nh = saturate(dot(n, h)), lh = saturate(dot(l, h)), a2 = max(a * a, .0004), d = nh * nh * (a2 - 1.) + 1.;
            flat_ += c;
            if (a < .6) shine += c * (f0 + (1. - f0) * pow(1. - lh, 5.)) * a2 / (4. * PI * d * d * max(.1, lh * lh) * (a + .5));
          }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          int K = int(vS.z + .5);
          vec3 an = abs(vN), col = diffuseColor.rgb;
          float up = smoothstep(.5, .92, vN.y), sR = vS.x, sM = vS.y, rise = 0., deep = 1., glowing = 0.;
          /* the surface laid flat, and the grain at two sizes on it */
          vec2 q = an.y > .6 ? vP.xz : an.x > an.z ? vP.zy : vP.xy;
          vec2 uA = q * 2.3, uB = q * 11.;
          if (K == 1) { uA = q * vec2(.7, 4.2); uB = q * vec2(2.1, 27.); }
          else if (K == 3) { uA = q * .33; uB = q * 1.7; }
          else if (K == 4) { uA = q * .4; uB = q * 3.1; }
          else if (K == 5) uB = q * 30.;
          vec4 A = texture2D(grain, uA), B = texture2D(grain, uB);
          float light = dot(col, vec3(.3, .6, .1));
          if (K == 0) {
            /* plastic that was white once: yellower where the sun used to reach it, grubby where hands did */
            float sun = (.35 + .65 * smoothstep(.1, .9, A.r)) * smoothstep(.12, .4, light);
            col *= mix(vec3(1.), vec3(1., .85, .57), sun * .7);
            col *= 1. - .17 * smoothstep(.3, 1., A.g) * (.4 + .6 * B.r) - .13 * smoothstep(.35, .95, B.g) - .06 * smoothstep(.45, .95, texture2D(grain, vec2(q.x * 3.3, q.y * .9)).g) * (1. - up);
            col *= .95 + .1 * B.b;
            col = mix(col, col * .55, B.a * .35 * smoothstep(.1, .3, light));
            col = mix(col, col * 1.35 + .012, vS.w * smoothstep(.35, .7, B.g) * .7);
            sR = clamp(sR + (A.g - .5) * .3 - .12 * vS.w, .15, 1.);
            rise = B.b * .00005 + B.g * .00012;
          } else if (K == 1) {
            /* varnished wood, boards glued side by side */
            float plank = floor(vP.z / .17 + .35), at = abs(fract(vP.z / .17 + .35) - .5);
            if (an.y < .6) { plank = 3.; at = 0.; }
            vec4 G = texture2D(grain, uA + plank * .37);
            float rings = .5 + .5 * sin(q.y * 150. + G.r * 26. + plank * 4.);
            col *= .7 + .5 * G.r;
            col *= .93 + .13 * rings;
            col *= 1. - .3 * smoothstep(.5, .95, texture2D(grain, uB + G.r * .2).g);
            col *= 1. - .55 * smoothstep(.492, .4985, at);
            float bare = clamp(vS.w * .8 * smoothstep(.3, .65, A.g) + .5 * texture2D(grain, q * 3.7).a, 0., 1.);
            col = mix(col, vec3(.21, .145, .09) * (.7 + .5 * B.g), bare * .5);
            sR = clamp(sR + (B.g - .5) * .28 + .3 * bare, .2, 1.);
            rise = rings * .00006 - .00012 * smoothstep(.49, .4985, at) + B.g * .00008;
          } else if (K == 2) {
            /* card and paper: damp got into it, and dried leaving a tide line */
            float wet = A.r * .7 + B.r * .3;
            col *= .8 + .4 * A.g;
            col *= .93 + .14 * B.b;
            col *= 1. - .34 * smoothstep(.5, .54, wet) - .3 * exp(-abs(wet - .52) * 55.);
            rise = B.g * .0003;
          } else if (K == 3) {
            /* two coats of office paint, letting go of the plaster; damp coming down from the ceiling */
            float line = smoothstep(1.105, 1.1, vP.y), damp = texture2D(grain, vec2(q.x * .23 + .1, q.y * .05)).r * .6 + texture2D(grain, vec2(q.x * 1.37, q.y * .07)).g * .4;
            /* the ceiling is laid in tiles: seams, brown rings where it leaked, and here and there no tile at all */
            if (an.y > .6) {
              vec2 c = q / .6, m = abs(fract(c) - .5);
              float h = fract(sin(dot(floor(c), vec2(12.98, 78.23))) * 43758.5);
              damp = A.g * .5 + B.r * .45;
              col *= vec3(.8, .8, .78) * (.85 + .3 * h) * (1. - .75 * smoothstep(.478, .488, max(m.x, m.y)));
              if (h > .9) { col *= .02; damp = 0.; }
            }
            /* a paler patch with a sharp edge: something hung here for years */
            if (vP.z < ${(-RD / 2 + 0.05).toFixed(2)}) col *= 1. + .75 * smoothstep(.003, -.003, block(q - vec2(2.0, 1.93), vec2(.2, .14)));
            col = mix(col, vec3(.052, .085, .075), line);
            col *= 1. - .7 * smoothstep(1.112, 1.108, vP.y) * smoothstep(1.095, 1.099, vP.y);
            col *= .7 + .55 * A.r;
            float gone = smoothstep(.70, .715, A.g * .45 + B.r * .4 + .22 * smoothstep(.5, .0, vP.y) + .12 * smoothstep(.5, .8, damp));
            col = mix(col, vec3(.2, .185, .16) * (.7 + .5 * B.g), gone);
            col *= 1. - .6 * smoothstep(.42, .8, damp) * smoothstep(.9, 2.7, vP.y);
            rise = B.g * .0011 - gone * .0022;
          } else if (K == 4) {
            vec2 t = q / .42, f = abs(fract(t) - .5);
            float odd = mod(floor(t.x) + floor(t.y), 2.);
            col *= mix(.62, 1.05, odd) * (.6 + .7 * A.r) * (.85 + .3 * B.g);
            col *= 1. - .6 * smoothstep(.49, .497, max(f.x, f.y));
            sR = .55 + .4 * A.g;
          } else if (K == 5) {
            col *= .75 + .5 * B.b;
            col *= .8 + .4 * A.r;
            rise = B.g * .0004;
          } else if (K == 6) {
            /* painted steel: chipped where it gets knocked, rust in the chips */
            float chip = smoothstep(.62, .68, B.g * .5 + A.g * .3 + vS.w * .34);
            float rust = smoothstep(.5, .75, A.r + .25 * chip - .1);
            col *= .85 + .3 * A.r;
            col = mix(col, mix(vec3(.24), vec3(.17, .065, .024), rust), chip);
            sR = mix(sR, mix(.42, .95, rust), chip);
            sM = mix(sM, 1. - rust, chip);
            rise = -chip * .0004 + B.b * .00006;
          } else if (K == 7) {
            sR = clamp(sR + (B.g - .5) * .25 + B.a * .15, .08, 1.);
            col *= .85 + .3 * A.r;
          } else if (K == 8) {
            sR = clamp(sR + (A.g - .5) * .25, .1, 1.);
            col = mix(col, col * 1.5 + .02, B.a * .3);
          } else glowing = 1.;
          /* the corners of the room */
          if (K == 3 || K == 4) {
            vec3 dd = min(vP - vec3(${-RW / 2}, 0., ${-RD / 2}), vec3(${RW / 2}, ${RH}, ${RD / 2}) - vP) + an * 9.;
            deep *= .42 + .58 * smoothstep(-.05, .6, min(dd.x, min(dd.y, dd.z)));
          }
          /* and years of dust on whatever faces up, except where somebody's fingers went through it */
          float dust = K < 8 ? up * smoothstep(.12, .8, A.g * .6 + B.r * .3 + .28) : 0.;
          if (K == 7) dust *= .12;
          if (K == 5) dust *= .45;
          if (K == 1 && up > .1) {
            vec2 p = vP.xz;
            vec4 D = texture2D(grain, p * 1.7);
            dust = up * (.5 + .45 * smoothstep(.2, .8, D.r * .7 + texture2D(grain, p * 9.).g * .3));
            for (int i = 0; i < ${FEET}; i++) deep *= 1. - .62 * exp(-max(0., block(p - feet[i].xy, feet[i].zw)) * 42.);
            /* swept clear in front of the keyboard, by a sleeve; and a clean square where something stood until lately */
            float swept = smoothstep(.62, .2, length((p - vec2(.02, .42)) * vec2(1., 1.7)) + .35 * (D.r - .5));
            float left = smoothstep(.003, -.003, block(mat2(.985, .17, -.17, .985) * (p - vec2(-.43, -.17)), vec2(.085, .11)));
            float trail = smoothstep(.012, .006, min(cap(p, vec2(.38, .30), vec2(.52, .38)), min(cap(p, vec2(.385, .325), vec2(.50, .405)), cap(p, vec2(.40, .345), vec2(.475, .42)))));
            dust *= (1. - .85 * swept) * (1. - .9 * left) * (1. - .5 * trail);
          }
          if (K == 0 && abs(vP.y - ${(TOP + CASE_H).toFixed(4)}) < .004) {
            /* four fingers, once, across the top of the case */
            vec2 p = vP.xz;
            p.y += .02 * sin(p.x * 14.);
            float f = min(min(cap(p, vec2(.075, .035), vec2(.185, .03)), cap(p, vec2(.07, .053), vec2(.195, .049))), min(cap(p, vec2(.078, .071), vec2(.188, .068)), cap(p, vec2(.1, .017), vec2(.17, .012))));
            dust *= smoothstep(.0045, .0085, f + .003 * (B.g - .5));
          }
          col = mix(col, vec3(.30, .275, .235) * (.8 + .4 * B.b), dust * .5);
          sR = mix(sR, 1., dust * .8);
          sM *= 1. - dust * .8;
          diffuseColor.rgb = col;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = sR;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = sM;")
        .replace("#include <normal_fragment_maps>", `
          { /* relief: the slope of the grain, tilting the light */
            vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
            float det = dot(px, r1), far = smoothstep(2.6, .8, vViewPosition.z);
            if (K == 3 || K == 2) far = 1.;
            vec3 g = sign(det) * (dFdx(rise) * r1 + dFdy(rise) * r2) * far;
            normal = normalize(abs(det) * normal - g);
          }`)
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= diffuseColor.rgb; totalEmissiveRadiance += glowing * diffuseColor.rgb; if (glowing > 0.) diffuseColor.rgb = vec3(0.);")
        /* the light itself. The library's own sums are exact and slow, and with five lights they are most of the frame:
           this is the same model with the small terms left out, and nothing is worked out for a light that cannot reach */
        .replace("#include <lights_physical_fragment>", "")
        .replace("#include <lights_fragment_maps>", "")
        .replace("#include <lights_fragment_end>", "")
        .replace("#include <lights_fragment_begin>", `
          vec3 P = -vViewPosition, E = normalize(vViewPosition), f0 = mix(vec3(.04), diffuseColor.rgb, sM), flat_ = vec3(0.), shine = vec3(0.);
          float a = sR * sR;
          /* the window, through its panes: spotLights[0], because it is the one with a picture in it */
          vec3 L = normalize(spotLights[0].position - P);
          if (dot(normal, L) > 0.) {
            vec3 at = vSpotLightCoord[0].xyz / vSpotLightCoord[0].w;
            if (all(lessThan(abs(at.xy - .5), vec2(.5)))) {
              float pane = textureLod(spotLightMap[0], at.xy, 0.).r;
              if (pane > .004) shed(normal, E, L, spotLights[0].color * pane * getShadow(spotShadowMap[0], spotLightShadows[0].shadowMapSize, 1., spotLightShadows[0].shadowBias, spotLightShadows[0].shadowRadius, vSpotLightCoord[0]), a, f0, flat_, shine);
            }
          }
          /* the lamp */
          IncidentLight lampLight;
          getSpotLightInfo(spotLights[1], P, lampLight);
          if (lampLight.visible && dot(normal, lampLight.direction) > 0.)
            shed(normal, E, lampLight.direction, lampLight.color * getShadow(spotShadowMap[1], spotLightShadows[1].shadowMapSize, 1., spotLightShadows[1].shadowBias, spotLightShadows[1].shadowRadius, vSpotLightCoord[1]), a, f0, flat_, shine);
          flat_ *= mix(1., deep, .6);
          /* what the screen gives off, and what comes back up off the desk */
          vec3 l = tubeAt - P;
          float d2 = dot(l, l);
          shed(normal, E, l * inversesqrt(d2), tubeLight / (.06 + d2) * smoothstep(9., 0., d2), a, f0, flat_, shine);
          l = deskAt - P;
          d2 = dot(l, l);
          flat_ += deskLight * (.35 + .65 * saturate(dot(normal, l * inversesqrt(d2)))) / (.3 + d2) * smoothstep(40., 0., d2) * deep;
          flat_ += getHemisphereLightIrradiance(hemisphereLights[0], normal) * deep;
          /* and what is left to be seen in anything polished */
          if (sR < .7) {
          vec3 r = inverseTransformDirection(reflect(-E, normal), viewMatrix);
          vec3 seen = textureLod(around, vec2(atan(r.z, r.x) / 6.28318 + .5, asin(clamp(r.y, -1., 1.)) / 3.14159 + .5), sR * 5.).rgb * (.45 + .55 * lit);
          shine += seen * (f0 + (max(vec3(1. - sR), f0) - f0) * pow(1. - saturate(dot(normal, E)), 5.)) * .4 * (1. - dust) * deep;
          }
          reflectedLight.directDiffuse = flat_ * diffuseColor.rgb * (1. - sM) * RECIPROCAL_PI;
          reflectedLight.directSpecular = shine * mix(.5, 1., sM);                          /* nothing here is clean enough to shine as it should */`);
    };
    m.customProgramCacheKey = () => "matter";
    return m;
  };
  const stuff = matter();


  /* ── the room ── */
  const floor = add(still, new THREE.PlaneGeometry(RW, RD), of("#6d6a60", LINO, 0.8), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const shell = new THREE.BoxGeometry(RW, RH + 0.02, RD);
  shell.scale(-1, 1, 1);
  shell.attributes.normal.array.forEach((n, i, a) => { a[i] = -n; });
  add(still, shell, of("#8d8877", PAINT, 0.95), 0, RH / 2 - 0.01, 0).castShadow = false;
  const trim = of("#3b372f", STEEL, 0.6), BACK = -RD / 2;
  box(still, RW, 0.1, 0.03, trim, 0, 0.05, BACK + 0.015);
  box(still, 0.03, 0.1, RD, trim, -RW / 2 + 0.015, 0.05, 0);
  box(still, 0.03, 0.1, RD, trim, RW / 2 - 0.015, 0.05, 0);
  /* a door that has stayed shut, with a line of corridor light under it */
  const door = new THREE.Group();
  door.position.set(1.05, 0, BACK + 0.02);
  still.add(door);
  rbox(door, 0.92, 2.06, 0.04, of("#6b6250", STEEL, 0.6), 0, 1.03, 0, 0.004);
  for (const y of [0.34, 0.78]) rbox(door, 0.66, 0.34, 0.012, of("#625a49", STEEL, 0.6), 0, y, 0.022, 0.005);
  rbox(door, 1.06, 0.08, 0.07, trim, 0, 2.1, 0, 0.006);
  for (const x of [-0.5, 0.5]) rbox(door, 0.07, 2.1, 0.07, trim, x, 1.05, 0, 0.006);
  const brass = of("#a08a58", METAL, 0.42, 0.9);
  rbox(door, 0.05, 0.2, 0.008, brass, 0.38, 1.0, 0.024, 0.003);
  rod(door, [0.38, 1.03, 0.02], [0.38, 1.03, 0.07], 0.008, brass);
  rod(door, [0.385, 1.03, 0.066], [0.28, 1.026, 0.066], 0.008, brass);
  /* its pane of frosted glass, lit by whatever is left on in the corridor, and the gap under it. Now and then somebody
     goes past (see "eggs"): a person in metres, 1.75 tall, walking with a step and a bob, not sliding. */
  const walker = { fx: { value: -5 }, bob: { value: 0 }, face: { value: 0 }, lean: { value: 0 }, hand: { value: 0 }, dir: { value: 1 }, phase: { value: 0 }, there: { value: 1 }, print: { value: 0 } };
  const FLAT = "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";
  const pane = new THREE.ShaderMaterial({
    uniforms: walker,
    vertexShader: FLAT,
    fragmentShader: `
      varying vec2 v; uniform float fx, bob, face, lean, hand, dir, phase, there, print;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float ell(vec2 p, vec2 r){ return (length(p / r) - 1.) * min(r.x, r.y); }
      float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
      float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
      void main(){
        vec3 col = vec3(.026, .031, .036) * (.45 + 1.1 * v.y * v.y) * (.9 + .2 * hash(floor(v * vec2(90., 130.))));
        /* where this point of the glass is, in the walker's own metres (x from their spine, y from the floor) */
        vec2 w = vec2((v.x - .5) * .52 - fx, v.y * .72 + 1.14);
        vec2 p = (w - vec2(0., 1.5 + bob)) / (1. + .12 * lean) + vec2(0., 1.5);
        /* side-on while walking: a narrow trunk, the head carried a little ahead of it. Square-on once they turn */
        float side = 1. - face;
        float head = ell(p - vec2(dir * .035 * side, 1.635), vec2(mix(.098, .088, face), .118));
        head = smin(head, ell(p - vec2(dir * .11 * side, 1.615), vec2(.022, .02)), .03);           /* a nose, in profile */
        float neck = rbox(p - vec2(dir * .012 * side, 1.5), vec2(mix(.05, .046, face), .07), .02);
        float trunk = rbox(p - vec2(-dir * .01 * side, 1.12), vec2(mix(.125, .2, face), .33), mix(.1, .075, face));
        trunk = smin(trunk, ell(p - vec2(0., 1.4), vec2(mix(.13, .235, face), .07)), .05);          /* shoulders */
        /* the near arm swings against the step */
        float sw = sin(phase) * .16 * side;
        float arm = cap(p, vec2(-dir * .01, 1.4), vec2(sw, 1.12), .045);
        float d = smin(smin(smin(head, neck, .03), trunk, .04), arm, .03);
        float soft = mix(.05, .02, lean);                                                          /* closer to the glass, sharper */
        float dark = smoothstep(soft, -soft, d) * mix(.78, .94, lean);
        /* a hand laid flat on the glass: the only thing in focus */
        vec2 q = w - vec2(.15, 1.43);
        float hd = rbox(q, vec2(.04, .046), .02);
        for (int i = 0; i < 4; i++){
          float fi = float(i);
          hd = smin(hd, cap(q, vec2(-.03 + fi * .02, .035), vec2(-.036 + fi * .024, .1 + .02 * sin(fi * 1.3 + .6)), .0088), .008);
        }
        hd = smin(hd, cap(q, vec2(-.035, -.015), vec2(-.078, .028), .011), .01);
        float fore = cap(w, vec2(.15, 1.4), vec2(.1, 1.12), .042);
        float palm = smoothstep(.007, -.004, hd);
        dark = max(dark, hand * max(palm * .95, smoothstep(.035, -.03, fore) * .8)) * there;
        /* and what the hand leaves on the glass once there is nobody there to have left it */
        dark = max(dark, print * smoothstep(.012, -.006, hd) * (.75 + .25 * hash(floor(v * vec2(160., 220.)))));
        col *= 1. - dark;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
    fog: false,
  });
  /* the line of light under the door, and the shadows of two feet crossing it */
  const sill = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.02), new THREE.ShaderMaterial({
    uniforms: walker,
    vertexShader: FLAT,
    fragmentShader: `
      varying vec2 v; uniform float fx, face, phase, there;
      void main(){
        float x = (v.x - .5) * .86 - fx, side = 1. - face;
        /* each foot is planted while the other swings past it; a lifted foot throws a paler shadow */
        float a = .17 * sin(phase) * side + .085 * face, b = -.17 * sin(phase) * side - .085 * face;
        float s = max(smoothstep(.1, .04, abs(x - a)) * (1. - .45 * max(0., cos(phase)) * side), smoothstep(.1, .04, abs(x - b)) * (1. - .45 * max(0., -cos(phase)) * side));
        vec3 col = vec3(.56, .37, .15) * (.7 + .3 * sin(v.x * 3.14159)) * (1. - .93 * s * there);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
    fog: false,
  }));
  sill.position.set(1.05, 0.01, BACK + 0.051);
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.72), pane);
  glassPane.position.set(1.05, 1.5, BACK + 0.042);
  scene.add(sill, glassPane);
  for (const y of [1.125, 1.875]) rbox(door, 0.58, 0.03, 0.03, trim, 0, y, 0.03);
  for (const x of [-0.275, 0.275]) rbox(door, 0.03, 0.75, 0.03, trim, x, 1.5, 0.03);

  /* ── the window: glass nobody has washed, a blind let down over it years ago, and what is left of the light outside ── */
  const WX = -0.3, WY = 1.8, WW = 0.98, WH = 1.0;
  const clock = { value: 0 };                            // seconds, for the dust
  const dirty = new THREE.Mesh(new THREE.PlaneGeometry(WW, WH), new THREE.ShaderMaterial({
    uniforms: { grain: { value: grain } },
    vertexShader: FLAT,
    fragmentShader: `
      varying vec2 v; uniform sampler2D grain;
      void main(){
        float film = texture2D(grain, v * vec2(.9, .7)).r, runs = texture2D(grain, vec2(v.x * 2.3, v.y * .16)).g, specks = texture2D(grain, v * 3.1).g;
        vec2 e = min(fract(v * vec2(2., 2.)), 1. - fract(v * vec2(2., 2.)));                       /* thicker in the corners of each pane */
        float dirt = clamp(.25 + .5 * film + .35 * smoothstep(.4, .8, runs) + .5 * exp(-min(e.x, e.y) * 14.) - .2 * specks, 0., 1.);
        vec3 col = mix(vec3(.075, .094, .115), vec3(.013, .015, .014), dirt) * (.55 + .6 * v.y);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
    fog: false,
  }));
  dirty.position.set(WX, WY, BACK + 0.012);
  scene.add(dirty);
  const sash = of("#6f6a5c", STEEL, 0.7);
  for (const x of [-1, 1]) rbox(still, 0.07, WH + 0.1, 0.07, sash, WX + x * (WW / 2 + 0.03), WY, BACK + 0.035, 0.006);
  for (const y of [-1, 1]) rbox(still, WW + 0.12, 0.07, 0.07, sash, WX, WY + y * (WH / 2 + 0.03), BACK + 0.035, 0.006);
  rbox(still, 0.034, WH, 0.04, sash, WX, WY, BACK + 0.03, 0.005);
  rbox(still, WW, 0.03, 0.036, sash, WX, WY, BACK + 0.028, 0.005);
  rbox(still, 0.012, 0.09, 0.02, brass, WX + 0.012, WY - 0.09, BACK + 0.055, 0.004);
  const LEDGE = WY - WH / 2 - 0.045;
  rbox(still, WW + 0.3, 0.035, 0.2, sash, WX, LEDGE - 0.0175, BACK + 0.1, 0.006);

  /* the blind: two slats gone, a few bent, and the bottom of it let go on one side */
  {
    const slat = of("#8b846e", STEEL, 0.65), cord = of("#6b6552", CLOTH, 0.9), top = WY + WH / 2 - 0.02, N = 29, z = BACK + 0.092;
    rbox(still, WW + 0.02, 0.035, 0.04, slat, WX, top + 0.012, z, 0.004);
    for (let i = 1; i < N; i++) {
      if (i === 11 || i === 12 || i === 19) continue;
      const y = top - i * 0.034, drop = Math.max(0, i - 21) * 0.018, kink = { 8: -0.05, 10: -0.13, 13: 0.09, 18: -0.1, 20: 0.07 }[i] || 0, tilt = 0.82 + (rnd() - 0.5) * 0.16;
      /* a bent one is two halves that no longer meet straight */
      const at = kink ? (i % 2 ? -0.16 : 0.2) : 0, L = WW / 2;
      for (const [a, b, r] of kink ? [[-L, at, kink], [at, L, -kink * 0.8]] : [[-L, L, 0]]) {
        const m = box(still, b - a, 0.0014, 0.032, slat, WX + (a + b) / 2, y - drop * 0.5 - Math.abs(r) * (b - a) * 0.5, z);
        m.rotation.set(tilt, 0, r + (drop ? -drop / WW : 0) + (rnd() - 0.5) * 0.006, "ZYX");
      }
    }
    for (const x of [-0.33, 0.33]) rod(still, [WX + x, top, z + 0.017], [WX + x, top - (N - 1) * 0.034 - (x > 0 ? 0.12 : 0), z + 0.017], 0.0011, cord, 4);
    rod(still, [WX + 0.43, top, z + 0.024], [WX + 0.445, top - 0.72, z + 0.03], 0.0014, cord, 4);
    cyl(still, 0.004, 0.007, 0.03, slat, WX + 0.445, top - 0.735, z + 0.03, 8);
  }

  /* ── shelving: cartons that took in water, binders, and machines nobody came back for ── */
  const steel = of("#4d5355", STEEL, 0.62, 0.2), tape = of("#7d6a44", CLEAN, 0.55);
  const card = ["#8a6d49", "#7a5f40", "#91774f", "#6c5439"].map((c) => of(c, CARD, 0.95));
  /* a carton that has carried weight in the damp: its lid dips, its sides belly out, one corner is crushed */
  const slack = (w, h, d) => {
    const g = new THREE.BoxGeometry(w, h, d, 5, 3, 5), p = g.attributes.position, dip = 0.012 + rnd() * 0.04, lean = (rnd() - 0.5) * 0.09, cx = rnd() < 0.5 ? -1 : 1, crush = 0.02 + rnd() * 0.05;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = (2 * x) / w, v = (2 * y) / h, s = (2 * z) / d, belly = (1 - v * v) * 0.035, top = Math.max(0, v);
      p.setXYZ(i, x * (1 + belly) + lean * (y + h / 2), y - top * (dip * (1 - u * u) * (1 - 0.6 * s * s) + crush * Math.max(0, (u * cx + s) / 2) ** 3), z * (1 + belly));
    }
    g.computeVertexNormals();
    return g;
  };
  const carton = (g, w, h, d, x, y, z, turn = 0) => {
    const mat = card[Math.floor(rnd() * card.length)], b = add(g, slack(w, h, d), mat, x, y + h / 2, z);
    b.rotation.y = turn;
    if (rnd() < 0.35) for (const s of [-1, 1]) box(b, w * 0.96, 0.003, d * 0.46, mat, 0, h / 2 + 0.012, s * d * 0.62).rotation.x = s * (0.5 + rnd() * 0.5);   // left open
    else if (rnd() < 0.7) box(b, 0.046, h * 0.3, 0.003, tape, 0, h * 0.3, d / 2 + 0.004).castShadow = false;
    if (rnd() < 0.6) box(b, w * 0.26, h * 0.2, 0.002, of("#a39a80", CARD, 0.9), w * 0.2, -h * 0.14, d / 2 + 0.006).castShadow = false;
    return b;
  };
  const BOARDS = [0.12, 0.62, 1.12, 1.62, 2.02];
  const shelving = (x, z, ry, w, kept) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const s = Math.sin(ry), c = Math.cos(ry);
    g.userData.shade = (p) => 0.3 + 0.7 * clamp(((p.x - x) * s + (p.z - z) * c + 0.24) / 0.46);     // darker toward the back
    for (const px of [-w / 2, w / 2]) for (const pz of [-0.22, 0.22]) {
      rbox(g, 0.04, 2.08, 0.036, steel, px, 1.04, pz, 0.004);
      if (pz > 0) for (let y = 0.2; y < 2; y += 0.1) box(g, 0.01, 0.028, 0.002, of("#0b0c0d", CLEAN), px, y, pz + 0.018).castShadow = false;
    }
    BOARDS.forEach((y, i) => {
      rbox(g, w, 0.032, 0.48, steel, 0, y - 0.004, 0, 0.005);
      if (kept?.[i]) kept[i](g, y + 0.012);
      else if (y < 1.9) {
        let cx = -w / 2 + 0.06;
        while (cx < w / 2 - 0.2) {
          const bw = 0.22 + rnd() * 0.22, bh = 0.16 + rnd() * 0.22;
          if (rnd() < 0.8 && cx + bw < w / 2 - 0.04) carton(g, bw, bh, 0.28 + rnd() * 0.12, cx + bw / 2, y + 0.012, 0.02 + (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.16);
          cx += bw + 0.03 + rnd() * 0.1;
        }
      }
    });
    still.add(g);
  };
  const black = of("#17181a", PLASTICS, 0.55), darkHole = of("#08090a", CLEAN, 0.9), chrome = of("#8d8e88", METAL, 0.42, 1);
  /* lever-arch files, standing, leaning, or gone over */
  const covers = ["#26282a", "#3a4148", "#2b3a34", "#46302a", "#26282a", "#55503f"].map((c) => of(c, CARD, 0.85)), label0 = of("#a89f86", CARD, 0.95);
  const binder = (g, i, x, y, z, lean = 0, flat = false) => {
    const b = new THREE.Group();
    box(b, 0.068, 0.315, 0.27, covers[i % covers.length]);
    if (i % 4 !== 2) box(b, 0.044, 0.12, 0.001, label0, 0, 0.055, 0.1355).castShadow = false;
    cyl(b, 0.012, 0.012, 0.002, darkHole, 0, -0.095, 0.1355, 14).rotation.x = Math.PI / 2;
    b.position.set(x, y + (flat ? 0.034 : 0.1575 * Math.cos(lean) + 0.034 * Math.abs(Math.sin(lean))), z);
    b.rotation.z = flat ? Math.PI / 2 : lean;
    if (flat) b.rotation.y = lean;
    g.add(b);
  };
  /* beige machines, dead: a monitor with nothing behind the glass, and the case it stood on */
  const old = of("#8d7f58", PLASTICS, 0.72), oldDk = of("#6f6446", PLASTICS, 0.75), deadGlass = of("#0b0f0e", CLEAN, 0.22);
  const deadTube = (g, x, y, z, turn, k = 1) => {
    const m = new THREE.Group(), back = new THREE.BoxGeometry(0.33, 0.28, 0.24);
    for (let i = 0, p = back.attributes.position; i < p.count; i++) if (p.getZ(i) < 0) { p.setX(i, p.getX(i) * 0.6); p.setY(i, p.getY(i) * 0.6); }
    back.computeVertexNormals();
    rbox(m, 0.36, 0.32, 0.1, old, 0, 0.2, 0.08, 0.012);
    add(m, back, oldDk, 0, 0.2, -0.08);
    rbox(m, 0.285, 0.225, 0.006, black, 0, 0.215, 0.13, 0.002);
    const glass = add(m, new THREE.SphereGeometry(0.62, 16, 10, Math.PI / 2 - 0.215, 0.43, Math.PI / 2 - 0.17, 0.34), deadGlass, 0, 0.215, -0.482);
    glass.castShadow = false;
    for (let i = 0; i < 4; i++) cyl(m, 0.006, 0.006, 0.006, oldDk, 0.05 + i * 0.026, 0.068, 0.132, 12).rotation.x = Math.PI / 2;
    cyl(m, 0.09, 0.11, 0.04, oldDk, 0, 0.02, 0, 24);
    m.position.set(x, y, z);
    m.rotation.y = turn;
    m.scale.setScalar(k);
    g.add(m);
  };
  const deadCase = (g, x, y, z, turn) => {
    const m = new THREE.Group();
    rbox(m, 0.43, 0.145, 0.41, old, 0, 0.0725, 0, 0.007);
    rbox(m, 0.422, 0.13, 0.008, oldDk, 0, 0.0725, 0.206, 0.003);
    for (const [w, h, px, py] of [[0.15, 0.04, 0.115, 0.045], [0.15, 0.04, 0.115, 0.095]]) { rbox(m, w, h, 0.006, old, px, py, 0.21, 0.002); box(m, w * 0.86, 0.004, 0.003, darkHole, px, py + 0.004, 0.2135).castShadow = false; }
    for (let i = 0; i < 7; i++) box(m, 0.007, 0.05, 0.002, darkHole, -0.18 + i * 0.016, 0.06, 0.2105).castShadow = false;
    m.position.set(x, y, z);
    m.rotation.y = turn;
    g.add(m);
  };
  const wire = of("#141416", PLASTICS, 0.7);
  shelving(-1.88, BACK + 0.3, 0, 1.74, [
    null,
    (g, y) => {
      deadTube(g, 0.55, y, 0.02, -0.16);
      tube(g, [[0.5, y + 0.12, -0.1], [0.3, y + 0.02, 0.1], [0.28, y + 0.01, 0.22], [0.27, y - 0.08, 0.262], [0.29, y - 0.26, 0.255], [0.33, y - 0.36, 0.26]], 0.0036, wire, 40);
      box(g, 0.03, 0.045, 0.022, wire, 0.335, y - 0.38, 0.26).rotation.z = 0.2;
      carton(g, 0.38, 0.29, 0.36, 0.1, y, 0.03, -0.08);
      carton(g, 0.42, 0.24, 0.36, -0.38, y, 0.02, 0.07);
    },
    (g, y) => {
      let x = 0.02;
      for (let i = 0; i < 7; i++) { binder(g, i, x, y, 0.06 + (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.02); x += 0.0705; }
      binder(g, 3, x + 0.045, y, 0.05, 0.34);
      binder(g, 7, 0.74, y, 0.06, 0.2, true);
      carton(g, 0.36, 0.27, 0.36, -0.27, y, 0.02, 0.05);
      carton(g, 0.32, 0.31, 0.34, -0.66, y, 0.03, -0.1);
    },
    (g, y) => {
      deadCase(g, 0.52, y, 0.02, 0.09);
      deadCase(g, 0.5, y + 0.146, 0.0, -0.06);
      carton(g, 0.4, 0.22, 0.36, 0.0, y, 0.04, 0.12);
      carton(g, 0.36, 0.26, 0.36, -0.52, y, 0.02, -0.05);
    },
    (g, y) => {
      carton(g, 0.44, 0.24, 0.38, -0.34, y, 0.0, 0.14);
      binder(g, 4, 0.42, y, 0.05, -0.3, true);
      binder(g, 1, 0.44, y + 0.069, 0.04, 0.1, true);
    },
  ]);
  shelving(RW / 2 - 0.3, 0.2, -Math.PI / 2, 1.8);
  shelving(-RW / 2 + 0.3, -0.75, Math.PI / 2, 1.8);
  for (const [x, y, z, w, h, d, r] of [[2.42, 0, -1.2, 0.48, 0.36, 0.42, 0.2], [2.36, 0.35, -1.22, 0.4, 0.28, 0.36, -0.2], [-1.75, 0, 0.5, 0.44, 0.34, 0.36, -0.4], [2.3, 0, 0.2, 0.36, 0.3, 0.3, 0.1]]) carton(still, w, h, d, x, y, z, r);
  /* more of the machines, stacked on the floor on the way out and left there */
  deadCase(still, 1.86, 0, -1.02, -0.3);
  deadCase(still, 1.88, 0.146, -1.04, -0.22);
  deadCase(still, 1.85, 0.292, -1.0, -0.38);
  deadTube(still, 1.86, 0.438, -1.02, -0.5);
  tube(still, [[1.8, 0.5, -1.15], [1.62, 0.42, -0.98], [1.6, 0.2, -0.86], [1.5, 0.012, -0.8], [1.2, 0.006, -0.95], [1.32, 0.006, -1.25]], 0.004, wire, 50);
  /* paper on the floor */
  for (const [x, z, a] of [[-0.8, -1.5, 0.4], [-0.62, -1.9, 1.3], [-1.0, -1.1, 2.2], [0.7, -1.6, 0.2], [0.95, -1.95, 1.0], [1.25, -1.5, 2.6], [1.5, -2.1, 0.7], [0.35, -2.2, 1.9]]) { const m = box(still, 0.21, 0.0012, 0.297, of(a > 1 ? "#8f866e" : "#a1977c", CARD, 0.95), x, 0.003 + a * 0.001, z); m.rotation.y = a; m.castShadow = false; }

  /* a filing cabinet that was being emptied when somebody stopped: one drawer out, folders still in it */
  const cab = new THREE.Group();
  const green = of("#5a6058", STEEL, 0.62, 0.15), folder = ["#8d7c54", "#7c6d4b", "#998a64"].map((c) => of(c, CARD, 0.95));
  rbox(cab, 0.5, 1.28, 0.6, green, 0, 0.64, 0, 0.008);
  for (const [y, out, a] of [[0.24, 0, 0.004], [0.65, 0.012, -0.012], [1.06, 0.36, 0.006]]) {
    const d = new THREE.Group();
    rbox(d, 0.46, 0.38, 0.016, green, 0, 0, 0, 0.005);
    rbox(d, 0.13, 0.018, 0.022, chrome, 0, 0.06, 0.018, 0.005);
    rbox(d, 0.09, 0.036, 0.004, label0, 0, 0.115, 0.009, 0.001);
    if (out > 0.1) {
      for (const x of [-0.215, 0.215]) box(d, 0.006, 0.24, out, green, x, -0.05, -out / 2);
      box(d, 0.43, 0.006, out, green, 0, -0.16, -out / 2);
      for (let i = 0; i < 9; i++) { const l = box(d, 0.4, 0.235 + (i % 3) * 0.012, 0.004, folder[i % 3], (rnd() - 0.5) * 0.012, -0.03 + (rnd() - 0.5) * 0.02, -0.05 - i * 0.032); l.rotation.x = -0.12 - rnd() * 0.14; }
    }
    d.position.set(0, y, 0.302 + out);
    d.rotation.z = a;
    cab.add(d);
  }
  deadTube(cab, 0.02, 1.28, 0.05, 0.28, 0.95);
  tube(cab, [[-0.1, 1.42, -0.1], [-0.22, 1.3, 0.0], [-0.262, 1.24, 0.02], [-0.265, 0.9, 0.05], [-0.27, 0.55, 0.0]], 0.0036, wire, 36);
  cab.position.set(2.04, 0, BACK + 0.32);
  still.add(cab);
  /* a light fitting that came away at one end and hangs by its cable */
  {
    const l = new THREE.Group(), white = of("#77756a", STEEL, 0.6), dead = of("#5f625c", CLEAN, 0.4);
    rbox(l, 1.22, 0.05, 0.15, white, 0, 0, 0, 0.006);
    for (const z of [-0.036, 0.036]) { const t = cyl(l, 0.013, 0.013, 1.16, dead, 0, -0.042, z, 10); t.rotation.z = Math.PI / 2; }
    for (const x of [-0.59, 0.59]) box(l, 0.02, 0.05, 0.11, white, x, -0.04, 0);
    l.position.set(0.12, RH - 0.24, -1.35);
    l.rotation.set(0.1, 0.12, -0.34);
    still.add(l);
    tube(still, [[0.62, RH, -1.42], [0.6, RH - 0.14, -1.4], [0.52, RH - 0.3, -1.39], [0.44, RH - 0.33, -1.39]], 0.005, wire, 24);
  }
  /* a clock over the door, stopped */
  const CLOCK = V(1.05, 2.36, BACK + 0.03), enamel = of("#8f8870", CLEAN, 0.5), ink = of("#1c1b18", CLEAN, 0.7);
  cyl(still, 0.135, 0.14, 0.05, of("#22262a", STEEL, 0.5), CLOCK.x, CLOCK.y, CLOCK.z, 40).rotation.x = Math.PI / 2;
  cyl(still, 0.122, 0.122, 0.004, enamel, CLOCK.x, CLOCK.y, CLOCK.z + 0.025, 40).rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; box(still, i % 3 ? 0.004 : 0.008, i % 3 ? 0.012 : 0.02, 0.001, ink, CLOCK.x + Math.sin(a) * 0.106, CLOCK.y + Math.cos(a) * 0.106, CLOCK.z + 0.0275).rotation.z = -a; }
  for (const [a, l, w] of [[5.72, 0.062, 0.009], [4.05, 0.092, 0.006], [2.2, 0.1, 0.0026]]) box(still, w, l, 0.001, ink, CLOCK.x + Math.sin(a) * l * 0.4, CLOCK.y + Math.cos(a) * l * 0.4, CLOCK.z + 0.03).rotation.z = -a;

  /* ── where the disks lie: in rows, `per` to a row, each row set off against the one before ── */
  const spread = (per, dx, z) => {
    const rows = Math.ceil(links.length / per), out = [];
    for (let r = 0, left = links.length, was = 0; r < rows; r++) {
      const n = Math.ceil(left / (rows - r)), off = n === was ? dx * (r % 2 ? 0.25 : -0.25) : 0;
      for (let i = 0; i < n; i++) out.push([(i - (n - 1) / 2) * dx + off, z + r * 0.112]);
      left -= n;
      was = n;
    }
    return out;
  };
  const WIDE = spread(7, links.length > 6 ? 0.125 : 0.135, 0.378), TALL = spread(3, 0.122, 0.366);
  const EDGE = Math.max(...WIDE.map((d) => d[1]), ...TALL.map((d) => d[1])) + 0.098;          // the front edge of the desk, past the last row

  /* ── the desk: a drawer pedestal on the left, a panel leg on the right ── */
  const oak = of("#48331f", WOOD, 0.55), oakDk = of("#35241a", WOOD, 0.62);
  const DB = -0.4, DD = EDGE - DB, DZ = (EDGE + DB) / 2;
  rbox(still, 1.6, 0.036, DD, oak, 0, TOP - 0.018, DZ, 0.007);
  rbox(still, 0.42, TOP - 0.1, DD - 0.12, oakDk, -0.56, (TOP - 0.1) / 2 + 0.06, DZ, 0.005);
  for (let i = 0; i < 3; i++) {
    const y = 0.17 + i * 0.2;
    rbox(still, 0.38, 0.185, 0.02, oak, -0.56, y, EDGE - 0.055, 0.004);
    rbox(still, 0.12, 0.012, 0.014, chrome, -0.56, y + 0.045, EDGE - 0.038, 0.004);
  }
  box(still, 0.4, 0.06, DD - 0.16, black, -0.56, 0.03, DZ);
  rbox(still, 0.03, TOP - 0.036, DD - 0.1, oakDk, 0.76, (TOP - 0.036) / 2, DZ, 0.004);
  box(still, 1.08, 0.36, 0.018, oakDk, 0.2, TOP - 0.22, -0.3);

  /* ── the chair, pushed back and left where it stopped ── */
  const chair = new THREE.Group(), cloth = of("#3b3f3a", CLOTH, 1), hard = of("#1d1e20", PLASTICS, 0.5);
  rbox(chair, 0.48, 0.09, 0.47, cloth, 0, 0.47, 0, 0.04);
  rbox(chair, 0.46, 0.025, 0.45, hard, 0, 0.42, 0, 0.01);
  const back = new THREE.Group();
  rbox(back, 0.44, 0.5, 0.075, cloth, 0, 0.3, 0, 0.035);
  rbox(back, 0.42, 0.46, 0.02, hard, 0, 0.3, -0.035, 0.01);
  back.position.set(0, 0.56, -0.23);
  back.rotation.x = -0.14;
  chair.add(back);
  rbox(chair, 0.06, 0.24, 0.03, hard, 0, 0.5, -0.24, 0.01);
  for (const x of [-0.27, 0.27]) {
    rbox(chair, 0.05, 0.03, 0.28, hard, x, 0.68, -0.02, 0.012);
    rbox(chair, 0.025, 0.2, 0.03, hard, x, 0.58, 0.04, 0.008);
  }
  cyl(chair, 0.022, 0.022, 0.2, chrome, 0, 0.31, 0, 12);
  cyl(chair, 0.032, 0.032, 0.14, hard, 0, 0.17, 0, 12);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const leg = rbox(chair, 0.3, 0.028, 0.04, hard, Math.cos(a) * 0.16, 0.09, Math.sin(a) * 0.16, 0.01);
    leg.rotation.y = -a;
    leg.rotation.z = -0.1;
    cyl(chair, 0.027, 0.027, 0.035, black, Math.cos(a) * 0.3, 0.027, Math.sin(a) * 0.3, 12).rotation.set(Math.PI / 2, 0, a + 0.6);
  }
  chair.position.set(1.18, 0, -1.55);
  chair.rotation.y = 0.7;
  still.add(chair);

  /* ── the computer ── */
  const beige = of("#a89d7c", PLASTICS, 0.62), beigeDk = of("#857a5e", PLASTICS, 0.7), beigeLt = of("#ada283", PLASTICS, 0.6), slotMat = of("#0c0c0b", CLEAN, 0.9);
  const grey = of("#7f7b71", PLASTICS, 0.6), badge = of("#8d98a2", METAL, 0.35, 0.8);
  const glow = (c) => of(c, LIGHT);
  const pc = new THREE.Group();
  still.add(pc);
  const flat = (...a) => { const m = box(pc, ...a); m.castShadow = false; return m; };
  rbox(pc, 0.46, CASE_H - 0.008, 0.42, beige, 0, TOP + 0.008 + (CASE_H - 0.008) / 2, CASE_F - 0.21, 0.006);
  for (const x of [-0.19, 0.19]) for (const z of [-0.03, -0.36]) box(pc, 0.03, 0.008, 0.03, slotMat, x, TOP + 0.004, CASE_F + z);
  /* the front: a plate with grooves across it, vents, the switches, and the two drives */
  rbox(pc, 0.452, CASE_H - 0.02, 0.008, beigeLt, 0, TOP + 0.008 + (CASE_H - 0.008) / 2, CASE_F, 0.003);
  const F = CASE_F + 0.0045;
  for (let i = 0; i < 4; i++) flat(0.24, 0.0014, 0.001, beigeDk, -0.1, TOP + 0.118 + i * 0.006, F);
  for (let i = 0; i < 9; i++) flat(0.007, 0.046, 0.001, slotMat, -0.2 + i * 0.016, TOP + 0.045, F);
  rbox(pc, 0.026, 0.02, 0.006, beigeDk, -0.035, TOP + 0.09, F, 0.002);                                               // power
  rbox(pc, 0.012, 0.008, 0.005, grey, -0.035, TOP + 0.064, F, 0.002);                                                // reset
  rbox(pc, 0.012, 0.008, 0.005, grey, -0.015, TOP + 0.064, F, 0.002);                                                // turbo
  flat(0.006, 0.006, 0.003, glow("#6fcf62"), -0.035, TOP + 0.048, F + 0.001);
  flat(0.006, 0.006, 0.003, glow("#d98a2b"), -0.015, TOP + 0.048, F + 0.001);
  flat(0.034, 0.018, 0.002, slotMat, -0.075, TOP + 0.088, F);                                                        // the speed display: 33, in seven segments
  for (const x of [-0.083, -0.068]) {
    for (const y of [-0.005, 0, 0.005]) flat(0.0068, 0.0013, 0.001, glow("#e2561f"), x, TOP + 0.088 + y, F + 0.0012);
    for (const y of [-0.0025, 0.0025]) flat(0.0013, 0.0042, 0.001, glow("#e2561f"), x + 0.0034, TOP + 0.088 + y, F + 0.0012);
  }
  rbox(pc, 0.03, 0.007, 0.002, badge, -0.19, TOP + 0.094, F, 0.001);
  for (const z of [0, 1, 2, 3, 4, 5, 6]) for (const s of [-1, 1]) flat(0.001, 0.05, 0.005, slotMat, s * 0.2302, TOP + 0.075, CASE_F - 0.1 - z * 0.014);
  /* the 5.25" drive nobody has used since: a slot and a latch */
  rbox(pc, 0.152, 0.044, 0.006, beigeDk, 0.115, TOP + 0.043, F - 0.001, 0.002);
  flat(0.138, 0.005, 0.004, slotMat, 0.115, TOP + 0.045, F + 0.001);
  rbox(pc, 0.03, 0.012, 0.012, beige, 0.115, TOP + 0.047, F + 0.006, 0.003).rotation.z = 0.02;
  flat(0.006, 0.004, 0.003, of("#2a2416", CLEAN), 0.058, TOP + 0.03, F + 0.002);
  /* the 3.5" drive */
  const SLOT = V(0.115, TOP + 0.103, CASE_F);
  rbox(pc, 0.112, 0.034, 0.006, beigeDk, SLOT.x, SLOT.y - 0.004, F - 0.001, 0.002);
  flat(0.096, 0.012, 0.003, grey, SLOT.x, SLOT.y, F + 0.0015);
  flat(0.093, 0.0055, 0.005, slotMat, SLOT.x, SLOT.y, F + 0.001);
  rbox(pc, 0.014, 0.008, 0.008, beige, SLOT.x + 0.036, SLOT.y - 0.014, F + 0.003, 0.002);                             // eject
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.004, 0.003), new THREE.MeshBasicMaterial({ color: "#2a2416" }));
  led.position.set(SLOT.x - 0.04, SLOT.y - 0.014, F + 0.002);
  scene.add(led);
  /* the monitor: a swivel foot, a frame around the glass, and the tube tapering away behind it */
  const MON_F = 0.04, SCR_Y = TOP + CASE_H + 0.2, OW = 0.3, OH = 0.228, GY = SCR_Y + 0.008, MON_T = GY + OH / 2 + 0.045;
  cyl(pc, 0.115, 0.125, 0.016, beigeDk, 0, TOP + CASE_H + 0.008, -0.13, 36);
  cyl(pc, 0.07, 0.095, 0.03, beige, 0, TOP + CASE_H + 0.028, -0.13, 28);
  rbox(pc, 0.4, 0.046, 0.05, beige, 0, GY + OH / 2 + 0.022, MON_F - 0.025, 0.008);
  rbox(pc, 0.4, 0.064, 0.05, beige, 0, GY - OH / 2 - 0.031, MON_F - 0.025, 0.008);
  for (const x of [-1, 1]) rbox(pc, 0.052, OH + 0.02, 0.05, beige, x * (OW / 2 + 0.025), GY, MON_F - 0.025, 0.008);
  for (const [w, h, x, y] of [[OW + 0.004, 0.006, 0, OH / 2 + 0.002], [OW + 0.004, 0.006, 0, -OH / 2 - 0.002], [0.006, OH, OW / 2 + 0.002, 0], [0.006, OH, -OW / 2 - 0.002, 0]]) flat(w, h, 0.03, slotMat, x, GY + y, MON_F - 0.017);
  const MCY = GY - 0.009, MH = 0.338;
  rbox(pc, 0.4, MH, 0.08, beige, 0, MCY, MON_F - 0.085, 0.01);
  for (let i = 0; i < 15; i++) flat(0.0045, 0.0012, 0.05, slotMat, (i - 7) * 0.013, MCY + MH / 2, MON_F - 0.088);      // vents in the top of it
  const tubeGeo = new THREE.BoxGeometry(0.375, MH - 0.03, 0.27, 1, 1, 1);
  for (let i = 0, p = tubeGeo.attributes.position; i < p.count; i++) if (p.getZ(i) < 0) { p.setX(i, p.getX(i) * 0.6); p.setY(i, p.getY(i) * 0.62 + 0.01); }
  tubeGeo.computeVertexNormals();
  add(pc, tubeGeo, beigeDk, 0, MCY, MON_F - 0.26);
  cyl(pc, 0.009, 0.009, 0.006, beigeDk, 0.158, GY - OH / 2 - 0.034, MON_F + 0.002, 20).rotation.x = Math.PI / 2;        // power
  flat(0.005, 0.005, 0.002, glow("#6fcf62"), 0.136, GY - OH / 2 - 0.034, MON_F + 0.001);
  for (let i = 0; i < 3; i++) cyl(pc, 0.006, 0.006, 0.005, grey, 0.04 + i * 0.024, GY - OH / 2 - 0.046, MON_F + 0.002, 16).rotation.x = Math.PI / 2;
  rbox(pc, 0.05, 0.009, 0.002, badge, -0.14, GY - OH / 2 - 0.03, MON_F + 0.0005, 0.001);
  const note = box(pc, 0.045, 0.045, 0.0006, of("#8d7f42", CLEAN, 0.95), -0.172, GY + 0.07, MON_F + 0.0015);            // a note that outlived its reason
  note.rotation.set(-0.05, 0, 0.08);
  note.castShadow = false;
  const SW = OW + 0.006, SH = OH + 0.006;
  const noThumb = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  noThumb.needsUpdate = true;
  const textCanvas = document.createElement("canvas");
  textCanvas.width = 512;
  textCanvas.height = 384;
  const textTex = new THREE.CanvasTexture(textCanvas);
  const say = (lines) => {
    const g = textCanvas.getContext("2d");
    g.clearRect(0, 0, 512, 384);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.font = "bold 40px ui-monospace, Menlo, Consolas, monospace";
    lines.forEach((l, i) => g.fillText(l, 256, 204 + (i - (lines.length - 1) / 2) * 48));
    textTex.needsUpdate = true;
  };
  say(["INSERT DISK"]);
  const LAMP = V(), BEAM = V();                          // where the lamp's bulb is and which way it points: set below, once the lamp is built
  const crt = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 }, ghost: { value: 0 }, img: { value: noThumb }, show: { value: 0 }, wig: { value: 0 }, txt: { value: textTex }, txtA: { value: 1 }, blink: { value: 1 }, lit, lamp: { value: LAMP } },
    vertexShader: "varying vec2 v; varying vec3 w; void main(){ v = uv; w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `
      varying vec2 v; varying vec3 w; uniform float t, k, show, wig, txtA, blink, ghost, lit; uniform vec3 lamp; uniform sampler2D img, txt;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main(){
        /* the glass bulges: the picture is laid on a curve, and stops short of the frame */
        vec2 c = v * 2. - 1.;
        c *= 1.04 + .04 * dot(c.yx, c.yx);
        float edge = smoothstep(1., .96, max(abs(c.x), abs(c.y)));
        vec2 u = c * .5 + .5;
        /* losing hold of the signal: rows slide sideways, the frame rolls */
        float band = step(.86, hash(vec2(floor(u.y * 18. + t * 9.), floor(k * .23))));
        u.x += wig * (.035 * sin(u.y * 34. + t * 31.) + .12 * band * (hash(vec2(floor(k * .33), 3.)) - .5));
        u.y = fract(u.y + wig * (t * 1.7 + .08 * sin(t * 13.)));
        /* static: coarse grains that change every frame, and a brighter bar drifting down */
        vec2 cell = floor(u * vec2(220., 165.));
        float n = hash(cell + vec2(k * 1.31, k * .77));
        n = mix(n, hash(cell * .5 + vec2(floor(k * .5) * 1.9, 3.)), .35);
        float bar = smoothstep(.18, 0., abs(fract(u.y + t * .13) - .5) - .32);
        vec3 snow = vec3(.80, .86, .92) * (.10 + .62 * n * n) * (.75 + .5 * bar);
        /* now and then the picture locks, for two seconds, onto somebody looking out: a face modelled in the snow
           itself, lit from above, so it is brighter grains and darker grains and nothing else */
        if (ghost > 0.){
          vec2 f = (u - vec2(.5, .56)) * vec2(1.33, 1.);
          f = mat2(.998, -.06, .06, .998) * f + vec2(.003 * sin(t * 11.), 0.);
          float jaw = 1. + 1.1 * smoothstep(.02, -.3, f.y) * smoothstep(-.34, -.1, f.y) + 2.2 * smoothstep(-.2, -.36, f.y);
          float r = length(vec2(f.x * jaw, f.y + .02) / vec2(.215, .31));
          float inside = smoothstep(1., .93, r);
          float lum = 1.5 - .75 * r * r;                                                      /* a rounded thing, darker toward its edge */
          lum *= 1. - .35 * smoothstep(.16, .30, f.y);                                         /* the hairline, in shadow */
          lum += .35 * smoothstep(.05, .0, abs(f.y - .135)) * smoothstep(.17, .05, abs(f.x));  /* the brow catches the light */
          vec2 e = vec2(abs(f.x) - .088, f.y - .07);
          float socket = smoothstep(1.15, .5, length(e / vec2(.058, .04)));
          lum *= 1. - .93 * socket;
          lum += 1.5 * smoothstep(.012, .004, length(e - vec2(.004, -.004)));                  /* and in each socket, a point */
          lum += .45 * smoothstep(.016, .004, abs(f.x + .004)) * smoothstep(.07, .03, abs(f.y + .02));      /* the ridge of the nose */
          lum *= 1. - .5 * smoothstep(.0, .03, f.x) * smoothstep(.05, .02, f.x) * smoothstep(.08, .03, abs(f.y + .03));
          lum *= 1. - .8 * smoothstep(.016, .006, length(vec2(abs(f.x) - .024, f.y + .092)));  /* nostrils */
          lum *= 1. - .5 * smoothstep(1., .4, length(vec2(abs(f.x) - .125, f.y + .1) / vec2(.05, .1)));     /* hollow cheeks */
          lum *= 1. - .92 * smoothstep(1.1, .6, length(vec2(f.x, f.y + .178) / vec2(.078, .03 + .012 * sin(t * 2.))));  /* the mouth, not quite shut */
          lum += .2 * smoothstep(.03, .0, abs(f.y + .145)) * smoothstep(.07, .02, abs(f.x));
          /* neck and shoulders under it */
          float below = max(smoothstep(.085, .06, abs(f.x)) * step(f.y, -.2), smoothstep(1., .9, length(vec2(f.x, f.y + .62) / vec2(.46, .2)))) * .8;
          float m = mix(mix(.3, below + .3, step(.01, below)), max(lum, .05), inside);
          snow *= mix(1., m, ghost);
        }
        snow *= 1. - .5 * txtA * smoothstep(.36, .2, abs(u.x - .5)) * smoothstep(.12, .03, abs(u.y - .48));      /* the tube pulls back behind its own words */
        /* the layout on the disk, coming through */
        vec3 pic = vec3(texture2D(img, u + vec2(.004, 0.) * (1. + 4. * wig)).r, texture2D(img, u).g, texture2D(img, u - vec2(.004, 0.) * (1. + 4. * wig)).b);
        vec3 col = mix(snow, pic * 1.15 + snow * .16, show);
        float ink = texture2D(txt, vec2(u.x, u.y)).a * txtA * blink;
        col = mix(col, vec3(.72, .95, .78), ink * .9);
        col *= .82 + .18 * sin(u.y * 165. * 3.14159);
        col *= 1. - .35 * dot(c, c) * .5;
        col = col * edge * 1.2;
        /* the room, in the glass: the lamp, the lit desk with its near edge, and behind you a wall with a doorway in it */
        vec3 r = reflect(normalize(w - cameraPosition), normalize(vec3((v - .5) * vec2(.26, .2), 1.)));
        float near = dot(r, normalize(lamp - w));
        vec3 room = vec3(1., .74, .44) * (.5 * smoothstep(.986, .996, near) + .10 * exp((near - 1.) * 22.)) * lit;
        if (r.y < 0.){
          vec3 h = w + r * ((${TOP.toFixed(2)} - w.y) / r.y);
          room += vec3(.62, .38, .19) * .2 * exp(-length((h.xz - vec2(-.05, .3)) * vec2(1.1, 1.6)) * 2.2) * smoothstep(${EDGE.toFixed(3)}, ${EDGE.toFixed(3)} - .02, h.z) * (.15 + .85 * lit);
        }
        vec3 far = w + r * ((2.8 - w.z) / max(.05, r.z));
        vec2 dw = abs(far.xy - vec2(.9, 1.15)) - vec2(.42, .95);
        room += vec3(.05, .06, .075) * (.35 + .65 * smoothstep(.05, -.05, max(dw.x, dw.y)));
        col += room * (.55 + .8 * dot(c, c) * .5);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  const glassGeo = new THREE.PlaneGeometry(SW, SH, 20, 16);
  for (let i = 0, p = glassGeo.attributes.position; i < p.count; i++) p.setZ(i, -0.18 * (p.getX(i) ** 2 + p.getY(i) ** 2));
  const screen = new THREE.Mesh(glassGeo, crt);
  screen.position.set(0, GY, MON_F - 0.012);
  scene.add(screen);
  /* the keyboard: sloped, every key its own cap, the wide ones where they belong, and what is printed on them */
  const kb = new THREE.Group();
  rbox(kb, 0.456, 0.02, 0.172, beige, 0, 0.01, -0.086, 0.006);
  rbox(kb, 0.444, 0.004, 0.118, beigeDk, 0, 0.0195, -0.097, 0.002);
  const U = 0.019, capGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0, p = capGeo.attributes.position; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.8); p.setZ(i, p.getZ(i) * 0.74 - 0.06); }
  capGeo.translate(0, 0.5, 0);
  capGeo.computeVertexNormals();
  const keys = [];
  const keyRow = (x0, z, widths, tone, names) => {
    let x = x0;
    const n = names.split(" ");
    for (const w of widths) { if (w > 0) keys.push([x + (w * U) / 2, z, w * U - 0.0022, tone && (w > 1 || tone === 2), n.shift() || ""]); x += Math.abs(w) * U; }
  };
  const ones = (n) => Array(n).fill(1);
  const ZR = [-0.15, -0.124, -0.105, -0.086, -0.067, -0.048], X0 = -0.218;
  keyRow(X0, ZR[0], [1, -1, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1], 2, "Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12");
  keyRow(X0, ZR[1], [...ones(13), 2], 1, "` 1 2 3 4 5 6 7 8 9 0 - = Back");
  keyRow(X0, ZR[2], [1.5, ...ones(12), 1.5], 1, "Tab Q W E R T Y U I O P [ ] \\");
  keyRow(X0, ZR[3], [1.75, ...ones(11), 2.25], 1, "Caps A S D F G H J K L ; ' Enter");
  keyRow(X0, ZR[4], [2.25, ...ones(10), 2.75], 1, "Shift Z X C V B N M , . / Shift");
  keyRow(X0, ZR[5], [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25], 1, "Ctrl  Alt  Alt   Ctrl");
  ["Print Scroll Pause", "Ins Home PgUp", "Del End PgDn"].forEach((n, i) => keyRow(X0 + 15.4 * U, ZR[i], ones(3), 2, n));
  keyRow(X0 + 15.4 * U, ZR[4], [-1, 1, -1], 2, "↑");
  keyRow(X0 + 15.4 * U, ZR[5], ones(3), 2, "← ↓ →");
  ["Num / * -", "7 8 9 +", "4 5 6 +", "1 2 3 ="].forEach((n, i) => keyRow(X0 + 18.8 * U, ZR[i + 1], ones(4), 0, n));
  keyRow(X0 + 18.8 * U, ZR[5], [2, 1, 1], 0, "0 . Enter");
  const capMats = ["#b3a783", "#a99b74", "#b8ae8d"].map((c) => of(c, PLASTICS, 0.58)), darkCap = of("#7a725a", PLASTICS, 0.62);
  keys.forEach(([x, z, w, dark], i) => add(kb, capGeo, dark ? darkCap : capMats[(i * 7) % 3], x, 0.0205, z).scale.set(w, 0.0085, 0.0168));
  for (let i = 0; i < 3; i++) box(kb, 0.004, 0.001, 0.002, i ? of("#2a2416", CLEAN) : glow("#6fcf62"), 0.165 + i * 0.019, 0.0218, -0.155).castShadow = false;
  kb.position.set(0, TOP, 0.29);
  kb.rotation.set(0.075, 0.03, 0, "YXZ");
  pc.add(kb);
  /* a mouse, its cable gone round the back */
  const mouse = new THREE.Group();
  rbox(mouse, 0.058, 0.03, 0.098, beige, 0, 0.0155, 0, 0.0145);
  box(mouse, 0.001, 0.004, 0.044, slotMat, 0, 0.0292, -0.026).castShadow = false;
  box(mouse, 0.05, 0.004, 0.001, slotMat, 0, 0.0288, -0.004).castShadow = false;
  mouse.position.set(0.318, TOP, 0.2);
  mouse.rotation.y = -0.22;
  pc.add(mouse);
  /* cables: keyboard and mouse to the back of the case, power down behind the desk to a strip on the floor */
  const rubber = of("#18181a", PLASTICS, 0.6), cream = of("#b5ac90", PLASTICS, 0.6);
  tube(still, [[0.12, TOP + 0.02, 0.12], [0.26, TOP + 0.006, 0.07], [0.29, TOP + 0.005, -0.1], [0.27, TOP + 0.005, -0.28], [0.15, TOP + 0.03, -0.33]], 0.0028, cream);
  tube(still, [[0.306, TOP + 0.012, 0.152], [0.3, TOP + 0.004, 0.1], [0.345, TOP + 0.003, 0.0], [0.315, TOP + 0.003, -0.14], [0.35, TOP + 0.003, -0.24], [0.2, TOP + 0.02, -0.33]], 0.0021, cream);
  tube(still, [[-0.1, TOP + 0.05, -0.33], [-0.12, TOP + 0.02, -0.42], [-0.1, 0.5, -0.45], [0.1, 0.05, -0.5], [0.5, 0.02, -0.62], [0.9, 0.02, -0.5]], 0.004, rubber);
  tube(still, [[0.05, TOP + 0.2, -0.36], [0.08, TOP + 0.02, -0.43], [0.2, 0.4, -0.46], [0.6, 0.03, -0.55], [0.95, 0.02, -0.48]], 0.004, rubber);
  rbox(still, 0.3, 0.035, 0.055, beigeLt, 1.08, 0.018, -0.48, 0.006).rotation.y = 0.2;
  box(still, 0.012, 0.008, 0.02, glow("#c2411c"), 0.96, 0.037, -0.5).rotation.y = 0.2;

  /* a mug, long dry. Turned on a wheel, as a mug is: a wall with thickness, a rounded lip, a hollow with a dried ring at the bottom */
  const glaze = of("#a39b83", CLEAN, 0.32), mug = new THREE.Group();
  lathe(mug, [[0, 0], [0.031, 0], [0.0345, 0.003], [0.037, 0.03], [0.0385, 0.086], [0.0378, 0.0895], [0.0362, 0.0905], [0.0348, 0.0892], [0.0342, 0.086], [0.0328, 0.012], [0.03, 0.0075], [0, 0.007]], glaze, 0, 0, 0, 40);
  add(mug, new THREE.CylinderGeometry(0.0387, 0.038, 0.012, 40, 1, true), of("#353d44", CLEAN, 0.35), 0, 0.068, 0);
  cyl(mug, 0.031, 0.031, 0.001, of("#22140b", CLEAN, 0.7), 0, 0.0078, 0, 32);
  const handle = add(mug, new THREE.TorusGeometry(0.024, 0.0058, 12, 28, Math.PI * 1.08), glaze, 0.0365, 0.047, 0);
  handle.rotation.z = -Math.PI / 2 - 0.12;
  handle.scale.set(1.12, 0.82, 1);
  mug.position.set(-0.39, TOP, 0.13);
  mug.rotation.y = 0.5;
  still.add(mug);
  /* a few papers, gone yellow */
  let sheet;
  for (let i = 0; i < 4; i++) (sheet = box(still, 0.21, 0.0012, 0.297, of(i % 2 ? "#a39671" : "#94876a", CARD, 0.95), 0.52 + (rnd() - 0.5) * 0.03, TOP + 0.001 + i * 0.0013, 0.12 + (rnd() - 0.5) * 0.03)).rotation.y = i < 3 ? 0.12 + (rnd() - 0.5) * 0.4 : 0.2;

  /* ── ink: what is printed, written or spilt on things. All of it is one picture and one mesh, black, laid over them ── */
  const inkTex = new THREE.CanvasTexture(paper(1024, 1024, (g) => {
    g.fillStyle = g.strokeStyle = "#000";
    /* the keys */
    const K = 1024 / 0.456;
    g.textBaseline = "top";
    for (const [x, z, w, , name] of keys) {
      g.font = `600 ${name.length > 1 ? 10 : 17}px Helvetica, Arial, sans-serif`;
      g.fillText(name, (x + 0.228 - w * 0.36) * K, (z + 0.172 - 0.0066) * K, w * 0.74 * K);
    }
    /* a printed form: rules, boxes and lines of type, all too faint to read */
    g.save();
    g.translate(0, 400);
    g.globalAlpha = 0.7;
    const scrawl = (x, y, n, s) => { for (let l = 0; l < n; l++) { g.beginPath(); let X = x; const end = x + 60 + rnd() * 70; g.moveTo(X, y); while (X < end) { X += s * (0.5 + rnd()); g.lineTo(X, y + (rnd() - 0.5) * s * 2.2); if (rnd() < 0.16) { X += s * 1.8; g.moveTo(X, y); } } g.stroke(); y += s * 3.4; } };
    const typed = (x, y, w) => { for (let X = x; X < x + w; ) { const l = 6 + rnd() * 26; for (let c = 0; c < l; c += 5) g.fillRect(X + c, y + (rnd() < 0.25 ? -2 : 0), 3.4, 3 + rnd() * 3); X += l + 7; } };
    g.lineWidth = 1.2;
    g.fillRect(40, 44, 120, 9);
    for (let i = 0; i < 5; i++) typed(40, 84 + i * 15, 330 - (i % 3) * 60);
    g.strokeRect(38, 178, 348, 170);
    for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(38, 178 + i * 21); g.lineTo(386, 178 + i * 21); g.stroke(); typed(46, 187 + (i - 1) * 21, 70 + rnd() * 70); if (i % 3) typed(240, 187 + (i - 1) * 21, 30 + rnd() * 90); }
    for (const x of [232, 330]) { g.beginPath(); g.moveTo(x, 178); g.lineTo(x, 348); g.stroke(); }
    for (let i = 0; i < 7; i++) typed(40, 378 + i * 15, 340 - (i % 4) * 45);
    g.lineWidth = 1.6;
    scrawl(250, 530, 1, 7);
    g.restore();
    /* the note */
    g.lineWidth = 3;
    scrawl(452, 430, 3, 9);
    /* the ring a mug left the last time it was moved */
    for (let i = 0; i < 260; i++) { const a = rnd() * 6.283, r = 92 + (rnd() - 0.5) * 9; g.globalAlpha = 0.04 + 0.2 * Math.max(0, Math.sin(a + 0.6)) * rnd() + 0.05; g.lineWidth = 1 + rnd() * 3; g.beginPath(); g.arc(780, 540, r, a, a + 0.3 + rnd() * 0.9); g.stroke(); }
    g.globalAlpha = 0.07;
    g.beginPath(); g.arc(780, 540, 93, 0, 6.3); g.fill();
    g.globalAlpha = 1;
  }));
  inkTex.anisotropy = 8;
  const inks = new THREE.Group();
  const stamp = (parent, w, h, [x0, y0, x1, y1], x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), {}), t = m.geometry.attributes.uv;
    for (let i = 0; i < 4; i++) t.setXY(i, (t.getX(i) ? x1 : x0) / 1024, 1 - (t.getY(i) ? y0 : y1) / 1024);
    m.position.set(x, y, z);
    m.rotation.order = "YXZ";
    m.rotation.x = -Math.PI / 2;
    parent.add(m);
    return m;
  };
  const kbInk = new THREE.Group();
  kbInk.position.copy(kb.position);
  kbInk.rotation.copy(kb.rotation);
  inks.add(kbInk);
  stamp(kbInk, 0.456, 0.172, [0, 0, 1024, 386], 0, 0.0293, -0.086);
  stamp(inks, 0.21, 0.297, [0, 400, 424, 1000], sheet.position.x, sheet.position.y + 0.0009, sheet.position.z).rotation.y = sheet.rotation.y;
  const jot = stamp(inks, 0.045, 0.045, [440, 410, 600, 570], -0.172, GY + 0.07, MON_F + 0.0022);
  jot.rotation.set(-0.05, 0, 0.08);
  stamp(inks, 0.086, 0.086, [650, 410, 910, 670], -0.335, TOP + 0.0004, 0.235);
  const inkMesh = pour(inks, new THREE.MeshBasicMaterial({ map: inkTex, color: "#0b0806", transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), true)[0];
  inkMesh.receiveShadow = false;
  scene.add(inkMesh);

  /* ── the lamp hangs over the desk, above anything the camera looks at: only its light is in the picture ── */
  LAMP.set(-0.22, 2.2, 0.52);
  BEAM.set(-0.02, TOP, 0.2).sub(LAMP).normalize();
  /* a web in a corner of the shelving, and one across the top of the window */
  const webTex = new THREE.CanvasTexture(paper(256, 256, (g) => {
    g.strokeStyle = "#fff";
    const spokes = Array.from({ length: 8 }, (_, i) => (i / 7) * (Math.PI / 2) + (rnd() - 0.5) * 0.1 * (i % 7 ? 1 : 0)), long = spokes.map(() => 200 + rnd() * 54);
    g.lineWidth = 1.3;
    spokes.forEach((a, i) => { g.globalAlpha = 0.7; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * long[i], Math.sin(a) * long[i]); g.stroke(); });
    g.lineWidth = 1;
    for (let r = 24; r < 205; r += 9 + r * 0.05) for (let i = 0; i < 7; i++) {
      if (rnd() < 0.13) continue;
      const a = spokes[i], b = spokes[i + 1], m = (a + b) / 2, R = r + rnd() * 5;
      g.globalAlpha = 0.25 + rnd() * 0.45;
      g.beginPath(); g.moveTo(Math.cos(a) * R, Math.sin(a) * R); g.quadraticCurveTo(Math.cos(m) * R * 0.88, Math.sin(m) * R * 0.88, Math.cos(b) * R, Math.sin(b) * R); g.stroke();
    }
  }));
  const webs = new THREE.Group();
  const web = (a, b, c) => {                              // its corner at a, one edge towards b, the other towards c
    const g = new THREE.BufferGeometry(), A = V(...a), B = V(...b), C2 = V(...c), n = B.clone().sub(A).cross(C2.clone().sub(A)).normalize(), D = B.clone().add(C2).sub(A);
    g.setAttribute("position", new THREE.Float32BufferAttribute([...A, ...B, ...D, ...C2], 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute([...n, ...n, ...n, ...n], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    webs.add(new THREE.Mesh(g, {}));
  };
  web([-1.03, 1.6, BACK + 0.53], [-1.37, 1.6, BACK + 0.5], [-1.03, 1.24, BACK + 0.53]);
  web([WX + WW / 2 + 0.03, WY + WH / 2 + 0.02, BACK + 0.12], [WX + WW / 2 - 0.34, WY + WH / 2 + 0.02, BACK + 0.12], [WX + WW / 2 + 0.03, WY + WH / 2 - 0.34, BACK + 0.09]);
  const webMesh = pour(webs, new THREE.MeshBasicMaterial({ map: webTex, color: "#6d6a62", transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), true)[0];
  webMesh.castShadow = webMesh.receiveShadow = false;
  scene.add(webMesh);

  /* what stands on the desk, for the shadows around it */
  stands(0, 0, CASE_F - 0.21, 0.44, 0.4);
  stands(1, 0, 0.204, 0.45, 0.165);
  stands(2, 0.52, 0.12, 0.2, 0.28);
  stands(3, -0.39, 0.13, 0.03, 0.03);
  stands(4, 0.318, 0.2, 0.045, 0.085);
  scene.add(...pour(still, stuff));

  /* ── light: the lamp, what comes back off the desk, what the screen gives off, and the window ── */
  scene.add(new THREE.HemisphereLight("#8fa0c0", "#2b2620", 1.25));
  const lamp = new THREE.SpotLight("#ffc686", 1, 6, 0.58, 1, 1.6);
  lamp.position.copy(LAMP);
  lamp.target.position.copy(LAMP).add(BEAM);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 0.5;
  lamp.shadow.camera.far = 4;
  lamp.shadow.bias = -0.0012;
  lamp.shadow.normalBias = 0.002;
  lamp.shadow.radius = 3.5;
  const BOUNCE = V(-0.1, TOP + 0.55, 0.62), TUBE = V(0, SCR_Y, MON_F + 0.2);
  /* the window's light: from outside and above, through the panes, so it lands in squares. Nothing it falls on moves, so its shadows are drawn once */
  const MOON = V(0.2, -0.3, 0.93).normalize();
  const moon = new THREE.SpotLight("#a9b8c8", 1, 0, 0.13, 0.05, 0);
  moon.position.set(WX, WY, BACK).addScaledVector(MOON, -6);
  moon.target.position.set(WX, WY, BACK);
  moon.map = new THREE.CanvasTexture(paper(128, 128, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, 128, 128);
    g.filter = "blur(1.6px)";
    const k = 64 / (6 * Math.tan(0.13)), w = WW * k, h = WH * k;
    for (const x of [0, 1]) for (const y of [0, 1]) { g.fillStyle = "#fff"; g.fillRect(64 - w / 2 + x * w / 2 + 1.6, 64 - h / 2 + y * h / 2 + 1.4, w / 2 - 3.2, h / 2 - 2.8); }
  }));
  moon.map.generateMipmaps = false;
  moon.map.minFilter = THREE.LinearFilter;
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.near = 5.5;
  moon.shadow.camera.far = 11;
  moon.shadow.bias = -0.0008;
  moon.shadow.radius = 5;
  moon.shadow.autoUpdate = false;
  moon.shadow.needsUpdate = true;
  moon.intensity = 0.4;
  scene.add(lamp, lamp.target, moon, moon.target);
  /* dust in the lamp's cone: soft round motes, no two the same size, sinking */
  const DUST = 90, dust = new Float32Array(DUST * 3), dustSize = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dust.set([(rnd() - 0.5) * 1.5, rnd(), 0.3 + (rnd() - 0.5) * 1.1], i * 3);
    dustSize[i] = 0.5 + rnd() * rnd() * 2.2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  dustGeo.setAttribute("size", new THREE.BufferAttribute(dustSize, 1));
  const motes = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: { px: { value: renderer.getPixelRatio() }, t: clock, lit, lamp: { value: LAMP }, way: { value: BEAM } },
    vertexShader: `
      attribute float size; uniform float px, t, lit; uniform vec3 lamp, way; varying float a;
      void main(){
        vec3 p = position;
        p.y = ${TOP.toFixed(2)} + mod(p.y - t * (.004 + .003 * fract(size * 7.3)), 1.) * .95;
        p.xz += .02 * vec2(sin(t * .23 + size * 40.), cos(t * .19 + size * 31.));
        vec3 r = p - lamp;
        float along = dot(r, way), off = length(r - way * along) / max(.02, along);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = px * size * 3. / -mv.z;
        a = smoothstep(.2, .55, -mv.z) * (.35 + .25 * size) * lit * smoothstep(.8, .3, off) * step(0., along);
      }`,
    fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .86, .66), a * .6 * smoothstep(1., .15, d)); }",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  motes.frustumCulled = false;
  scene.add(motes);

  /* ── the disks ── */
  const parts = (() => {
    /* the shell: rounded, with the one clipped corner that says which way round it goes */
    const hw = 0.045, hh = 0.047, r = 0.002, c = 0.005, sh = new THREE.Shape();
    sh.moveTo(-hw + r, -hh);
    sh.lineTo(hw - r, -hh);
    sh.quadraticCurveTo(hw, -hh, hw, -hh + r);
    sh.lineTo(hw, hh - c);
    sh.lineTo(hw - c, hh);
    sh.lineTo(-hw + r, hh);
    sh.quadraticCurveTo(-hw, hh, -hw, hh - r);
    sh.lineTo(-hw, -hh + r);
    sh.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.0026, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0004, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, -0.0013);
    geo.rotateX(-Math.PI / 2);
    const body = new THREE.Group(), g = new THREE.Group(), shutter = of("#8f9398", CLEAN, 0.42, 0.85), groove = of("#0e0f11", CLEAN, 0.6);
    add(body, geo, of("#ffffff", CLEAN, 0.6), 0, 0, 0);
    const thin = (...a) => { box(g, ...a).castShadow = false; };
    thin(0.064, 0.0036, 0.033, groove, -0.004, 0, -0.0305);                                            // the track the shutter slides in
    box(g, 0.047, 0.0042, 0.031, shutter, -0.012, 0, -0.0312);
    thin(0.011, 0.0043, 0.021, slotMat, -0.022, 0, -0.0312);                                           // its window
    thin(0.0006, 0.0044, 0.031, of("#8e9196", METAL, 0.4, 0.9), 0.0085, 0, -0.0312);                   // and the fold at its edge
    thin(0.005, 0.0038, 0.005, slotMat, 0.038, 0, 0.0405);                                             // write-protect
    thin(0.005, 0.0038, 0.005, slotMat, -0.038, 0, 0.0405);
    thin(0.0014, 0.0036, 0.009, groove, 0.0385, 0, -0.034);                                            // the arrow that points at the drive
    return { body: pour(body, stuff)[0].geometry, trim: pour(g, stuff).map((m) => m.geometry) };
  })();
  /* a soft light on the desk under each disk, breathing: these are what the room is for */
  const haloTex = new THREE.CanvasTexture(paper(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,.9)");
    gr.addColorStop(0.45, "rgba(255,255,255,.28)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }));
  const family = getComputedStyle(document.body).fontFamily || "serif";
  const COLD = new THREE.Color("#a9c4e6");               // the light of a screen with nothing on it
  let large = false;                                     // disks far from the eye get their names written larger
  const hitGeo = new THREE.BoxGeometry(0.104, 0.05, 0.108), labelGeo = new THREE.PlaneGeometry(0.076, 0.057), haloGeo = new THREE.PlaneGeometry(0.24, 0.24), unseen = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const dot = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const disks = links.map((a, i) => {
    const name = a.querySelector("h2")?.textContent.trim() || a.textContent.trim();
    const thumb = a.querySelector("img");
    const g = new THREE.Group();
    const plastic = matter({ color: PLASTIC[i % PLASTIC.length], emissive: "#ffffff", emissiveIntensity: 0 });
    const body = new THREE.Mesh(parts.body, plastic);
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    parts.trim.forEach((geo, k) => { const m = new THREE.Mesh(geo, stuff); m.receiveShadow = true; m.castShadow = !k; g.add(m); });
    /* the label: the layout as it looks, and its name written under it */
    const lc = paper(384, 288, () => {});
    const tex = new THREE.CanvasTexture(lc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    /* and its colour, which the screen will throw into the room when the disk is looked at */
    const tone = COLD.clone();
    const paint = () => {
      const c = lc.getContext("2d"), H = large ? 148 : 172, ready = thumb && thumb.complete && thumb.naturalWidth;
      c.fillStyle = "#e9e2cf";
      c.fillRect(0, 0, 384, 288);
      if (ready) {
        const s = Math.max(352 / thumb.naturalWidth, H / thumb.naturalHeight), w = thumb.naturalWidth * s, h = thumb.naturalHeight * s;
        c.save();
        c.beginPath();
        c.rect(16, 16, 352, H);
        c.clip();
        c.drawImage(thumb, 16 + (352 - w) / 2, 16 + (H - h) / 2, w, h);
        c.restore();
      } else {
        c.fillStyle = "#cfc7b2";
        c.fillRect(16, 16, 352, H);
      }
      c.strokeStyle = "rgba(40, 60, 110, .35)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(16, 266);
      c.lineTo(368, 266);
      c.stroke();
      c.fillStyle = "#1d1b17";
      let size = large ? 92 : 58;
      const face = () => { c.font = `italic ${large ? 600 : 500} ${size}px ${family}`; return c.measureText(name).width; };
      while (face() > (large ? 348 : 262) && size > 20) size -= 4;
      c.fillText(name, 20, large ? 248 : 252);
      if (!large) {
        c.font = `400 22px ${family}`;
        c.fillStyle = "#6b6557";
        c.textAlign = "right";
        c.fillText(`disk ${i + 1}`, 366, 252);
        c.textAlign = "left";
      }
      tex.needsUpdate = true;
    };
    const tint = () => {
      if (tone.known || !thumb?.naturalWidth) return tone;
      tone.known = true;
      dot.drawImage(thumb, 0, 0, 1, 1);
      const [r, gg, b] = dot.getImageData(0, 0, 1, 1).data;
      tone.setRGB(r / 255, gg / 255, b / 255, THREE.SRGBColorSpace);
      const top = Math.max(tone.r, tone.g, tone.b, 0.001);
      return tone.multiplyScalar(1 / top).lerp(COLD, 0.35);
    };
    const label = new THREE.Mesh(labelGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0 }));
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.0018, 0.0155);
    label.receiveShadow = true;
    g.add(label);
    const hit = new THREE.Mesh(hitGeo, unseen);
    hit.userData.disk = i;
    hit.visible = false;                                 // the ray still finds it
    g.add(hit);
    const yaw = (rnd() - 0.5) * 0.3;
    g.rotation.set(0, yaw, 0, "YXZ");
    scene.add(g);
    /* what the screen shows of it */
    let pic = noThumb;
    if (thumb) {
      pic = new THREE.Texture(thumb);
      pic.colorSpace = THREE.SRGBColorSpace;
      const ok = () => { pic.needsUpdate = true; paint(); };
      if (thumb.complete && thumb.naturalWidth) pic.needsUpdate = true;
      else thumb.addEventListener("load", ok, { once: true });
    }
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ map: haloTex, color: "#ffd9a8", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2;
    scene.add(halo);
    return { a, name, g, hit, home: V(0, TOP + 0.0019, 0), yaw, pic, tint, paint, lift: 0, plastic, label, halo };
  });
  document.fonts?.load(`italic 500 56px ${family}`).then(() => disks.forEach((d) => d.paint()), () => {});

  /* ── bloom: what bright things do to an eye that has been in the dark ── */
  const blooms = [[0.62, 0.52, "#8fb0d8", 0, GY, MON_F + 0.03], [2.1, 2.0, "#5f7fae", WX, WY, BACK + 0.12]].map(([w, h, color, x, y, z]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: haloTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  });

  /* ── eggs: about once a minute, one quiet thing that should not be happening ──
     door: somebody walks past the glass, stops, leans in, goes on. eyes: a pair, up on the shelving, that blink once.
     face: the static holds a face for a few seconds. Nothing flashes and nothing makes a sound. */
  const eyes = new THREE.Group();
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#d9dd9a", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const eyeGlow = new THREE.MeshBasicMaterial({ map: haloTex, color: "#aeb56a", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const lids = [];
  for (const x of [-0.036, 0.036]) {
    const e = new THREE.Mesh(new THREE.CircleGeometry(0.011, 16), eyeMat);
    e.position.x = x;
    eyes.add(e);
    lids.push(e);
    const h = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), eyeGlow);
    h.position.set(x, 0, -0.001);
    eyes.add(h);
  }
  eyes.visible = false;
  scene.add(eyes);
  const EYE_SPOTS = [[-0.8, 0.86, -2.5], [1.675, 1.0, -2.6], [-0.72, 0.62, -2.5], [-1.09, 2.13, -2.42]];   // beside the desk, by the door, low down, on top of the shelves
  const EGGS = ["door", "eyes", "face"], EGG_LEN = { door: 10.5, eyes: 8, face: 2.8 };
  let egg = null, eggAt = 0, eggLast = "face", eggNext = forceEgg ? 2 : 22 + Math.random() * 20, eggDir = 1;
  function eggs(t) {
    if (!egg) {
      if (t < eggNext || picked >= 0) return;
      const pool = EGGS.filter((e) => e !== eggLast);
      egg = EGGS.includes(forceEgg) ? forceEgg : pool[Math.floor(Math.random() * pool.length)];
      eggAt = t;
      eggLast = egg;
      eggDir = Math.random() < 0.5 ? 1 : -1;
      if (egg === "eyes") {
        /* somewhere this window can see: a narrow one does not reach the shelves */
        const from = Math.floor(Math.random() * EYE_SPOTS.length);
        for (let i = 0; i < EYE_SPOTS.length; i++) {
          eyes.position.set(...EYE_SPOTS[(from + i) % EYE_SPOTS.length]);
          tmp.copy(eyes.position).project(camera);
          if (Math.abs(tmp.x) < 0.9 && Math.abs(tmp.y) < 0.95) break;
        }
        eyes.lookAt(camera.position);
        eyes.visible = true;
      }
    }
    const e = t - eggAt, len = EGG_LEN[egg];
    if (egg === "door") {
      /* walks in slowing down and stops, still side-on. Then the head is simply facing the glass: no turn you could
         watch. Leans in, lays a hand on it, and is not there any more. The print of the hand takes longer to go. */
      const u = clamp(e / 3);
      const x = -0.8 * (1 - u) * (1 - u) * eggDir;
      const facing = seg(e, 3.55, 3.67);
      walker.fx.value = x;
      walker.dir.value = eggDir;
      walker.phase.value = (x / 0.31) * Math.PI;
      walker.face.value = facing;
      walker.bob.value = 0.022 * Math.abs(Math.sin(walker.phase.value)) * (1 - facing) + 0.003 * Math.sin(e * 1.4) * facing;
      walker.lean.value = seg(e, 4.3, 5.3);
      walker.hand.value = seg(e, 5.2, 5.5);
      walker.there.value = e < 6.9 ? 1 : calm ? 1 - seg(e, 6.9, 7.3) : 0;
      walker.print.value = e < 5.5 ? 0 : 0.42 * (1 - seg(e, 7.2, len));
    } else if (egg === "eyes") {
      const a = seg(e, 0, 2.2) * (1 - seg(e, 5.6, len));
      const shut = 1 - seg(e, 3.5, 3.62) * (1 - seg(e, 3.7, 3.85));
      eyeMat.opacity = 0.75 * a * shut;
      eyeGlow.opacity = 0.16 * a * shut;
      for (const l of lids) l.scale.y = 0.15 + 0.85 * shut;
    } else if (egg === "face") {
      /* there at once, out of a tear in the picture, and gone the same way */
      const clear = crt.uniforms.show.value < 0.03 ? 1 : 0;
      if (calm) crt.uniforms.ghost.value = clear * seg(e, 0, 0.4) * (1 - seg(e, 2.3, 2.7));
      else {
        const burst = (a, b) => Math.max(0, 1 - Math.abs((e - (a + b) / 2) / ((b - a) / 2)));
        crt.uniforms.ghost.value = clear * 0.7 * seg(e, 0.13, 1.2) * (e < 2.52 ? 1 : 0);
        crt.uniforms.wig.value = clear * 0.85 * Math.max(burst(0, 0.26), burst(2.4, 2.66));
      }
    }
    if (e >= len || picked >= 0) {
      walker.fx.value = -5;
      walker.lean.value = walker.hand.value = walker.face.value = walker.print.value = 0;
      walker.there.value = 1;
      if (picked < 0) crt.uniforms.wig.value = 0;
      eyeMat.opacity = eyeGlow.opacity = 0;
      eyes.visible = false;
      crt.uniforms.ghost.value = 0;
      egg = null;
      eggNext = t + (forceEgg ? 3 : 45 + Math.random() * 35);
    }
  }

  /* ── sound: the hiss of a tube with no signal and the low buzz of an old lamp. Made here, not loaded; very quiet.
     A browser only lets a page make sound after a click, a tap or a key, so it starts with the first of those. ── */
  const soundBtn = document.getElementById("sound");
  let audio = null, muted = false;
  try { muted = localStorage.getItem("room-sound") === "off"; } catch {}
  const playing = () => !!audio && !muted && audio.ctx.state === "running";
  const label = () => { if (soundBtn) { soundBtn.textContent = playing() ? "Sound on" : "Sound off"; soundBtn.setAttribute("aria-pressed", String(playing())); } };
  function sound() {
    if (audio || muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC(), out = ctx.createGain();
    out.gain.value = 0;
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.8);
    out.connect(ctx.destination);
    /* static: white noise with the bottom and the very top taken off, breathing a little */
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), hiss = ctx.createGain();
    noise.buffer = buf;
    noise.loop = true;
    hp.type = "highpass";
    hp.frequency.value = 1400;
    lp.type = "lowpass";
    lp.frequency.value = 6000;
    hiss.gain.value = 0.007;
    noise.connect(hp).connect(lp).connect(hiss).connect(out);
    noise.start();
    const flutter = ctx.createOscillator(), depth = ctx.createGain();
    flutter.frequency.value = 0.23;
    depth.gain.value = 0.0018;
    flutter.connect(depth).connect(hiss.gain);
    flutter.start();
    /* the buzz of an old lamp's ballast: mains hum at 50 Hz, rough with harmonics, wavering a little as it does */
    const buzz = ctx.createGain(), tone = ctx.createBiquadFilter(), body = ctx.createBiquadFilter();
    buzz.gain.value = 0.006;
    tone.type = "lowpass";
    tone.frequency.value = 480;
    body.type = "peaking";
    body.frequency.value = 150;
    body.gain.value = 6;
    tone.connect(body).connect(buzz).connect(out);
    for (const [f, type, g] of [[50, "sawtooth", 1], [50.3, "square", 0.35], [100, "sine", 0.5]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      og.gain.value = g;
      o.connect(og).connect(tone);
      o.start();
    }
    const waver = ctx.createOscillator(), wd = ctx.createGain();
    waver.frequency.value = 0.37;
    wd.gain.value = 0.0012;
    waver.connect(wd).connect(buzz.gain);
    waver.start();
    audio = { ctx, out, hiss };
    ctx.onstatechange = label;
    label();
  }
  /* the disk seating in the drive: a dry tick and a small thud under it. The room goes silent at the same instant */
  let seated = false;
  function seat() {
    if (!audio || muted) return;
    const { ctx, out } = audio, now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + 0.006);
    const g = ctx.createGain();
    g.connect(ctx.destination);
    const n = ctx.createBufferSource(), nb = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.03), ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.004));
    const bp = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = nb;
    bp.type = "bandpass";
    bp.frequency.value = 2600;
    bp.Q.value = 1.2;
    ng.gain.value = 0.22;
    n.connect(bp).connect(ng).connect(g);
    n.start(now);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(170, now);
    o.frequency.exponentialRampToValueAtTime(70, now + 0.07);
    og.gain.setValueAtTime(0.12, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    o.connect(og).connect(g);
    o.start(now);
    o.stop(now + 0.1);
  }
  /* a browser only counts the end of a touch as permission to make sound, and may hand back a context that is still
     asleep: keep trying on each gesture until it is really running */
  const GESTURES = ["pointerup", "click", "keydown"];
  const firstTouch = (e) => {
    /* the button speaks for itself, below; and the Tab that gets a visitor to it is not yet a yes */
    if (soundBtn?.contains(e.target) || (e.type === "keydown" && (e.key === "Tab" || e.key === "Shift"))) return;
    sound();
    if (audio && audio.ctx.state === "suspended" && !document.hidden) audio.ctx.resume();
    if (audio && audio.ctx.state === "running") GESTURES.forEach((g) => removeEventListener(g, firstTouch));
  };
  GESTURES.forEach((g) => addEventListener(g, firstTouch));
  soundBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    /* what it does follows from what is heard, not from what was asked for earlier: a sound that never got going is still off */
    if (playing()) { muted = true; audio.out.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.08); }
    else { muted = false; if (audio) { audio.ctx.resume(); audio.out.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.2); } else sound(); }
    try { localStorage.setItem("room-sound", muted ? "off" : "on"); } catch {}
    label();
  });
  soundBtn?.addEventListener("pointerdown", (e) => e.stopPropagation());
  label();

  /* ── pointer ── */
  const ptr = { x: 0, y: 0, seen: false, x0: 0, y0: 0 };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = V();
  let hover = -1, focused = shotDisk < disks.length ? shotDisk : -1, picked = -1, pickedAt = 0, gone = false, lost = false;
  const caption = document.getElementById("caption");
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ptr.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    ptr.touch = e.pointerType === "touch";
    ptr.seen = true;
  };
  const hits = disks.map((d) => d.hit);
  const pickAt = (reach = 0) => {
    ndc.set(ptr.x, ptr.y);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(hits, false)[0];
    if (h) return h.object.userData.disk;
    /* a fingertip is blunt: a disk is also taken from a little way outside its edges, in css pixels, the nearest one first */
    let best = -1;
    if (reach) disks.forEach((d, i) => {
      const { x, y, z } = d.g.position, W = canvas.clientWidth / 2, H = canvas.clientHeight / 2;
      const cx = tmp.set(x, y, z).project(camera).x * W, cy = tmp.y * H;
      const hw = Math.abs(tmp.set(x + 0.05, y, z).project(camera).x * W - cx), hh = Math.abs(tmp.set(x, y, z + 0.05).project(camera).y * H - cy);
      const l = Math.hypot(Math.max(0, Math.abs(ptr.x * W - cx) - hw), Math.max(0, Math.abs(ptr.y * H - cy) - hh));
      if (l < reach) { reach = l; best = i; }
    });
    return best;
  };
  canvas.addEventListener("pointermove", at);
  canvas.addEventListener("pointerdown", (e) => { at(e); ptr.x0 = ptr.x; ptr.y0 = ptr.y; });
  const away = () => { ptr.seen = false; };
  canvas.addEventListener("pointerleave", away);
  canvas.addEventListener("pointercancel", away);
  canvas.addEventListener("pointerup", (e) => { if (e.pointerType === "touch") away(); });
  canvas.addEventListener("click", (e) => {
    if (picked >= 0) return;
    const touch = e.pointerType === "touch" || coarse;
    at(e);
    if (touch) away();
    if (touch && Math.hypot(ptr.x - ptr.x0, ptr.y - ptr.y0) > 0.12) return;                          // that was a look around, not a tap
    const i = pickAt(touch ? 14 : 0);
    if (i >= 0) insert(i);
  });
  /* the page's own links still work from the keyboard: focus lifts the disk, Enter loads it the same way */
  links.forEach((a, i) => {
    a.addEventListener("focus", () => { focused = i; });
    a.addEventListener("blur", () => { if (focused === i) focused = -1; });
    a.addEventListener("click", (e) => {
      if (lost || !canvas.classList.contains("on")) return;                                            // no room to show it in: just follow the link
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button || picked >= 0) return;
      e.preventDefault();
      insert(i);
    });
  });
  function insert(i) {
    if (picked >= 0) return;
    picked = i;
    pickedAt = performance.now();
    const d = disks[i];
    d.from = d.g.position.clone();
    d.fromRot = d.g.rotation.clone();
    crt.uniforms.img.value = d.pic;
    canvas.style.cursor = "default";
    if (caption) caption.textContent = `Loading ${d.name}`;
  }
  /* coming back with the browser's Back button: put the disk back */
  function reset() {
    if (picked < 0) return;
    const d = disks[picked];
    d.g.position.copy(d.home);
    d.g.rotation.set(0, d.yaw, 0, "YXZ");
    d.lift = 0;
    picked = -1;
    hover = -1;
    ptr.seen = false;
    gone = false;
    seated = false;
    settle = 12;
    if (audio && !muted) audio.out.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.3);
    said = "";
    say(["INSERT DISK"]);
    crt.uniforms.show.value = crt.uniforms.wig.value = 0;
    crt.uniforms.txtA.value = 1;
    led.material.color.set("#2a2416");
    if (caption) caption.textContent = "";
  }
  addEventListener("pageshow", (e) => { if (e.persisted) { reset(); wake(); } });

  /* ── where to stand ──
     The camera has four places: rest (the screen and every disk whole), low (over the disks), high (back a little, eyes
     up, to see the room) and drive (watching a disk load). None of them is a number typed in here: each is the closest
     point from which a list of things fits inside the frame, less its margins, looking down at a given angle. */
  const REST = { pos: V(), aim: V() }, LOW = { pos: V(), aim: V() }, HIGH = { pos: V(), aim: V() }, DRIVE = { pos: V(), aim: V() };
  const stand = (out, pts, pitch, { x = 0.06, top = 0.05, bottom = 0.1 } = {}) => {
    const T = Math.tan((camera.fov * Math.PI) / 360), ax = T * camera.aspect * (1 - x), at = T * (1 - top), ab = T * (1 - bottom), c = Math.cos(pitch), s = Math.sin(pitch);
    let r = -99, l = -99, t = -99, b = -99;
    for (const [px, py, pz] of pts) {
      const Y = py * c - pz * s, Z = py * s + pz * c;
      r = Math.max(r, px + ax * Z);
      l = Math.max(l, -px + ax * Z);
      t = Math.max(t, Y + at * Z);
      b = Math.max(b, -Y + ab * Z);
    }
    /* back far enough for the width and for the height; what slack there is goes to the sides evenly, and to the top */
    const cz = Math.max((r + l) / (2 * ax), (t + b) / (at + ab)), cx = (r - l) / 2, cy = ab * cz - b;
    out.pos.set(cx, cy * c + cz * s, -cy * s + cz * c);
    const far = (out.pos.z - 0.1) / Math.max(0.3, c);
    out.aim.set(cx, out.pos.y - s * far, out.pos.z - c * far);
    return cz;
  };
  /* how wide and how deep a disk looks from there, in css pixels */
  const size = (out, x, z) => {
    camera.position.copy(out.pos);
    camera.lookAt(out.aim);
    camera.updateMatrixWorld();
    const p = (dx, dz, k) => tmp.set(x + dx, TOP, z + dz).project(camera)[k];
    return [((p(0.045, 0, "x") - p(-0.045, 0, "x")) * canvas.clientWidth) / 2, ((p(0, -0.047, "y") - p(0, 0.047, "y")) * canvas.clientHeight) / 2];
  };
  const around4 = (list, o) => list.flatMap(([x, z]) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => [[x + a * o, TOP, z + b * o], [x + a * o, TOP + 0.035, z + b * o]]));
  const MONITOR = [[-0.2, MON_T, MON_F], [0.2, MON_T, MON_F], [-0.2, MON_T, -0.08], [0.2, MON_T, -0.08]];
  const KEYS = [[-0.232, TOP, 0.292], [0.232, TOP, 0.292]];
  function frameUp() {
    const w = canvas.clientWidth, h = canvas.clientHeight, small = h < 520 || shotDisk >= 0;                                   // a short frame has no height to spare for the room
    camera.aspect = w / h;
    camera.fov = shotDisk >= 0 && shotDisk < disks.length ? 42 : clamp(46 + (1.25 - camera.aspect) * 14, 44, 57);                // a tall frame is given a wider eye, so there is a room above the monitor and not only a monitor
    camera.updateProjectionMatrix();
    /* one row or several: whichever leaves the disks larger. And of all the angles to look down at, the one that does the same */
    let best = null;
    for (const lay of shotDisk >= 0 ? [WIDE] : [WIDE, TALL]) {
      const pts = [...around4(lay, 0.052), ...MONITOR, ...KEYS];
      if (!small) pts.push([WX, camera.aspect > 1 ? 2.12 : w > 600 ? 2.4 : 1.95, BACK]);               // and enough of the window; a tablet has the room to show more of it
      for (let a = 8; a <= 32; a += 2) {
        stand(REST, pts, (a * Math.PI) / 180, { bottom: camera.aspect < 1 ? 0.15 : 0.09, top: small ? 0.04 : 0.02 });
        const [sw, sh] = size(REST, ...lay[0]), score = Math.min(sw, 200) * Math.sqrt(sh);
        if (!best || score > best.score) best = { score, lay, a, pts, sw };
      }
    }
    const pitch = (best.a * Math.PI) / 180, margin = { bottom: camera.aspect < 1 ? 0.15 : 0.09, top: small ? 0.04 : 0.02 };
    stand(REST, best.pts, pitch, margin);
    if (coarse || camera.aspect < 1) stand(LOW, best.pts, pitch + 0.12, margin);
    else stand(LOW, [...around4(best.lay, 0.05), [SLOT.x, SLOT.y + 0.03, CASE_F]], 0.62, { x: 0.16, top: 0.06, bottom: 0.12 });
    HIGH.pos.copy(REST.pos).add(tmp.set(0, 0.03, 0.2));
    HIGH.aim.copy(REST.aim).add(tmp.set(0, 0.3, 0.2));
    stand(DRIVE, [...MONITOR, [-0.235, TOP, CASE_F], [0.235, TOP, CASE_F]], 0.13, { x: 0.1, top: 0.12, bottom: 0.2 });
    best.lay.forEach(([x, z], i) => {
      const d = disks[i];
      d.home.set(x, TOP + 0.0019, z);
      d.halo.position.set(x, TOP + 0.0006, z);
      if (picked !== i) d.g.position.copy(d.home);
    });
    const was = large;
    large = !(shotDisk >= 0 && shotDisk < disks.length) && best.sw < 128;
    if (was !== large) disks.forEach((d) => d.paint());
    settle = 12;
  }
  let settle = 30, down = 0, wide = 0;
  /* a machine that cannot keep up is given fewer pixels to draw. If that makes no difference (a screen held at 30 to save
     the battery), pixels were not the trouble, and it gets them back */
  const pace = { scale: 1, was: 1, before: 0, sum: 0, n: -60, done: shotDisk >= 0 };
  function keepUp(ms) {
    if (pace.done || ms > 120) return;
    if (++pace.n <= 0) return;
    pace.sum += ms;
    if (pace.n < 90) return;
    const avg = pace.sum / pace.n;
    pace.sum = pace.n = 0;
    if (pace.before && avg > pace.before * 0.9) { pace.scale = pace.was; pace.done = true; resize(); }
    else if (avg > 21 && renderer.getPixelRatio() > 1) { pace.was = pace.scale; pace.before = avg; pace.scale *= 0.8; resize(); }
    else pace.before = 0;
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * pace.scale);
    motes.material.uniforms.px.value = renderer.getPixelRatio();
    renderer.setSize(w, h, false);
    frameUp();
  }
  resize();
  const pos = REST.pos.clone(), aim = REST.aim.clone(), wantPos = V(), wantAim = V();
  addEventListener("resize", () => { resize(); if (!canvas.classList.contains("on")) { pos.copy(REST.pos); aim.copy(REST.aim); } });

  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
  const WARM_DESK = new THREE.Color("#ffb878");
  let last = performance.now(), said = "", raf = 0;
  /* exactly one frame is ever waiting: hiding the tab cancels it, showing the tab (or coming Back) asks for one */
  function wake() { cancelAnimationFrame(raf); last = performance.now(); raf = document.hidden || lost ? 0 : requestAnimationFrame(frame); }
  document.addEventListener("visibilitychange", () => { if (audio && !muted) audio.ctx[document.hidden || lost ? "suspend" : "resume"](); wake(); });
  /* the graphics can be taken away (a driver restarting, a phone short of memory). Then the page is its plain cards
     again, and the room comes back if they do */
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    canvas.classList.remove("on");
    document.documentElement.classList.remove("room", "room-wait");
    if (audio && !muted) audio.ctx.suspend();
    if (picked >= 0 && !gone && !hold) location.href = disks[picked].a.href;                           // it was on its way in: finish the trip
    reset();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    settle = 30;
    moon.shadow.needsUpdate = true;
    if (audio && !muted && !document.hidden) audio.ctx.resume();
    resize();
    wake();
  });

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)), t = now / 1000;
    keepUp(now - last);
    last = now;
    const k = 1 - Math.exp(-dt * 5);
    const since = picked >= 0 ? Math.max(0, (now - pickedAt) / 1000) : -1;
    const S = calm ? 0.45 : 1;                                   // the whole insertion, shorter for reduced motion
    const mouseIn = ptr.seen && !ptr.touch;

    /* which disk is under the pointer */
    if (picked < 0) {
      const h = mouseIn ? pickAt() : -1;
      hover = h;
      const cursor = h >= 0 ? "pointer" : "default";
      if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
      const shown = hover >= 0 ? hover : focused;
      if (shown >= 0 && crt.uniforms.img.value !== disks[shown].pic) crt.uniforms.img.value = disks[shown].pic;
      crt.uniforms.show.value += ((shown >= 0 ? 0.34 : 0) - crt.uniforms.show.value) * k;
    }

    /* the camera: pointer low, lean over the disks; pointer high, look round the room; nobody there, both. A finger
       drags the view instead, and it comes back when the finger goes */
    let want = 0, side = 0;
    if (mouseIn) { want = -ptr.y; want = Math.sign(want) * ease(clamp((Math.abs(want) - 0.12) / 0.62)); side = ptr.x; }
    else if (ptr.seen) { want = clamp((ptr.y - ptr.y0) * -1.1, -1, 1); side = clamp((ptr.x0 - ptr.x) * 0.9, -1, 1); want = -want; }
    else if (focused >= 0) want = 1;
    if (calm || picked >= 0) want = side = 0;                    // reduced motion: one view of everything, and it stays put
    const g = 1 - Math.exp(-dt * 3.2);
    down += (want - down) * g;
    wide += (side - wide) * g;
    if (picked >= 0) { wantPos.copy(calm ? REST.pos : DRIVE.pos); wantAim.copy(calm ? REST.aim : DRIVE.aim); }
    else {
      const other = down > 0 ? LOW : HIGH, m = Math.abs(down), roam = camera.aspect < 1 ? 0.5 : 1;
      wantPos.lerpVectors(REST.pos, other.pos, m);
      wantAim.lerpVectors(REST.aim, other.aim, m);
      /* and it leans: enough for near things to slide over far ones, less over the disks so none of them leaves */
      const lean = down > 0 ? 1 - 0.62 * m : 1 + 0.5 * m;
      wantPos.x += wide * 0.13 * lean * roam;
      wantAim.x += wide * (down > 0 ? 0.13 * lean : 0.13 + 0.2 * m) * roam;
    }
    if (!calm) wantPos.y += Math.sin(t * 0.7) * 0.003;
    pos.lerp(wantPos, k);
    aim.lerp(wantAim, k);
    camera.position.copy(pos);
    camera.lookAt(aim);
    if (shotDisk >= 0) {
      const d = disks[shotDisk], snd = document.getElementById("sound");
      if (snd) snd.style.display = "none";
      if (d) { camera.position.set(d.home.x * 0.9, d.home.y + 0.15, d.home.z + 0.15); camera.lookAt(d.home.x, d.home.y + 0.012, d.home.z - 0.02); }
      else { camera.position.copy(REST.pos); camera.lookAt(REST.aim); }
    }

    /* the disks */
    for (let i = 0; i < disks.length; i++) {
      const d = disks[i];
      if (i === picked) {
        const a = seg(since, 0, 0.5 * S), b = seg(since, 0.5 * S, 1.05 * S), c = clamp((since - 1.05 * S) / (0.3 * S));
        const z = CASE_F + 0.062 - c * c * 0.1;
        tmp.set(d.from.x + (SLOT.x - d.from.x) * 0.4, TOP + 0.2, 0.3);
        d.g.position.lerpVectors(d.from, tmp, a);
        tmp.set(SLOT.x, SLOT.y, z);
        d.g.position.lerp(tmp, b);
        q0.setFromEuler(d.fromRot);
        q1.setFromEuler(e1.set(0.55 * a * (1 - b), 0, 0, "YXZ"));
        d.g.quaternion.slerpQuaternions(q0, q1, Math.max(a * 0.999, b));
      } else {
        const up = picked < 0 && (i === hover || i === focused) ? 1 : 0;
        d.lift += (up - d.lift) * (1 - Math.exp(-dt * 9));
        d.g.position.set(d.home.x, d.home.y + d.lift * 0.022, d.home.z - d.lift * 0.004);
        d.g.rotation.set(d.lift * 0.42, d.yaw * (1 - d.lift * 0.7), 0, "YXZ");
      }
      /* a little light of their own, so the names can be read in the gloom; more under the pointer */
            const on = i === picked ? Math.max(0, 1 - since * 3) : picked >= 0 ? 0.4 : 1, hot = d.lift, dim = 1 - lit.value;
      d.halo.material.opacity = on * (0.12 + 0.22 * hot);
      d.plastic.emissiveIntensity = on * (0.16 + 0.3 * hot + 0.1 * dim);
      d.label.material.emissiveIntensity = on * (0.2 + 0.2 * hot + 0.08 * dim);
      if (d.lift > 0.003 && d.lift < 0.997) settle = 12;
    }

    /* the drive reads, the picture loses hold, then the layout is there */
    if (picked >= 0) {
      const d = disks[picked], inAt = 1.35 * S;
      const reading = since > inAt;
      settle = 12;
      if (reading && !seated) { seated = true; seat(); }
      led.material.color.set(reading && Math.sin(t * 38) > -0.3 ? "#ffb347" : "#2a2416");
      if (reading) {
        const r = since - inAt;
        crt.uniforms.wig.value = calm ? 0 : Math.max(0.04 * (1 - seg(r, 0.9, 1.3)), ease(clamp(r / 0.15)) * (1 - seg(r, 0.35, 1.0)));
        crt.uniforms.show.value = Math.max(crt.uniforms.show.value, seg(r, 0.1, 0.8));
        const dots = ".".repeat(1 + (Math.floor(r * 5) % 3));
        const line = `LOADING ${d.name.toUpperCase()}${dots}`;
        if (line !== said) { said = line; say([line]); }
        crt.uniforms.txtA.value = 1;
        if (r > (calm ? 0.5 : 1.25) && !gone) { gone = true; if (!hold) { location.href = d.a.href; setTimeout(reset, 6000); } }   // still here in six seconds: the load was stopped
      }
    }
    crt.uniforms.t.value = t % 64;
    crt.uniforms.k.value = Math.floor(t * 60) % 240;
    crt.uniforms.blink.value = picked >= 0 || shotDisk >= 0 ? 1 : Math.sin(t * 3.2) > -0.5 ? 1 : 0.45;

    eggs(t);
    /* when the picture tears, so does the hiss */
    if (audio) audio.hiss.gain.setTargetAtTime(0.007 + 0.014 * crt.uniforms.wig.value, audio.ctx.currentTime, 0.03);
    if (picked < 0) crt.uniforms.txtA.value = 1 - crt.uniforms.ghost.value / 0.7;

    /* the bulb is on its way out: every minute or so it drops twice, and catches */
    const q = t % 71, on = lit.value = calm || q > 0.34 || (q > 0.09 && q < 0.2) ? 1 : 0.45;
    const snow = calm ? 0.9 : 0.8 + 0.2 * Math.sin(t * 47) * Math.sin(t * 31) + 0.12 * Math.sin(t * 5.1) * Math.sin(t * 2.3), show = crt.uniforms.show.value;
    lamp.intensity = 5 * on;
    camera.updateMatrixWorld();
    near.deskAt.value.copy(BOUNCE).applyMatrix4(camera.matrixWorldInverse);
    near.tubeAt.value.copy(TUBE).applyMatrix4(camera.matrixWorldInverse);
    near.deskLight.value.copy(WARM_DESK).multiplyScalar(0.42 * on);
    const beam = near.tubeLight.value.copy(COLD);
    if (show > 0.01) beam.lerp(disks[picked >= 0 ? picked : hover >= 0 ? hover : focused >= 0 ? focused : 0].tint(), Math.min(1, show * 1.6));
    beam.multiplyScalar(0.42 * snow * (1 + show * 0.8));
    clock.value = calm ? 40 : t % 4096;
    blooms[0].material.opacity = 0.08 * snow * (1 + show * 0.4);

    /* shadows are redrawn only while something is moving, and for a few frames after it settles */
    if (settle > 0) { settle--; renderer.shadowMap.needsUpdate = true; }
    renderer.render(scene, camera);
    if (!canvas.classList.contains("on")) {
      canvas.classList.add("on");
      document.documentElement.classList.add("room");
      document.documentElement.classList.remove("room-wait");
    }
    raf = requestAnimationFrame(frame);
  }
  /* the shaders are built off the main thread first, so the page is never frozen while they compile */
  (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve()).then(wake, wake);
}
