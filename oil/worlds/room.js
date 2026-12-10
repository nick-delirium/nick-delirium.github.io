/* /worlds/: a storage room nobody has been in for years. A desk, a chair, a beige computer showing static, and a row
   of floppy disks in front of it, one per layout of this site. Click a disk: it goes into the drive, the picture
   rolls, and that layout loads. The camera follows the pointer: down to the disks, up to the screen.
   Everything is built from boxes here; nothing is downloaded but the two thumbnails already on the page.
   The disks are read from the page's own links (a.world), so adding a layout is adding a link. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const canvas = document.getElementById("room");
const links = [...document.querySelectorAll("a.world")];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = matchMedia("(pointer: coarse)").matches;
const hold = new URLSearchParams(location.search).has("hold");
const shotDisk = +(new URLSearchParams(location.search).get("disk") ?? -1);   // ?disk=N: a close portrait of one disk, for the link-preview pictures; ?disk=9: the whole row
const forceEgg = new URLSearchParams(location.search).get("egg");   // ?egg=door|eyes|face: do that one now, and keep doing it   // ?hold: load the disk but stay, to look at the screen
const PLASTIC = ["#34506e", "#23262b", "#6b3d36", "#3d5a44", "#5a4a70"];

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

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#07070a");
  scene.fog = new THREE.FogExp2("#07070a", 0.11);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 30);

  /* ── small helpers ── */
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const std = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
  const box = (parent, w, h, d, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  /* the same, with its edges eased: nothing made of plastic or wood has a perfectly sharp corner */
  const rbox = (parent, w, h, d, mat, x = 0, y = 0, z = 0, r = 0.004) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const cyl = (parent, rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 20) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const cable = (pts, r, mat) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, r, 6), mat);
    m.castShadow = true;
    scene.add(m);
    return m;
  };
  /* a mottled surface: speckle and a few large stains, drawn once */
  const mottled = (base, dark, light, stains, repeat) => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = rnd() < 0.5 ? dark : light;
      g.globalAlpha = 0.05 + rnd() * 0.1;
      g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    for (let i = 0; i < stains; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 20 + rnd() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, dark);
      gr.addColorStop(1, "transparent");
      g.globalAlpha = 0.12 + rnd() * 0.15;
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    return t;
  };

  /* ── the room ── */
  const RW = 6.4, RD = 5.6, RH = 2.7;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), std("#ffffff", 0.95, { map: mottled("#4b4a47", "#1d1c1b", "#77736b", 14, 3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(RW, RH, RD), std("#ffffff", 1, { map: mottled("#6f6a5c", "#2c2a25", "#8d8777", 10, 2), side: THREE.BackSide }));
  walls.position.y = RH / 2;
  walls.receiveShadow = true;
  scene.add(walls);
  const trim = std("#2b2925", 0.9);
  box(scene, RW, 0.1, 0.03, trim, 0, 0.05, -RD / 2 + 0.015);
  box(scene, 0.03, 0.1, RD, trim, -RW / 2 + 0.015, 0.05, 0);
  box(scene, 0.03, 0.1, RD, trim, RW / 2 - 0.015, 0.05, 0);
  /* a door that has stayed shut, with a line of corridor light under it */
  const door = new THREE.Group();
  door.position.set(1.05, 0, -RD / 2 + 0.02);
  box(door, 0.92, 2.06, 0.04, std("#4d463a", 0.8), 0, 1.03, 0);
  box(door, 1.04, 0.07, 0.06, trim, 0, 2.1, 0);
  box(door, 0.06, 2.1, 0.06, trim, -0.5, 1.05, 0);
  box(door, 0.06, 2.1, 0.06, trim, 0.5, 1.05, 0);
  box(door, 0.03, 0.03, 0.09, std("#8a8474", 0.4, { metalness: 0.7 }), 0.36, 1.0, 0.04);
  /* its pane of frosted glass, lit by whatever is left on in the corridor, and the gap under it. Now and then somebody
     goes past (see "eggs"): a person in metres, 1.75 tall, walking with a step and a bob, not sliding. */
  const walker = { fx: { value: -5 }, bob: { value: 0 }, face: { value: 0 }, lean: { value: 0 }, hand: { value: 0 }, dir: { value: 1 }, phase: { value: 0 }, there: { value: 1 }, print: { value: 0 } };
  const pane = new THREE.ShaderMaterial({
    uniforms: walker,
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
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
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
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
  sill.position.set(0, 0.01, 0.031);
  door.add(sill);
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.72), pane);
  glassPane.position.set(0, 1.5, 0.022);
  door.add(glassPane);
  box(door, 0.56, 0.03, 0.03, trim, 0, 1.875, 0.03);
  box(door, 0.56, 0.03, 0.03, trim, 0, 1.125, 0.03);
  for (const x of [-0.275, 0.275]) box(door, 0.03, 0.75, 0.03, trim, x, 1.5, 0.03);
  scene.add(door);
  /* pipes along the ceiling */
  const pipeMat = std("#55534c", 0.6, { metalness: 0.4 });
  for (const [z, r] of [[-2.2, 0.05], [-2.05, 0.03]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, RW, 10), pipeMat);
    p.rotation.z = Math.PI / 2;
    p.position.set(0, RH - 0.18, z);
    scene.add(p);
  }

  /* shelving along the back and the left wall, with boxes that were never unpacked */
  const steel = std("#3d4144", 0.7, { metalness: 0.5 });
  const card = ["#8a6c47", "#7b603f", "#94774f", "#6e5639"].map((c) => std(c, 0.95));
  const tape = std("#b89b68", 0.6);
  const shelving = (x, z, ry, w) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    for (const px of [-w / 2, w / 2]) for (const pz of [-0.22, 0.22]) box(g, 0.035, 2.0, 0.035, steel, px, 1.0, pz);
    for (const y of [0.12, 0.62, 1.12, 1.62, 1.99]) {
      box(g, w, 0.025, 0.48, steel, 0, y, 0);
      if (y > 1.9) continue;
      let cx = -w / 2 + 0.08;
      while (cx < w / 2 - 0.2) {
        const bw = 0.22 + rnd() * 0.22, bh = 0.16 + rnd() * 0.24, bd = 0.28 + rnd() * 0.14;
        if (rnd() < 0.78 && cx + bw < w / 2 - 0.04) {
          const b = box(g, bw, bh, bd, card[Math.floor(rnd() * card.length)], cx + bw / 2, y + 0.0125 + bh / 2, (rnd() - 0.5) * 0.06);
          b.rotation.y = (rnd() - 0.5) * 0.16;
          box(b, 0.05, 0.002, bd + 0.002, tape, 0, bh / 2, 0).castShadow = false;
          box(b, bw + 0.002, bh * 0.36, 0.002, tape, 0, bh * 0.32, bd / 2).scale.x = 0.12;
        }
        cx += bw + 0.03 + rnd() * 0.12;
      }
    }
    scene.add(g);
  };
  shelving(-1.25, -RD / 2 + 0.3, 0, 1.7);
  shelving(RW / 2 - 0.3, 0.2, -Math.PI / 2, 1.8);
  shelving(-RW / 2 + 0.3, -0.5, Math.PI / 2, 1.8);
  /* a pile on the floor, and a filing cabinet */
  for (const [x, y, z, w, h, d, r] of [[2.2, 0.2, -0.9, 0.5, 0.4, 0.42, 0.2], [2.25, 0.56, -0.92, 0.42, 0.32, 0.36, -0.15], [1.7, 0.16, -1.25, 0.4, 0.32, 0.34, 0.5], [-1.6, 0.17, 0.9, 0.44, 0.34, 0.36, -0.4], [2.3, 0.15, 0.2, 0.36, 0.3, 0.3, 0.1]]) {
    box(scene, w, h, d, card[Math.floor(rnd() * card.length)], x, y, z).rotation.y = r;
  }
  const cab = new THREE.Group();
  cab.position.set(RW / 2 - 0.32, 0, -1.9);
  box(cab, 0.5, 1.3, 0.6, std("#56605a", 0.6, { metalness: 0.3 }), 0, 0.65, 0);
  for (const y of [0.24, 0.66, 1.08]) {
    box(cab, 0.02, 0.36, 0.52, std("#4b544f", 0.6, { metalness: 0.3 }), -0.255, y, 0);
    box(cab, 0.02, 0.02, 0.14, std("#9a988c", 0.4, { metalness: 0.8 }), -0.27, y + 0.08, 0);
  }
  scene.add(cab);

  /* ── the desk: a drawer pedestal on the left, a panel leg on the right ── */
  const TOP = 0.74;
  const wood = std("#ffffff", 0.62, { map: mottled("#5d452f", "#2a1d12", "#7a5d41", 6, 1) });
  const woodDk = std("#3f2f20", 0.75);
  const chrome = std("#a9aaa6", 0.3, { metalness: 0.9 });
  const desk = new THREE.Group();
  rbox(desk, 1.52, 0.036, 0.84, wood, 0, TOP - 0.018, 0.05, 0.007);
  rbox(desk, 0.42, TOP - 0.1, 0.72, woodDk, -0.52, (TOP - 0.1) / 2 + 0.06, 0.05, 0.005);
  for (let i = 0; i < 3; i++) {
    const y = 0.17 + i * 0.2;
    rbox(desk, 0.38, 0.185, 0.02, wood, -0.52, y, 0.415, 0.004);
    rbox(desk, 0.12, 0.012, 0.014, chrome, -0.52, y + 0.045, 0.432, 0.004);
  }
  box(desk, 0.4, 0.06, 0.68, std("#151412", 0.9), -0.52, 0.03, 0.05);
  rbox(desk, 0.03, TOP - 0.036, 0.74, woodDk, 0.72, (TOP - 0.036) / 2, 0.05, 0.004);
  box(desk, 1.04, 0.36, 0.018, woodDk, 0.2, TOP - 0.22, -0.3);
  scene.add(desk);

  /* ── the chair, pushed back and left where it stopped ── */
  const chair = new THREE.Group();
  const cloth = std("#2b3837", 1), shell = std("#1b1c1e", 0.55);
  rbox(chair, 0.48, 0.09, 0.47, cloth, 0, 0.47, 0, 0.04);
  rbox(chair, 0.46, 0.025, 0.45, shell, 0, 0.42, 0, 0.01);
  const back = new THREE.Group();
  rbox(back, 0.44, 0.5, 0.075, cloth, 0, 0.3, 0, 0.035);
  rbox(back, 0.42, 0.46, 0.02, shell, 0, 0.3, -0.035, 0.01);
  back.position.set(0, 0.56, -0.23);
  back.rotation.x = -0.14;
  chair.add(back);
  rbox(chair, 0.06, 0.24, 0.03, shell, 0, 0.5, -0.24, 0.01);
  for (const x of [-0.27, 0.27]) {
    rbox(chair, 0.05, 0.03, 0.28, shell, x, 0.68, -0.02, 0.012);
    rbox(chair, 0.025, 0.2, 0.03, shell, x, 0.58, 0.04, 0.008);
  }
  cyl(chair, 0.022, 0.022, 0.2, chrome, 0, 0.31, 0, 12);
  cyl(chair, 0.032, 0.032, 0.14, shell, 0, 0.17, 0, 12);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const leg = rbox(chair, 0.3, 0.028, 0.04, shell, Math.cos(a) * 0.16, 0.09, Math.sin(a) * 0.16, 0.01);
    leg.rotation.y = -a;
    leg.rotation.z = -0.1;
    const wheel = cyl(chair, 0.027, 0.027, 0.035, std("#101113", 0.5), Math.cos(a) * 0.3, 0.027, Math.sin(a) * 0.3, 12);
    wheel.rotation.set(Math.PI / 2, 0, a + 0.6);
  }
  chair.position.set(0.78, 0, 0.95);
  chair.rotation.y = -2.5;
  scene.add(chair);

  /* ── the computer ── */
  const beige = std("#bdb49a", 0.72), beigeDk = std("#a0977f", 0.78), beigeLt = std("#c9c1a8", 0.7), slotMat = std("#111110", 0.9);
  const grey = std("#77736a", 0.7);
  const pc = new THREE.Group();
  const CASE_H = 0.15, CASE_F = 0.09;                 // height of the case, z of its front face
  rbox(pc, 0.46, CASE_H - 0.008, 0.42, beige, 0, TOP + 0.008 + (CASE_H - 0.008) / 2, CASE_F - 0.21, 0.006);
  for (const x of [-0.19, 0.19]) for (const z of [-0.03, -0.36]) box(pc, 0.03, 0.008, 0.03, slotMat, x, TOP + 0.004, CASE_F + z);
  /* the front: a plate with grooves across it, vents, the switches, and the two drives */
  rbox(pc, 0.452, CASE_H - 0.02, 0.008, beigeLt, 0, TOP + 0.008 + (CASE_H - 0.008) / 2, CASE_F, 0.003);
  const F = CASE_F + 0.0045;
  for (let i = 0; i < 4; i++) box(pc, 0.24, 0.0014, 0.001, beigeDk, -0.1, TOP + 0.118 + i * 0.006, F).castShadow = false;
  for (let i = 0; i < 9; i++) box(pc, 0.007, 0.046, 0.001, slotMat, -0.2 + i * 0.016, TOP + 0.045, F).castShadow = false;
  rbox(pc, 0.026, 0.02, 0.006, beigeDk, -0.035, TOP + 0.09, F, 0.002);                                               // power
  rbox(pc, 0.012, 0.008, 0.005, grey, -0.035, TOP + 0.064, F, 0.002);                                                // reset
  rbox(pc, 0.012, 0.008, 0.005, grey, -0.015, TOP + 0.064, F, 0.002);                                                // turbo
  box(pc, 0.006, 0.006, 0.003, new THREE.MeshBasicMaterial({ color: "#6fcf62" }), -0.035, TOP + 0.048, F + 0.001);
  box(pc, 0.006, 0.006, 0.003, new THREE.MeshBasicMaterial({ color: "#d98a2b" }), -0.015, TOP + 0.048, F + 0.001);
  box(pc, 0.034, 0.018, 0.002, slotMat, -0.075, TOP + 0.088, F);                                                     // the speed display
  for (const x of [-0.083, -0.068]) box(pc, 0.009, 0.012, 0.001, new THREE.MeshBasicMaterial({ color: "#c24a1c" }), x, TOP + 0.088, F + 0.0012);
  rbox(pc, 0.03, 0.007, 0.002, std("#7c8791", 0.4, { metalness: 0.6 }), -0.19, TOP + 0.094, F, 0.001);                // badge
  /* the 5.25" drive nobody has used since: a slot and a latch */
  rbox(pc, 0.152, 0.044, 0.006, beigeDk, 0.115, TOP + 0.043, F - 0.001, 0.002);
  box(pc, 0.138, 0.005, 0.004, slotMat, 0.115, TOP + 0.045, F + 0.001);
  rbox(pc, 0.03, 0.012, 0.012, beige, 0.115, TOP + 0.047, F + 0.006, 0.003).rotation.z = 0.02;
  box(pc, 0.006, 0.004, 0.003, new THREE.MeshBasicMaterial({ color: "#2a2416" }), 0.058, TOP + 0.03, F + 0.002);
  /* the 3.5" drive */
  const SLOT = new THREE.Vector3(0.115, TOP + 0.103, CASE_F);
  rbox(pc, 0.112, 0.034, 0.006, beigeDk, SLOT.x, SLOT.y - 0.004, F - 0.001, 0.002);
  box(pc, 0.096, 0.012, 0.003, grey, SLOT.x, SLOT.y, F + 0.0015);
  box(pc, 0.093, 0.0055, 0.005, slotMat, SLOT.x, SLOT.y, F + 0.001);
  rbox(pc, 0.014, 0.008, 0.008, beige, SLOT.x + 0.036, SLOT.y - 0.014, F + 0.003, 0.002);                             // eject
  const led = box(pc, 0.008, 0.004, 0.003, new THREE.MeshBasicMaterial({ color: "#2a2416" }), SLOT.x - 0.04, SLOT.y - 0.014, F + 0.002);
  /* the monitor: a swivel foot, a frame around the glass, and the tube tapering away behind it */
  const MON_F = 0.04, SCR_Y = TOP + CASE_H + 0.2, OW = 0.3, OH = 0.228, GY = SCR_Y + 0.008;
  cyl(pc, 0.115, 0.125, 0.016, beigeDk, 0, TOP + CASE_H + 0.008, -0.13, 28);
  cyl(pc, 0.07, 0.095, 0.03, beige, 0, TOP + CASE_H + 0.028, -0.13, 24);
  rbox(pc, 0.4, 0.046, 0.05, beige, 0, GY + OH / 2 + 0.022, MON_F - 0.025, 0.008);
  rbox(pc, 0.4, 0.064, 0.05, beige, 0, GY - OH / 2 - 0.031, MON_F - 0.025, 0.008);
  for (const x of [-1, 1]) rbox(pc, 0.052, OH + 0.02, 0.05, beige, x * (OW / 2 + 0.025), GY, MON_F - 0.025, 0.008);
  for (const [w, h, x, y] of [[OW + 0.004, 0.006, 0, OH / 2 + 0.002], [OW + 0.004, 0.006, 0, -OH / 2 - 0.002], [0.006, OH, OW / 2 + 0.002, 0], [0.006, OH, -OW / 2 - 0.002, 0]]) box(pc, w, h, 0.03, slotMat, x, GY + y, MON_F - 0.017).castShadow = false;
  const MCY = GY - 0.009, MH = 0.338;
  rbox(pc, 0.4, MH, 0.08, beige, 0, MCY, MON_F - 0.085, 0.01);
  const tubeGeo = new THREE.BoxGeometry(0.375, MH - 0.03, 0.27, 1, 1, 1);
  for (let i = 0, p = tubeGeo.attributes.position; i < p.count; i++) if (p.getZ(i) < 0) { p.setX(i, p.getX(i) * 0.6); p.setY(i, p.getY(i) * 0.62 + 0.01); }
  tubeGeo.computeVertexNormals();
  const tube = new THREE.Mesh(tubeGeo, beigeDk);
  tube.position.set(0, MCY, MON_F - 0.26);
  tube.castShadow = true;
  pc.add(tube);
  cyl(pc, 0.009, 0.009, 0.006, beigeDk, 0.158, GY - OH / 2 - 0.034, MON_F + 0.002, 16).rotation.x = Math.PI / 2;        // power
  box(pc, 0.005, 0.005, 0.002, new THREE.MeshBasicMaterial({ color: "#6fcf62" }), 0.136, GY - OH / 2 - 0.034, MON_F + 0.001);
  for (let i = 0; i < 3; i++) cyl(pc, 0.006, 0.006, 0.005, grey, 0.04 + i * 0.024, GY - OH / 2 - 0.046, MON_F + 0.002, 12).rotation.x = Math.PI / 2;
  rbox(pc, 0.05, 0.009, 0.002, std("#7c8791", 0.4, { metalness: 0.6 }), -0.14, GY - OH / 2 - 0.03, MON_F + 0.0005, 0.001);
  const note = box(pc, 0.045, 0.045, 0.0006, std("#d9c65a", 0.95), -0.172, GY + 0.07, MON_F + 0.001);                  // a note that outlived its reason
  note.rotation.z = 0.08;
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
    g.font = "bold 34px ui-monospace, Menlo, Consolas, monospace";
    lines.forEach((l, i) => g.fillText(l, 256, 200 + (i - (lines.length - 1) / 2) * 48));
    textTex.needsUpdate = true;
  };
  say(["INSERT DISK"]);
  const crt = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 }, ghost: { value: 0 }, img: { value: noThumb }, show: { value: 0 }, wig: { value: 0 }, txt: { value: textTex }, txtA: { value: 1 }, blink: { value: 1 } },
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `
      varying vec2 v; uniform float t, k, show, wig, txtA, blink, ghost; uniform sampler2D img, txt;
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
        /* the layout on the disk, coming through */
        vec3 pic = vec3(texture2D(img, u + vec2(.004, 0.) * (1. + 4. * wig)).r, texture2D(img, u).g, texture2D(img, u - vec2(.004, 0.) * (1. + 4. * wig)).b);
        vec3 col = mix(snow, pic * 1.15 + snow * .16, show);
        float ink = texture2D(txt, vec2(u.x, u.y)).a * txtA * blink;
        col = mix(col, vec3(.72, .95, .78), ink * .9);
        col *= .82 + .18 * sin(u.y * 165. * 3.14159);
        col *= 1. - .35 * dot(c, c) * .5;
        col = col * edge * 1.2;
        /* the room's one lamp, in the glass */
        col += vec3(.9, .8, .6) * .05 * smoothstep(.5, 0., length((v - vec2(.3, .8)) * vec2(1., 1.6)));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  const glassGeo = new THREE.PlaneGeometry(SW, SH, 20, 16);
  for (let i = 0, p = glassGeo.attributes.position; i < p.count; i++) p.setZ(i, -0.18 * (p.getX(i) ** 2 + p.getY(i) ** 2));
  const screen = new THREE.Mesh(glassGeo, crt);
  screen.position.set(0, GY, MON_F - 0.012);
  pc.add(screen);
  /* the keyboard: sloped, every key its own cap, the wide ones where they belong */
  const kb = new THREE.Group();
  rbox(kb, 0.456, 0.02, 0.172, beige, 0, 0.01, -0.086, 0.006);
  rbox(kb, 0.444, 0.004, 0.118, beigeDk, 0, 0.0195, -0.097, 0.002);
  const U = 0.019, capGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0, p = capGeo.attributes.position; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.8); p.setZ(i, p.getZ(i) * 0.74 - 0.06); }
  capGeo.translate(0, 0.5, 0);
  capGeo.computeVertexNormals();
  const keys = [];
  const row = (x0, z, widths, tone) => { let x = x0; for (const w of widths) { if (w > 0) keys.push([x + (w * U) / 2, z, w * U - 0.0022, tone && (w > 1 || tone === 2)]); x += Math.abs(w) * U; } };
  const ones = (n) => Array(n).fill(1);
  const ZR = [-0.15, -0.124, -0.105, -0.086, -0.067, -0.048], X0 = -0.218;
  row(X0, ZR[0], [1, -1, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1], 2);
  row(X0, ZR[1], [...ones(13), 2], 1);
  row(X0, ZR[2], [1.5, ...ones(12), 1.5], 1);
  row(X0, ZR[3], [1.75, ...ones(11), 2.25], 1);
  row(X0, ZR[4], [2.25, ...ones(10), 2.75], 1);
  row(X0, ZR[5], [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25], 1);
  for (const i of [0, 1, 2]) row(X0 + 15.4 * U, ZR[i], ones(3), 2);
  row(X0 + 15.4 * U, ZR[4], [-1, 1, -1], 2);
  row(X0 + 15.4 * U, ZR[5], ones(3), 2);
  for (const i of [1, 2, 3, 4]) row(X0 + 18.8 * U, ZR[i], ones(4), 0);
  row(X0 + 18.8 * U, ZR[5], [2, 1, 1], 0);
  const caps = new THREE.InstancedMesh(capGeo, std("#ffffff", 0.7), keys.length);
  const mtx = new THREE.Matrix4(), tint = new THREE.Color();
  keys.forEach(([x, z, w, dark], i) => {
    mtx.makeScale(w, 0.0085, 0.0168).setPosition(x, 0.0205, z);
    caps.setMatrixAt(i, mtx);
    caps.setColorAt(i, tint.set(dark ? "#8f8a7c" : "#c4bca4"));
  });
  caps.castShadow = caps.receiveShadow = true;
  kb.add(caps);
  for (let i = 0; i < 3; i++) box(kb, 0.004, 0.001, 0.002, new THREE.MeshBasicMaterial({ color: i ? "#2a2416" : "#6fcf62" }), 0.165 + i * 0.019, 0.0218, -0.155);
  kb.position.set(0, TOP, 0.29);
  kb.rotation.set(0.075, 0.03, 0, "YXZ");
  pc.add(kb);
  scene.add(pc);
  /* cables: keyboard to the back of the case, power down behind the desk to a strip on the floor */
  const rubber = std("#18181a", 0.7), cream = std("#aaa28b", 0.7);
  cable([[0.12, TOP + 0.02, 0.12], [0.26, TOP + 0.006, 0.07], [0.3, TOP + 0.005, -0.1], [0.27, TOP + 0.005, -0.28], [0.15, TOP + 0.03, -0.33]], 0.0028, cream);
  cable([[-0.1, TOP + 0.05, -0.33], [-0.12, TOP + 0.02, -0.4], [-0.1, 0.5, -0.43], [0.1, 0.05, -0.5], [0.5, 0.02, -0.62], [0.9, 0.02, -0.5]], 0.004, rubber);
  cable([[0.05, TOP + 0.2, -0.36], [0.08, TOP + 0.02, -0.41], [0.2, 0.4, -0.44], [0.6, 0.03, -0.55], [0.95, 0.02, -0.48]], 0.004, rubber);
  rbox(scene, 0.3, 0.035, 0.055, std("#c8c2b0", 0.6), 1.08, 0.018, -0.48, 0.006).rotation.y = 0.2;
  box(scene, 0.012, 0.008, 0.02, new THREE.MeshBasicMaterial({ color: "#c2411c" }), 0.96, 0.037, -0.5).rotation.y = 0.2;
  /* a mug, long dry; papers; a pen */
  /* turned on a wheel, as a mug is: a wall with thickness, a rounded lip, a hollow with a dried ring at the bottom */
  const glaze = std("#cfc8b4", 0.28), glazeBand = std("#28405c", 0.3);
  const profile = [[0, 0], [0.031, 0], [0.0345, 0.003], [0.037, 0.03], [0.0385, 0.086], [0.0378, 0.0895], [0.0362, 0.0905], [0.0348, 0.0892], [0.0342, 0.086], [0.0328, 0.012], [0.03, 0.0075], [0, 0.007]].map(([x, y]) => new THREE.Vector2(x, y));
  const mug = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), glaze);
  mug.castShadow = mug.receiveShadow = true;
  mug.position.set(-0.5, TOP, 0.18);
  scene.add(mug);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0386, 0.0379, 0.012, 40, 1, true), glazeBand);
  band.position.y = 0.068;
  mug.add(band);
  const dregs = new THREE.Mesh(new THREE.CircleGeometry(0.031, 32), std("#2a1a10", 0.9));
  dregs.rotation.x = -Math.PI / 2;
  dregs.position.y = 0.0078;
  mug.add(dregs);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0336, 0.0332, 0.004, 40, 1, true), std("#5a4129", 0.9, { side: THREE.BackSide }));
  ring.position.y = 0.05;
  mug.add(ring);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0058, 12, 28, Math.PI * 1.08), glaze);
  handle.rotation.z = -Math.PI / 2 - 0.12;
  handle.scale.set(1.12, 0.82, 1);
  handle.position.set(0.0365, 0.047, 0);
  handle.castShadow = true;
  mug.add(handle);
  mug.rotation.y = 0.9;
  /* the ring it left on the desk the last time it was moved */
  const stain = new THREE.Mesh(new THREE.RingGeometry(0.031, 0.034, 40), new THREE.MeshBasicMaterial({ color: "#1c120a", transparent: true, opacity: 0.35, depthWrite: false }));
  stain.rotation.x = -Math.PI / 2;
  stain.position.set(-0.41, TOP + 0.0004, 0.24);
  scene.add(stain);
  for (let i = 0; i < 6; i++) {
    const sheet = box(scene, 0.21, 0.0012, 0.297, std(i % 2 ? "#cdc7b6" : "#bdb7a5", 0.95), 0.5 + (rnd() - 0.5) * 0.02, TOP + 0.001 + i * 0.0013, 0.05 + (rnd() - 0.5) * 0.02);
    sheet.rotation.y = 0.15 + (rnd() - 0.5) * 0.25;
  }
  const pen = cyl(scene, 0.004, 0.004, 0.14, std("#1d2a4a", 0.4), 0.45, TOP + 0.013, 0.1, 8);
  pen.rotation.set(Math.PI / 2, 0, 0.9);

  /* ── light: one lamp over the desk, and whatever the screen gives off ── */
  scene.add(new THREE.HemisphereLight("#8fa0c0", "#201a14", 0.2));
  const lamp = new THREE.SpotLight("#ffcf94", 6.5, 7, 1.02, 0.7, 1.6);
  lamp.position.set(-0.25, 2.25, 0.5);
  lamp.target.position.set(0, TOP, 0.05);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 0.3;
  lamp.shadow.camera.far = 5;
  lamp.shadow.bias = -0.0015;
  lamp.shadow.radius = 4;
  scene.add(lamp, lamp.target);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 20, 1, true), std("#27352d", 0.5, { side: THREE.DoubleSide, metalness: 0.3 }));
  shade.position.set(-0.25, 2.33, 0.5);
  scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffe9c0" }));
  bulb.position.set(-0.25, 2.28, 0.5);
  scene.add(bulb);
  box(scene, 0.008, RH - 2.4, 0.008, slotMat, -0.25, (RH + 2.4) / 2, 0.5).castShadow = false;
  const glow = new THREE.PointLight("#a9c4e6", 0.5, 2.6, 1.8);
  glow.position.set(0, SCR_Y, MON_F + 0.25);
  scene.add(glow);
  /* dust in the lamp's cone: soft round motes, no two the same size */
  const DUST = 180, dust = new Float32Array(DUST * 3), dustSize = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dust.set([(rnd() - 0.5) * 2.2, 0.6 + rnd() * 1.6, (rnd() - 0.5) * 2.0 + 0.3], i * 3);
    dustSize[i] = 0.5 + rnd() * rnd() * 2.2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  dustGeo.setAttribute("size", new THREE.BufferAttribute(dustSize, 1));
  const motes = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: { px: { value: renderer.getPixelRatio() } },
    vertexShader: "attribute float size; uniform float px; varying float a; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = px * size * 3.2 / -mv.z; a = smoothstep(.25, .7, -mv.z) * (.35 + .25 * size) * smoothstep(1.25, .35, length(position.xz - vec2(-.25, .5))); }",
    fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .86, .66), a * .55 * smoothstep(1., .15, d)); }",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  scene.add(motes);

  /* ── the disks ── */
  const shutterMat = std("#b9bcc0", 0.35, { metalness: 0.85 });
  /* the shell: rounded, with the one clipped corner that says which way round it goes */
  const diskGeo = (() => {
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
    return geo;
  })();
  /* a soft light on the desk under each disk, breathing: these are what the room is for */
  const haloTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,.9)");
    gr.addColorStop(0.45, "rgba(255,255,255,.28)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const family = getComputedStyle(document.body).fontFamily || "serif";
  const disks = links.map((a, i) => {
    const name = a.querySelector("h2")?.textContent.trim() || a.textContent.trim();
    const about = a.querySelector("p")?.textContent.trim() || "";
    const thumb = a.querySelector("img");
    const g = new THREE.Group();
    const plastic = std(PLASTIC[i % PLASTIC.length], 0.5, { emissive: PLASTIC[i % PLASTIC.length], emissiveIntensity: 0 });
    const body = new THREE.Mesh(diskGeo, plastic);
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    box(g, 0.064, 0.0036, 0.033, std("#0f1012", 0.6), -0.004, 0, -0.0305).castShadow = false;          // the track the shutter slides in
    box(g, 0.047, 0.0042, 0.031, shutterMat, -0.012, 0, -0.0312);
    box(g, 0.011, 0.0043, 0.021, slotMat, -0.022, 0, -0.0312).castShadow = false;                      // its window
    box(g, 0.005, 0.0038, 0.005, slotMat, 0.038, 0, 0.04).castShadow = false;                          // write-protect
    box(g, 0.005, 0.0038, 0.005, slotMat, -0.038, 0, 0.04).castShadow = false;
    /* the label: the layout as it looks, and its name written under it */
    const lc = document.createElement("canvas");
    lc.width = 384;
    lc.height = 288;
    const tex = new THREE.CanvasTexture(lc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const paint = () => {
      const c = lc.getContext("2d");
      c.fillStyle = "#e9e2cf";
      c.fillRect(0, 0, 384, 288);
      if (thumb && thumb.complete && thumb.naturalWidth) {
        const s = Math.max(352 / thumb.naturalWidth, 172 / thumb.naturalHeight), w = thumb.naturalWidth * s, h = thumb.naturalHeight * s;
        c.save();
        c.beginPath();
        c.rect(16, 16, 352, 172);
        c.clip();
        c.drawImage(thumb, 16 + (352 - w) / 2, 16 + (172 - h) / 2, w, h);
        c.restore();
      } else {
        c.fillStyle = "#cfc7b2";
        c.fillRect(16, 16, 352, 172);
      }
      c.strokeStyle = "rgba(40, 60, 110, .35)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(16, 262);
      c.lineTo(368, 262);
      c.stroke();
      c.fillStyle = "#22201b";
      c.font = `italic 500 56px ${family}`;
      c.textBaseline = "alphabetic";
      c.fillText(name, 20, 250);
      c.font = `400 22px ${family}`;
      c.fillStyle = "#6b6557";
      c.textAlign = "right";
      c.fillText(`disk ${i + 1}`, 366, 250);
      c.textAlign = "left";
      tex.needsUpdate = true;
    };
    paint();
    if (thumb && !thumb.complete) thumb.addEventListener("load", paint, { once: true });
    document.fonts?.load(`italic 500 56px ${family}`).then(paint, () => {});
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.076, 0.057), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0 }));
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.0018, 0.0155);
    label.receiveShadow = true;
    g.add(label);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.05, 0.108), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.userData.disk = i;
    hit.visible = false;                                   // the ray still finds it
    g.add(hit);
    const home = new THREE.Vector3((i - (links.length - 1) / 2) * 0.135, TOP + 0.0019, 0.375);
    const yaw = (rnd() - 0.5) * 0.3;
    g.position.copy(home);
    g.rotation.set(0, yaw, 0, "YXZ");
    scene.add(g);
    /* what the screen shows of it */
    let pic = noThumb;
    if (thumb) {
      pic = new THREE.Texture(thumb);
      pic.colorSpace = THREE.SRGBColorSpace;
      const ok = () => { pic.needsUpdate = true; };
      if (thumb.complete && thumb.naturalWidth) ok();
      else thumb.addEventListener("load", ok, { once: true });
    }
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshBasicMaterial({ map: haloTex, color: "#ffd9a8", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(home.x, TOP + 0.0006, home.z);
    scene.add(halo);
    return { a, name, about, g, hit, home, yaw, pic, lift: 0, plastic, label, halo };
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
  const EYE_SPOTS = [[-0.72, 1.8, -2.2], [-1.75, 1.3, -2.2], [0.32, 2.34, -2.5], [-2.6, 1.8, -1.2]];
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
        const spot = EYE_SPOTS[Math.floor(Math.random() * EYE_SPOTS.length)];
        eyes.position.set(...spot);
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
  const firstTouch = () => {
    sound();
    if (audio && audio.ctx.state === "suspended" && !document.hidden) audio.ctx.resume();
    if (audio && audio.ctx.state === "running") GESTURES.forEach((g) => removeEventListener(g, firstTouch));
  };
  GESTURES.forEach((g) => addEventListener(g, firstTouch));
  soundBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (audio && !muted) { muted = true; audio.out.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.08); }
    else { muted = false; if (audio) { audio.ctx.resume(); audio.out.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.2); } else sound(); }
    try { localStorage.setItem("room-sound", muted ? "off" : "on"); } catch {}
    label();
  });
  soundBtn?.addEventListener("pointerdown", (e) => e.stopPropagation());
  label();

  /* ── pointer, camera ── */
  const ptr = { x: 0, y: coarse ? -0.25 : 0.35, seen: false };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let hover = -1, focused = shotDisk < disks.length ? shotDisk : -1, picked = -1, pickedAt = 0, gone = false;
  const caption = document.getElementById("caption");
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ptr.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    ptr.seen = true;
  };
  const hits = disks.map((d) => d.hit);
  const pickAt = () => {
    ndc.set(ptr.x, ptr.y);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(hits, false)[0];
    return h ? h.object.userData.disk : -1;
  };
  canvas.addEventListener("pointermove", at);
  canvas.addEventListener("pointerdown", at);
  canvas.addEventListener("pointerleave", () => { ptr.seen = false; });
  canvas.addEventListener("click", (e) => {
    at(e);
    const i = pickAt();
    if (i >= 0) insert(i);
  });
  /* the page's own links still work from the keyboard: focus lifts the disk, Enter loads it the same way */
  links.forEach((a, i) => {
    a.addEventListener("focus", () => { focused = i; });
    a.addEventListener("blur", () => { if (focused === i) focused = -1; });
    a.addEventListener("click", (e) => {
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
    picked = -1;
    hover = -1;
    gone = false;
    seated = false;
    if (audio && !muted) audio.out.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.3);
    said = "";
    say(["INSERT DISK"]);
    crt.uniforms.show.value = crt.uniforms.wig.value = 0;
    crt.uniforms.txtA.value = 1;
    led.material.color.set("#2a2416");
    if (caption) caption.textContent = "";
  }
  addEventListener("pageshow", (e) => { if (e.persisted) { reset(); wake(); } });

  const SCREEN_POS = new THREE.Vector3(0, TOP + 0.5, 1.2), SCREEN_AIM = new THREE.Vector3(0, SCR_Y - 0.085, 0);
  const DISK_POS = new THREE.Vector3(0, TOP + 0.45, 0.9), DISK_AIM = new THREE.Vector3(0, TOP + 0.1, 0.16);
  const pos = SCREEN_POS.clone(), aim = SCREEN_AIM.clone(), wantPos = new THREE.Vector3(), wantAim = new THREE.Vector3();
  let down = coarse ? 0.6 : 0, fit = 1;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    motes.material.uniforms.px.value = renderer.getPixelRatio();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    /* a narrow window steps back, so the desk still fits across it */
    fit = Math.max(1, 0.72 / camera.aspect);
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  const ease = (x) => x * x * (3 - 2 * x), clamp = (x) => Math.min(1, Math.max(0, x));
  const seg = (t, a, b) => ease(clamp((t - a) / (b - a)));
  const tmp = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
  let last = performance.now(), said = "", raf = 0, settle = 30;
  /* exactly one frame is ever waiting: hiding the tab cancels it, showing the tab (or coming Back) asks for one */
  function wake() { cancelAnimationFrame(raf); last = performance.now(); raf = document.hidden ? 0 : requestAnimationFrame(frame); }
  document.addEventListener("visibilitychange", () => { if (audio && !muted) audio.ctx[document.hidden ? "suspend" : "resume"](); wake(); });

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)), t = now / 1000;
    last = now;
    const k = 1 - Math.exp(-dt * 5);
    const since = picked >= 0 ? Math.max(0, (now - pickedAt) / 1000) : -1;
    const S = calm ? 0.45 : 1;                                   // the whole insertion, shorter for reduced motion

    /* which disk is under the pointer */
    if (picked < 0) {
      const h = ptr.seen && !coarse ? pickAt() : -1;
      if (h !== hover) {
        hover = h;
        canvas.style.cursor = h >= 0 ? "pointer" : "default";
      }
      const shown = hover >= 0 ? hover : focused;
      if (shown >= 0 && crt.uniforms.img.value !== disks[shown].pic) crt.uniforms.img.value = disks[shown].pic;
      crt.uniforms.show.value += ((shown >= 0 ? 0.34 : 0) - crt.uniforms.show.value) * k;
    }

    /* the camera: pointer low, look at the disks; pointer high, look at the screen */
    let want = clamp((0.15 - ptr.y) / 0.85);
    if (focused >= 0 && !ptr.seen) want = 1;
    if (picked >= 0) want = 0;
    if (calm) down = 0.55;                                       // reduced motion: one view of both, and it stays put
    else down += (ease(want) - down) * (1 - Math.exp(-dt * (picked >= 0 ? 2.2 : 3.2)));
    wantPos.lerpVectors(SCREEN_POS, DISK_POS, down);
    wantAim.lerpVectors(SCREEN_AIM, DISK_AIM, down);
    /* step back along the line of sight when the window is narrow */
    wantPos.add(tmp.subVectors(wantPos, wantAim).multiplyScalar(fit - 1));
    if (!calm) wantPos.y += Math.sin(t * 0.7) * 0.004;
    pos.lerp(wantPos, k);
    aim.lerp(wantAim, k);
    camera.position.copy(pos);
    camera.lookAt(aim);
    if (shotDisk >= 0) {
      const d = disks[shotDisk], snd = document.getElementById("sound");
      if (snd) snd.style.display = "none";
      if (d) { camera.position.set(d.home.x * 0.9, d.home.y + 0.15, d.home.z + 0.15); camera.lookAt(d.home.x, d.home.y + 0.012, d.home.z - 0.02); }
      else { camera.position.set(0, TOP + 0.3, 0.78); camera.lookAt(0, TOP + 0.05, 0.22); }
    }

    /* the disks */
    disks.forEach((d, i) => {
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
        return;
      }
      const up = picked < 0 && (i === hover || i === focused) ? 1 : 0;
      d.lift += (up - d.lift) * (1 - Math.exp(-dt * 9));
      d.g.position.set(d.home.x, d.home.y + d.lift * 0.022, d.home.z - d.lift * 0.004);
      d.g.rotation.set(d.lift * 0.42, d.yaw * (1 - d.lift * 0.7), 0, "YXZ");
    });

    /* the disks breathe, one after the other; the one under the pointer burns steady */
    disks.forEach((d, i) => {
      const s = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.7 - i * 1.1);
      const on = i === picked ? Math.max(0, 1 - since * 3) : picked >= 0 ? 0.4 : 1, hot = d.lift;
      d.halo.material.opacity = on * (0.1 + 0.24 * s + 0.25 * hot);
      d.plastic.emissiveIntensity = on * (0.1 + 0.3 * s + 0.4 * hot);
      d.label.material.emissiveIntensity = on * (0.1 + 0.16 * s + 0.2 * hot);
    });

    /* the drive reads, the picture loses hold, then the layout is there */
    if (picked >= 0) {
      const d = disks[picked], inAt = 1.35 * S;
      const reading = since > inAt;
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
    crt.uniforms.blink.value = picked >= 0 ? 1 : Math.sin(t * 3.2) > -0.2 ? 1 : 0.15;

    eggs(t);
    /* when the picture tears, so does the hiss */
    if (audio) audio.hiss.gain.setTargetAtTime(0.007 + 0.014 * crt.uniforms.wig.value, audio.ctx.currentTime, 0.03);
    if (picked < 0) crt.uniforms.txtA.value = 1 - crt.uniforms.ghost.value / 0.7;

    /* light that is never quite steady */
    const fl = calm ? 1 : 0.96 + 0.04 * Math.sin(t * 23) * Math.sin(t * 7.3) - (Math.sin(t * 0.9) > 0.995 ? 0.25 : 0);
    lamp.intensity = 6.5 * fl;
    glow.intensity = (calm ? 0.5 : 0.42 + 0.14 * Math.sin(t * 47) * Math.sin(t * 31)) * (1 + crt.uniforms.show.value * 0.6);
    if (!calm) {
      const p = dustGeo.attributes.position;
      for (let i = 0; i < DUST; i++) {
        p.array[i * 3] += Math.sin(t * 0.3 + i) * 0.0036 * dt;
        p.array[i * 3 + 1] -= (0.0072 + (i % 5) * 0.0012) * dt;
        if (p.array[i * 3 + 1] < 0.5) p.array[i * 3 + 1] = 2.2;
      }
      p.needsUpdate = true;
    }

    /* shadows are redrawn only while a disk is off the desk, and for a few frames after anything settles */
    if (picked >= 0 || disks.some((d) => d.lift > 0.003 && d.lift < 0.997)) settle = 12;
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
