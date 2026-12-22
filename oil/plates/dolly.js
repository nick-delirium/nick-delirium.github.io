/* dolly: "Waymarks". A high pass under towering cumulus; a footpath climbs to the saddle past a line of cairns left by
   earlier walkers, and by the nearest one somebody has left a lantern burning for whoever comes next.
   Plan: skyline at about .43 with the saddle a little right of centre, a rock peak on the right, a grass shoulder on
   the left. Sun low from the upper left, an hour before it goes: cream and apricot lights, blue-violet shadows, long
   cast shadows. Carried by dusty cerulean, cream and sage. The eye lands lower left: the sunlit cairn, built of flat
   slabs, its dark side warmed by the lantern at its foot; then it goes up the path from cairn to cairn to a walker who
   has nearly reached the saddle. For a second look: a hut with a lit window by the tarn and sheep above it, the stream
   that leaves the tarn, a fall on the peak, gentians in the near grass. */
(window.PLATES = window.PLATES || {}).dolly = `
const float SAD = .08;                                   /* where the pass is */
const float PY = .43;
float ridgeH(float x){
  float h = .43 + .33 * pow(max(1. - abs(x - .58) / .48, 0.), 1.3) + .21 * pow(max(1. - abs(x + .85) / .9, 0.), 1.3);
  float cr = smoothstep(.22, .40, x);
  h += .055 * (1. - .6 * cr) * (fbm3(vec2(x * 7. + 2., 1.)) - .44) * smoothstep(.04, .3, abs(x - SAD));
  h += cr * .020 * (1. - abs(2. * noise(vec2(x * 11., 9.)) - 1.) - .5);                     /* the peak is broken into teeth */
  return h + (.006 + .006 * cr) * (noise(vec2(x * 40., 4.)) - .5);
}
float fgH(float x){ return .25 + .035 * sin(x * 2.6 + .8) + .03 * (noise(vec2(x * 5., 7.)) - .5) + .01 * (noise(vec2(x * 31., 2.)) - .5); }
float pathX(float y){ float t = clamp(y / PY, 0., 1.); return mix(-.10, SAD, t) + .20 * pow(1. - t, .9) * sin(t * 9.5 + 2.3) + .030 * sin(t * 31.) * smoothstep(.55, .8, t) * (1. - smoothstep(.9, 1., t)); }
float pathW(float y){ float t = clamp(y / PY, 0., 1.); return .0065 + .066 * pow(1. - t, 2.); }
/* broken rock as a height field: sharp ribs, soft gullies */
float crag(vec2 q){
  q += .16 * (vec2(noise(q * 2.7), noise(q * 2.7 + 5.)) - .5);
  return .55 * (1. - abs(2. * noise(q) - 1.)) + .30 * (1. - abs(2. * noise(q * 2.3 + 11.) - 1.)) + .15 * (1. - abs(2. * noise(q * 5.1 + 5.) - 1.));
}

vec3 skyc(vec2 p){
  vec3 c = mix(hex(244., 218., 184.), hex(170., 190., 206.), smoothstep(.43, .60, p.y));
  c = mix(c, hex(92., 128., 174.), smoothstep(.55, .80, p.y));
  c = mix(c, hex(58., 88., 142.), smoothstep(.78, 1.02, p.y));
  c = mix(c, hex(250., 222., 184.), .42 * (1. - smoothstep(-.75, .25, p.x)) * (1. - smoothstep(.45, .85, p.y)));
  /* mares' tails, very high, combed one way */
  vec2 q = vec2(p.x * .92 + p.y * .38, p.y * .92 - p.x * .38);
  q.y += .03 * sin(q.x * 5.);
  float ci = smoothstep(.50, .78, noise(vec2(q.x * 2.6 + 4., q.y * 9.))) * smoothstep(.35, .75, noise(vec2(q.x * 9., q.y * 46.)));
  return mix(c, hex(232., 214., 200.), .46 * ci * smoothstep(.60, .80, p.y));
}
/* one cumulus: a heap of round lobes standing on a flat base, lit from the upper left, with smaller heads of cloud
   breaking out over the big ones */
void cumulus(inout vec3 c, vec2 p, vec2 ctr, float w, float h, float sd, float far){
  vec2 b = p - ctr;
  if (abs(b.x) > w * 1.3 || b.y < -.02 || b.y > h * 1.15 + w * .08) return;
  float n1 = noise(b / w * 6. + sd), n2 = noise(b / w * 6. + sd + 31.7);
  vec2 q = b + (vec2(n1, n2) - .5) * w * .13 + (vec2(noise(b / w * 17. + sd), noise(b / w * 17. + sd + 9.)) - .5) * w * .045;
  float best = 9.; vec2 nn = vec2(0.);
  float tw = floor(2.5 + 4. * hash(vec2(sd, 9.)));
  for (int j = 0; j < 13; j++){
    float fj = float(j), r1 = hash(vec2(fj, sd)), r2 = hash(vec2(sd + 2.3, fj)), r3 = hash(vec2(fj + 7.1, sd * 1.7));
    r3 = max(r3, 1. - abs(fj - tw) * .3);
    float t = (fj + .5) / 4.5 - 1. + (r1 - .5) * .16;
    float env = pow(max(1. - t * t, 0.), .8);
    float r = w * (.17 + .13 * r2) * (.55 + .45 * env);
    float cy = max(h * env * (.5 + .5 * r3) - r, r * .2);
    vec2 o = (q - vec2(w * .82 * t, clamp(q.y, 0., cy))) / r;
    if (q.y < cy) o.x *= .55 + .45 * smoothstep(.5, 1., abs(o.x));
    if (j > 8){                                        /* round bellies in front of the columns */
      t = (fj - 8.5) / 2. - 1. + (r1 - .5) * .3;
      env = max(1. - t * t, 0.);
      r = w * (.15 + .09 * r2);
      o = (q - vec2(w * .7 * t, r * .75 + h * env * (.10 + .28 * r3))) / r;
      o *= .88;
    }
    float dd = dot(o, o);
    if (dd < best){ best = dd; nn = o; }
  }
  if (best > 1.) return;
  /* the smaller heads: a billowed field, lit by its own slope toward the sun */
  vec2 bq = b / w * 6.4 + sd * 3. + .7 * (n1 - .5), lw = vec2(-.10, .11);
  float bl = abs(2. * noise(bq) - 1.) + .55 * abs(2. * noise(bq * 2.2 + 3.) - 1.);
  float bl2 = abs(2. * noise(bq + lw * 1.6) - 1.) + .55 * abs(2. * noise((bq + lw) * 2.2 + 3.) - 1.);
  float g = -b.x / w * .35 + (b.y / h - .45) * .9;                    /* the whole heap turns from the light too */
  float s = dot(nn, vec2(-.62, .6)) * .7 + g * .8 + (n1 - .5) * .2 + clamp((bl - bl2) * .80, -.22, .24);
  vec3 col = mix(hex(104., 116., 158.), hex(158., 160., 192.), smoothstep(-.55, -.14, s));
  col = mix(col, hex(222., 190., 184.), smoothstep(-.12, .02, s));                          /* the turn of the light is rosy */
  col = mix(col, hex(252., 236., 208.), smoothstep(0., .20, s));
  col = mix(col, hex(255., 248., 230.), .8 * smoothstep(.45, .85, s));
  col = mix(col, hex(98., 108., 148.), .78 * (1. - smoothstep(0., .20 * h, b.y)));
  col = mix(col, hex(196., 164., 162.), .35 * (1. - smoothstep(0., .05 * h, b.y)));         /* and the flat base takes some colour from the land */
  col = mix(col, hex(218., 206., 202.), far);
  float m = (1. - smoothstep(.8, 1., best)) * smoothstep(0., .012, b.y + (n2 - .5) * .012);
  c = mix(c, col, m);
}
/* the near mountains: grass below, broken rock above, old snow in the gullies */
vec3 slope(vec2 p, float rh){
  float f = fbm3(vec2(p.x * 5. + p.y * 5., p.y * 10. - p.x * 3.) + 11.);
  float right = smoothstep(.10, .34, p.x);
  float xs = p.x - (rh - p.y) * .30 * right;                                                 /* the crest leans away as it comes down */
  float tilt = ridgeH(xs + .05) - ridgeH(xs - .05);                                           /* > 0: the slope looks left, at the sun */
  float side = clamp((.58 + (rh - p.y) * .3 - p.x) / .10, -1., 1.) * right + (1. - right);
  vec2 q = vec2(p.x * 11. + (p.y - .5) * 9. * side, p.y * 5.5);
  float r0 = crag(q + vec2(.10, -.04)), r1 = crag(q - vec2(.10, -.04));
  float relief = r0 - r1;
  float rock = smoothstep(.45, .53, p.y + .15 * (f - .44) + .13 * smoothstep(.2, .55, p.x) + .10 * (r0 - .55) - .02);
  float hi = smoothstep(.54, .66, p.y);                                                       /* the summit is one clean wedge, the walls under it are ribbed */
  float lit = smoothstep(-.05, .09, tilt * mix(1.7, mix(.95, 1.9, hi), rock) + relief * mix(.45, mix(1.15, .38, hi), rock) + .04 * (f - .44) + .01);
  /* grass, with sheep tracks across it */
  vec3 gs = mix(hex(70., 92., 100.), hex(98., 118., 104.), smoothstep(.36, .52, f));
  vec3 gl = mix(hex(150., 158., 104.), hex(206., 184., 116.), smoothstep(.40, .56, f));
  float tr = noise(vec2(p.x * 9. + p.y * 20., p.y * 92. - p.x * 20.));
  vec3 g = mix(gs, gl, lit) * (.88 + .22 * tr);
  /* rock: beds of it, tilted, warm in the sun and violet out of it */
  float bed = noise(vec2(p.x * 5., (p.y + p.x * .28) * 70.));
  vec3 rk = mix(hex(82., 88., 128.), mix(hex(204., 168., 142.), hex(248., 222., 188.), smoothstep(.45, .75, r0)), lit);
  rk *= .86 + .26 * bed;
  rk = mix(rk, rk * vec3(.62, .62, .72), (1. - smoothstep(.28, .40, r0)) * .8);                       /* the deep gullies */
  vec3 c = mix(g, rk, rock);
  float sn = max(smoothstep(.545, .59, p.y + .05 * (f - .44)) * (1. - smoothstep(.48, .56, r0)), smoothstep(.665, .69, p.y + .11 * (r0 - .5))) * right;
  c = mix(c, mix(hex(104., 118., 172.), hex(255., 242., 222.), lit), sn * mix(.62, .95, lit));
  c = mix(c, hex(74., 78., 122.), .55 * (1. - lit) * right * (1. - smoothstep(.0, .012, rh - p.y)));       /* a dark edge where the shaded side meets the sky */
  /* scree fanning out under the cliffs */
  float fan = right * rock * (1. - smoothstep(.50, .56, p.y)) * smoothstep(.45, .6, noise(vec2(p.x * 26. - p.y * 8., p.y * 60.)));
  c = mix(c, mix(hex(110., 112., 140.), hex(222., 200., 172.), lit), .5 * fan);
  /* a fall coming down the peak, white, then lost in the scree */
  float fx = p.x - .425 - .008 * sin(p.y * 40.) - (.56 - p.y) * .20;
  c = mix(c, hex(240., 240., 242.), .92 * (1. - smoothstep(.0036 + (.56 - p.y) * .03, .0080 + (.56 - p.y) * .03, abs(fx) + .003 * noise(p * 60.))) * smoothstep(.435, .47, p.y) * step(p.y, .565));
  return mix(c, hex(180., 190., 206.), .13);
}
/* juniper and stones scattered over the far grass, smaller with distance */
void scatter(inout vec3 c, vec2 p, float rh){
  float y = p.y, k = 22. + 16. * step(.315, y) + 14. * step(.365, y);
  vec2 g = vec2(p.x * k + y * 9., y * k * 1.35 + .35 * sin(p.x * 9.)), id = floor(g), fr = fract(g) - .5;
  float h = hash(id + 2.), dr = noise(id * .23 + 3.);                                          /* in drifts, not everywhere */
  if (h > .30 * smoothstep(.45, .75, dr) || y > rh - .022 || y > .44) return;
  vec2 o = fr - (vec2(hash(id + 4.), hash(id + 6.)) - .5) * .36;
  float h2 = fract(h * 91.), r = .13 + .20 * h2, d = length(o * vec2(1., .9)) / r;
  if (o.y < r * .2 && length((o - vec2(r * 1.0, -r * .5)) / vec2(r * 1.5, r * .45)) < 1.) c *= vec3(.62, .66, .78);
  if (d < 1.) c = h2 > .32 ? mix(hex(42., 62., 70.), hex(134., 138., 84.), smoothstep(-.1, .6, (-o.x + o.y) / r)) : mix(hex(108., 108., 134.), hex(238., 216., 184.), smoothstep(-.1, .4, (-o.x + o.y * .6) / r));
}
vec3 ground(vec2 p){
  float v = .36 - p.y, z = 1. / v;
  vec2 G = vec2(p.x * z, z);
  float f = fbm3(G * vec2(1.3, .5) + 3.);
  vec3 g = mix(hex(106., 124., 84.), hex(212., 186., 108.), smoothstep(.36, .5, f));
  /* tufts: each a dark root and light tips bent over by the wind */
  float tf = noise(vec2(G.x * 13. - G.y * 5., G.y * 6.)), bl = noise(vec2(G.x * 46. - p.y * 60., G.y * 7.));
  g *= .74 + .34 * smoothstep(.25, .65, tf) + .24 * bl;
  g = mix(g, hex(240., 216., 142.), .45 * smoothstep(.62, .82, bl) * smoothstep(.45, .7, tf));
  float scree = smoothstep(.44, .56, fbm3(G * vec2(.9, .35) + 21.));
  g = mix(g, hex(166., 156., 146.), scree * .50);
  if (z < 9.){
    vec2 cg = G * vec2(7., 2.2), id = floor(cg), fr = fract(cg) - .5;
    float hs = hash(id);
    if (hs < .16 + .55 * scree){                         /* stones, each with a sunny top and a shadow thrown to the right */
      vec2 o = fr - (vec2(hash(id + 3.), hash(id + 5.)) - .5) * .3;
      float r = .16 + .20 * hash(id + 9.), d = length(o * vec2(1., 1.25)) / r + (noise(cg * 5.) - .5) * .35;
      if (d >= 1. && length((o - vec2(r * 1.3, -r * .35)) / vec2(r * 1.9, r * .5)) < 1.) g *= vec3(.52, .56, .70);
      if (d < 1.){
        float tp = smoothstep(-.02, .14, o.y / r - .18 + o.x / r * .25 + (noise(cg * 7.) - .5) * .4), lf = (1. - smoothstep(-.05, .25, o.x / r));
        g = mix(mix(hex(86., 88., 116.), hex(196., 174., 158.), lf), hex(246., 230., 202.), tp * (.35 + .65 * lf));
      }
    } else if (z < 6.5){                                 /* gentians and small yellow stars, in drifts */
      vec2 cf = G * vec2(15., 5.), jd = floor(cf), fq = fract(cf) - .5;
      float hf = hash(jd + 31.), dr = smoothstep(.46, .60, noise(G * vec2(1.6, .7) + 40.));
      if (hf < .42 * dr){
        float d = length((fq - (vec2(hash(jd + 2.), hash(jd + 8.)) - .5) * .5) * vec2(1., 1.2));
        if (d < .20) g = d < .07 ? hex(250., 236., 190.) : fract(hf * 61.) < .55 ? hex(86., 98., 178.) : fract(hf * 61.) < .8 ? hex(238., 196., 92.) : hex(236., 226., 220.);
      }
    }
  }
  return g;
}
/* a cairn: flat slabs laid one on another, big ones first. sun: is it standing in the light. lamp: does the lantern reach it */
void cairn(inout vec3 c, vec2 p, vec2 b, float h, float sd, float sun, float lamp){
  vec2 q = p - b;
  float sh = 1. - smoothstep(.55, 1., length((q - vec2(h * 1.10, -h * .06)) / vec2(h * 1.35, h * .13)));
  c = mix(c, c * vec3(.34, .38, .56), sh * sun);
  if (abs(q.x) > h * .56 || q.y < -h * .09 || q.y > h * 1.12) return;
  float big = smoothstep(.06, .20, h);                 /* the far ones are painted simply */
  for (int k = 0; k < 10; k++){
    float fk = float(k), r1 = hash(vec2(fk, sd)), r2 = hash(vec2(sd, fk + 4.)), r3 = hash(vec2(fk + 2., sd + 8.));
    float t = fk / 6.;
    float hw = h * mix(.40, .115, pow(t, .85)) * (.84 + .30 * r1), hh = h * .080 * (.86 + .30 * r3);
    vec2 o = q - vec2((r2 - .5) * h * .11 * (1. - t * .4), h * (.072 + .150 * fk));
    if (k > 6){                                          /* smaller ones wedged round the foot */
      hh = h * (.055 + .03 * r1); hw = h * (.10 + .05 * r3);
      o = q - h * (k == 7 ? vec2(-.42, .035) : k == 8 ? vec2(.40, .030) : vec2(.13, -.005));
    }
    o.y += o.x * (r1 - .5) * .34;
    vec2 e = o / vec2(hw, hh);
    float wob = (noise(o / h * 11. + sd + fk * 3.) - .5) * .24 + (noise(o / h * 30. + sd) - .5) * .10 * big;
    float ch = .5 * (1. + r2) * max(abs(e.x) + abs(e.y) * .8 - 1.15, 0.);                 /* knocked-off corners */
    float d = pow(pow(abs(e.x), 4.) + pow(abs(e.y), 3.), .29) + wob + ch;
    if (d < 1.24 && o.y < hh * .3) c = mix(c, hex(36., 35., 56.), 1. - smoothstep(1.14, 1.24, d));       /* the dark between two stones */
    if (d < 1.){
      /* each slab: a top that holds the sky, a broken front with an edge where it turns from the sun */
      float turn = -q.x / h * 2.2 - e.x * .42 + (r2 - .5) * .32 + .07 + (noise(o / h * 8. + fk * 7.) - .5) * .34;
      float lf = smoothstep(-.10, .12, turn);
      float bed = noise(vec2(o.x / h * 5. + fk, o.y / h * 58.));
      vec3 warm = mix(hex(240., 214., 176.), hex(222., 200., 184.), r3), cold = mix(hex(74., 74., 112.), hex(94., 86., 116.), r1);
      vec3 k3 = mix(cold, mix(hex(134., 134., 162.), warm, sun), lf) * (1. + (.36 * bed - .20) * big);
      float tp = smoothstep(.30, .52, e.y + wob * .8);
      k3 = mix(k3, mix(hex(132., 140., 176.), mix(hex(160., 162., 186.), hex(255., 244., 216.), sun), smoothstep(-.35, .05, turn)), tp);
      k3 = mix(k3, hex(46., 46., 68.), .75 * smoothstep(.45, .95, -e.y) );                               /* under its own lip */
      float li = noise(o / h * 17. + sd * 3. + fk);
      k3 = mix(k3, (r3 > .5 ? hex(206., 148., 74.) : hex(150., 160., 120.)) * mix(.55, 1., lf), .55 * big * smoothstep(.70, .78, li));      /* lichen */
      float fr = 1. - smoothstep(.0, .035, abs(e.x - (r1 - .5) * 1.1 - .25 * (noise(vec2(o.y / h * 20., fk)) - .5) - e.y * .2));
      k3 = mix(k3, k3 * .52, fr * (1. - tp) * step(.5, r2) * big);                                          /* a crack */
      /* the lantern, on the side the sun has left */
      float dl = length((q / h - vec2(.60, .10)) * vec2(1., .8));
      k3 += lamp * hex(255., 158., 76.) * .95 * exp(-dl * 3.2) * (.35 + .65 * smoothstep(-.2, .8, e.x)) * (1. - .7 * lf);
      c = k3;
    }
  }
}
/* the lantern: a wire handle, a vented cap, four posts round a glass, a flame. It stands on a flat stone */
void lantern(inout vec3 c, vec2 q){
  c += hex(255., 170., 88.) * (.40 * exp(-length(q - vec2(0., .026)) * 40.) + .62 * exp(-length((q - vec2(0., -.006)) / vec2(1., .30)) * 27.));
  if (abs(q.x) > .032 || q.y < -.010 || q.y > .084) return;
  vec3 dk = hex(40., 34., 44.), ed = hex(214., 160., 104.);
  if (length((q - vec2(.002, -.005)) / vec2(.029, .0055)) < 1.) c = q.y > -.004 ? hex(255., 206., 142.) : hex(120., 88., 80.);
  float ha = abs(length((q - vec2(.0015, .057)) / vec2(.0145, .021)) - 1.);
  if (ha < .15 && q.y > .056) c = q.x < -.006 ? hex(92., 70., 62.) : dk;
  if (q.y > -.002 && q.y < .0045 && abs(q.x) < .0175) c = mix(ed, dk, smoothstep(-.012, .0, q.x));
  if (q.y >= .0045 && q.y < .0085 && abs(q.x) < .0145) c = dk;
  if (abs(q.x) < .0150 && q.y >= .0085 && q.y < .042){
    float fl = length((q - vec2(0., .0205)) / vec2(.0062 * (1. - smoothstep(.0, .018, q.y - .0205)) + .0006, .0135));
    c = mix(hex(255., 206., 122.), hex(224., 128., 56.), smoothstep(.2, 1.1, length((q - vec2(0., .021)) / vec2(.0145, .021))));
    c = mix(hex(255., 246., 204.), c, smoothstep(.45, 1.15, fl));
    if (q.y < .012) c = hex(150., 84., 50.);
    if (abs(abs(q.x) - .0132) < .0020) c = dk;
    if (abs(q.y - .0350) < .0012) c = mix(dk, hex(200., 120., 66.), .4);
  }
  if (q.y >= .042 && q.y < .0465 && abs(q.x) < .0190) c = mix(ed, dk, smoothstep(-.014, -.004, q.x));
  if (q.y >= .0465 && q.y < .0555 && abs(q.x) < .0160 - (q.y - .0465) * .95) c = mix(hex(120., 100., 96.), dk, smoothstep(-.008, .004, q.x));
  if (q.y >= .0555 && q.y < .0605 && abs(q.x) < .0060) c = mix(hex(150., 124., 110.), dk, smoothstep(-.003, .002, q.x));
}
/* a hut of the same stone by the tarn: somebody is in */
void hut(inout vec3 c, vec2 q){
  if (q.x > -.05 && q.x < .10 && q.y < .10 && q.y > .02){                  /* its smoke, leaning with the wind */
    float t = (q.y - .03) / .07;
    float d = abs(q.x + .006 - .05 * t * t - .006 * sin(q.y * 160.)) / (.003 + .011 * t);
    c = mix(c, hex(206., 204., 212.), .42 * (1. - smoothstep(.4, 1., d)) * step(0., t) * (1. - t));
  }
  if (abs(q.x) > .05 || q.y < -.006 || q.y > .042) return;
  if (q.y < .001 && q.x > -.02) c *= vec3(.55, .6, .75);
  if (q.x > -.026 && q.x < .022 && q.y >= 0. && q.y < .017) c = (q.x < -.010 ? hex(236., 206., 170.) : hex(112., 106., 134.)) * (.86 + .25 * noise(q * 260.));
  if (q.x > -.027 && q.x < -.009 && q.y >= .017 && q.y < .017 + .012 * (1. - abs(q.x + .018) / .009)) c = hex(232., 200., 166.);
  if (q.x > -.018 + (q.y - .017) * -.0 && q.x < .025 && q.y >= .016 && q.y < .029 && q.x > -.009 - (q.y - .017) * .75) c = hex(74., 72., 98.) * (.9 + .3 * step(.5, fract(q.y * 220.)));
  if (abs(q.x + .008) < .0028 && q.y > .024 && q.y < .037) c = hex(180., 154., 144.);
  if (abs(q.x - .006) < .0040 && abs(q.y - .0085) < .0042) c = hex(255., 202., 118.);
}
/* the walker, nearly there: a pack, a stick */
void walker(inout vec3 c, vec2 q){
  if (abs(q.x) > .02 || q.y < -.004 || q.y > .044) return;
  vec3 k = hex(58., 56., 82.);
  if (abs(q.x - .0095 - (q.y - .012) * .10) < .0013 && q.y < .024) c = hex(92., 74., 80.);
  if (abs(abs(q.x + .001) - .0030 * (1. - q.y / .016)) < .0021 && q.y < .016) c = k;
  if (length((q - vec2(0., .0205)) / vec2(.0050, .0090)) < 1.) c = q.x < -.0002 ? hex(212., 126., 98.) : hex(116., 70., 84.);
  if (length((q - vec2(-.0062, .0225)) / vec2(.0040, .0068)) < 1.) c = hex(232., 206., 164.);
  if (length(q - vec2(.0012, .0335)) < .0040) c = q.y > .0345 ? hex(90., 76., 96.) : hex(226., 176., 146.);
}

vec3 motif(vec2 p){
  float rh = ridgeH(p.x), sun = 1.;
  vec3 c;
  if (p.y > rh){
    c = skyc(p);
    float f1 = 1., f2 = 1.;
    if (p.y < .64){
      f2 = .478 + .115 * (1. - abs(2. * noise(vec2(p.x * 3.4 + 7.3, 3.)) - 1.)) * smoothstep(-.7, -.1, p.x) + .035 * (1. - abs(2. * noise(vec2(p.x * 10., 8.)) - 1.)) + .008 * noise(vec2(p.x * 40., 1.));
      f1 = .452 + .05 * fbm3(vec2(p.x * 4. + 1., 5.)) + .05 * abs(noise(vec2(p.x * 7. + 2., 6.)) - .5);
    }
    if (p.y < f1 && p.y < .64){
      float n = noise(vec2(p.x * 14. + p.y * 26., p.y * 12.));
      c = mix(hex(112., 132., 174.), hex(196., 184., 186.), smoothstep(.44, .54, n));
      c = mix(c, hex(212., 206., 208.), .55 * (1. - smoothstep(.432, .462, p.y)));                    /* haze lying in the valleys */
    } else if (p.y < f2 && p.y < .64){
      /* a far range under snow */
      vec2 q = vec2(p.x * 15. + (p.y - .5) * 8. * sin(p.x * 13.), p.y * 9.);
      float li = smoothstep(-.06, .08, crag(q + vec2(.13, -.03)) - crag(q - vec2(.13, -.03)));
      float sn = smoothstep(.495, .53, p.y + .03 * (noise(p * 30.) - .5));
      c = mix(mix(hex(142., 160., 198.), hex(206., 194., 198.), li), mix(hex(160., 178., 214.), hex(252., 232., 206.), li), sn);
      c = mix(c, hex(222., 212., 208.), .60 * (1. - smoothstep(.455, .52, p.y)));
    } else {
      /* far rank, small and pale near the horizon */
      cumulus(c, p, vec2(-.62, .53), .12, .06, 1., .55);
      cumulus(c, p, vec2(-.36, .568), .09, .045, 2., .6);
      cumulus(c, p, vec2(-.10, .575), .10, .05, 9., .6);
      cumulus(c, p, vec2(.24, .572), .11, .055, 3., .55);
      /* middle ranks */
      cumulus(c, p, vec2(-.19, .625), .15, .10, 10., .30);
      cumulus(c, p, vec2(.70, .79), .16, .11, 5., .25);
      cumulus(c, p, vec2(-.50, .63), .25, .22, 4., .10);
      /* the tower */
      cumulus(c, p, vec2(.27, .78), .19, .20, 12., .0);
      cumulus(c, p, vec2(.20, .625), .38, .36, 6., .0);
      /* near rank, overhead, cut by the frame */
      cumulus(c, p, vec2(-.62, .885), .34, .20, 7., 0.);
      cumulus(c, p, vec2(-.10, .94), .18, .10, 11., 0.);
      cumulus(c, p, vec2(.72, .93), .26, .16, 8., 0.);

    }
  } else {
    float fg = fgH(p.x);
    if (p.y > fg){
      c = slope(p, rh);
      scatter(c, p, rh);
      vec2 tq = (p - vec2(-.43, .345)) / vec2(.088, .0135);                      /* a tarn on the shoulder, holding the sky */
      float td = length(tq) + (noise(p * 40.) - .5) * .3;
      if (td < 1.) c = mix(mix(hex(250., 226., 192.), hex(112., 140., 180.), smoothstep(-.7, .5, tq.y)), hex(76., 100., 120.), .7 * smoothstep(.62, .85, tq.y + .2 * noise(vec2(p.x * 50., 1.))));
      else if (td < 1.35) c = tq.y > 0. ? c * .70 : mix(c, hex(214., 196., 150.), .5);
      /* the stream that leaves it */
      float sx = -.352 + (.342 - p.y) * 1.25 + .016 * sin(p.y * 150.) * (1. - smoothstep(.31, .34, p.y));
      if (p.y < .343) c = mix(c, mix(hex(140., 164., 196.), hex(250., 232., 204.), step(.45, noise(p * vec2(60., 110.)))), .9 * (1. - smoothstep(.0028, .0062, abs(p.x - sx))));
      /* sheep */
      vec2 sg = p * vec2(22., 38.), si = floor(sg), sf = fract(sg) - .5 - (vec2(hash(si + 1.), hash(si + 3.)) - .5) * .4;
      if (p.x > -.66 && p.x < -.36 && p.y > .372 && p.y < .432 && hash(si + 12.) < .34){
        if (length(sf / vec2(.17, .17)) < 1.) c = sf.y > -.03 ? hex(250., 236., 212.) : hex(150., 144., 160.);
        else if (length((sf - vec2(-.17, .04)) / vec2(.07, .09)) < 1.) c = hex(66., 58., 74.);
      }
      hut(c, (p - vec2(-.205, .335)) / 1.65);
      c = mix(c, hex(166., 176., 178.), .35 * (1. - smoothstep(0., .05, p.y - fg)));       /* air behind the near ground */
    } else {
      c = ground(p);
      c = mix(c, c * vec3(1.18, 1.10, .92), .5 * (1. - smoothstep(.0, .035, fg - p.y)));            /* the lip of the near ground catches the light */
    }
    float y = min(p.y, PY), pw = pathW(y), pd = abs(p.x - pathX(y)) + (noise(p * 45.) - .5) * pw * .5;
    float worn = noise(vec2(p.x * 60. / (.4 + 9. * pw), p.y * 150. / (.4 + 9. * pw)));
    vec3 pc = mix(hex(236., 210., 170.), hex(226., 206., 178.), smoothstep(.1, .4, p.y)) * (.84 + .28 * worn);
    pc = mix(pc, hex(168., 146., 132.), .55 * smoothstep(.15, .85, (p.x - pathX(y)) / pw) * smoothstep(.02, .05, pw));       /* worn hollow: the sunward bank shades it */
    float pm = 1. - smoothstep(pw * .75, pw, pd);
    c = mix(c, c * .72, (1. - smoothstep(pw, pw * 1.35, pd)) * step(.012, pw));
    c = mix(c, pc, pm);
    /* cloud shadows crossing the land; a patch of sun kept on the nearest cairn, the high rock always in light */
    sun = smoothstep(.40, .48, fbm3(vec2(p.x * 2. - p.y * 2.5 + 5., p.y * 6.)));
    sun = max(sun, 1. - smoothstep(.16, .34, length((p - vec2(-.24, .15)) * vec2(1., 1.5))));
    sun = max(sun, smoothstep(.50, .60, p.y));
    sun = max(sun, 1. - smoothstep(.05, .12, length((p - vec2(-.21, .355)) * vec2(1., 1.7))));
    sun = max(sun, 1. - smoothstep(.10, .18, length((p - vec2(-.50, .39)) * vec2(1., 2.2))));
    sun = min(sun, 1. - smoothstep(.2, .5, p.x - p.y * 1.2));
    c = mix(c * vec3(.52, .57, .76), c * vec3(1.05, 1.01, .94), max(sun, pm * .7));
  }
  /* a boulder in the near corner, its top catching the sun */
  if (p.x > .24 && p.y < .24){
    vec2 bq = (p - vec2(.575, .035)) / vec2(.185, .135);
    float bn = noise(p * 18.) - .5, b3 = noise(p * 46.) - .5;
    float bd = max(max(length(bq), (bq.y + abs(bq.x + .15) * .8) / .8), (bq.y * .9 - bq.x * .55) / .74) + bn * .12 + b3 * .05;
    c = mix(c, c * vec3(.45, .48, .62), (1. - smoothstep(.7, 1., length((bq - vec2(.9, -.25)) / vec2(1.3, .5)))) * step(0., bd - 1.));
    if (bd < 1.){
      float top = smoothstep(-.04, .04, bq.y - .22 + bq.x * .42 + bn * .30 + b3 * .1);
      float rt = smoothstep(-.03, .03, bq.x - .10 - bq.y * .4 + bn * .25);
      float bed = noise(vec2((bq.x + bq.y * .4) * 3., (bq.y - bq.x * .30) * 21.));
      c = mix(mix(hex(150., 136., 146.), hex(66., 68., 98.), rt), mix(hex(250., 228., 194.), hex(196., 178., 172.), rt), top) * (.80 + .34 * bed);
      c = mix(c, hex(44., 44., 68.), (1. - smoothstep(.02, .07, abs(bq.y + .22 - bq.x * .3 + bn * .3))) * (1. - top) * .8);     /* cracks along the bed, and one across */
      c = mix(c, hex(44., 44., 68.), (1. - smoothstep(.015, .05, abs(bq.x + .32 + bq.y * .35 + bn * .25))) * step(bq.y, .5) * .7);
      float li = noise(p * 34. + 4.);
      c = mix(c, hex(160., 164., 112.) * mix(.6, 1., top), .45 * smoothstep(.60, .75, li));                          /* lichen, two kinds */
      c = mix(c, hex(212., 146., 74.) * mix(.6, 1., top), .55 * smoothstep(.76, .84, noise(p * 42. + 19.)));
      c = mix(c, hex(92., 112., 74.), .8 * (1. - smoothstep(-.12, .12, bq.y + .55 + bn * .6)));                               /* moss at the foot */
    }
  }
  if (p.y < .50 && abs(p.x) < .5){
    walker(c, (p - vec2(SAD - .030, .4225)) / 1.25);
    cairn(c, p, vec2(SAD + .040, .4285), .042, 6., 1., 0.);
    float y4 = .350, y3 = .285, y2 = .212, y1 = .118;
    cairn(c, p, vec2(pathX(y4) + .090, y4), .056, 4., 1., 0.);
    cairn(c, p, vec2(pathX(y3) - .105, y3), .080, 3., 1., 0.);
    cairn(c, p, vec2(pathX(y2) + pathW(y2) + .085, y2), .122, 2., max(sun, .8), 0.);
    vec2 b1 = vec2(pathX(y1) - pathW(y1) - .092, y1);
    cairn(c, p, b1, .245, 1., 1., 1.);
    lantern(c, (p - b1 - vec2(.150, -.026)) / 1.75);
  }
  /* grass standing up along the bottom edge, close enough to look through */
  if (p.y < .13){
    float gh = .028 + .050 * smoothstep(.25, .75, noise(vec2(p.x * 4. + 9., 2.))) * smoothstep(.10, .30, abs(p.x + .02));
    float ba = noise(vec2(p.x * 74. - p.y * 30., 5.)), bb = noise(vec2(p.x * 58. + p.y * 36., 12.));
    float top = gh * (.30 + 1.25 * max(ba * ba, bb * bb));
    if (p.y < top && p.x < .40){
      vec3 k = mix(hex(48., 62., 62.), hex(116., 124., 78.), smoothstep(.0, 1., p.y / top));
      k = mix(k, hex(232., 206., 132.), .8 * smoothstep(.70, .98, p.y / top) * step(.5, max(ba, bb)));
      c = mix(c, k, .92);
    }
  }
  return c;
}
float dir(vec2 p){
  float rh = ridgeH(p.x);
  if (p.y > rh) return (noise(p * 3.2 + 7.) - .5) * 2.4 * smoothstep(.45, .6, p.y);
  float y = min(p.y, PY);
  if (abs(p.x - pathX(y)) < pathW(y) * 1.3) return atan(.02, pathX(y + .01) - pathX(y - .01));
  if (p.y < .07) return 1.35 + (noise(p * 7.) - .5) * .8;
  if (p.y > fgH(p.x)) return (p.x > .58 ? -.75 : p.x > SAD ? .6 : -.3) + (noise(p * 4.) - .5) * .7;
  return .12 + (noise(p * 5.) - .5) * .6;
}
`;
