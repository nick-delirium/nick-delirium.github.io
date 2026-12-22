/* Notation Quest: a game being replayed from its score. Seen from a seated player's eye, across a green baize table:
   a walnut and maple board in true perspective, mid-game, lit by a lamp out of frame at the upper left. The men are
   real turned forms (each a profile spun on its axis, found by walking the ray to it), so collars, crowns and mitres
   catch the light where they should and throw their own outlines across the board. To the right the score sheet with
   its two columns of pencil scrawl (the second only half written), an older sheet under it, a ring left by the cup,
   the pencil across it, three captured men beyond and the cup steaming at the edge of the light. The table edge sits
   at about .66; the room behind is dark: shelves of books at the left, the chess clock in front of them, the empty
   chair opposite with a scarf left on it, a night window with a few far lights. Colours: sage green, walnut and
   lamp ivory. The eye lands on the ivory knight that has just been moved: the lightest light, on a dark square, with
   its shadow pointing at the sheet. */
(window.PLATES = window.PLATES || {}).notation = `
const float CH = 6.1, CF = 1.45, CS = .4067, CC = .9135;      /* eye height in squares, focal length, pitch 24 deg */
const vec3 LP = vec3(-8.6, 7.4, 8.2);                          /* the lamp, over the table to the left */
const float TB = -.30;                                         /* the table top; the board's top is 0 */
const vec2 BC = vec2(-3.0, 11.3); const float BA = -.10;       /* board centre and turn */
const vec2 SC = vec2(4.2, 10.4); const float SA = .2;          /* score sheet centre and turn */
const vec2 CUP = vec2(6.1, 16.4);
const vec2 CLK = vec2(-6.0, 18.6);
float gD;
vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec2 b2w(vec2 l){ return BC + rot(l - 4., BA); }
float pool(vec2 g){ vec2 d = (g - vec2(.6, 10.2)) / vec2(9.2, 8.2); float r = length(d) + .10 * (noise(g * .5) - .5); return exp(-r * r * .8) * (1. - .7 * smoothstep(.9, 1.3, r)); }
vec3 lamp(float I, float lit){ return vec3(.115, .14, .185) * (1. + .8 * I) + vec3(1.06, .90, .64) * I * lit; }

/* what stands on the table: file, rank, kind (0 pawn, 1 rook, 2 knight, 3 bishop, 4 queen, 5 king, 6 cup, 7 clock), dark */
vec4 P(int i){
  if (i == 0) return vec4(7.0, 3.0, 2., 0.);                   /* the knight that has just moved */
  if (i == 1) return vec4(2.0, 1.0, 5., 0.);
  if (i == 2) return vec4(5.0, 1.0, 0., 0.);
  if (i == 3) return vec4(4.0, 2.0, 0., 0.);
  if (i == 4) return vec4(3.0, 3.0, 4., 0.);
  if (i == 5) return vec4(1.0, 4.0, 0., 0.);
  if (i == 6) return vec4(5.0, 5.0, 0., 1.);
  if (i == 7) return vec4(4.0, 5.0, 3., 1.);
  if (i == 8) return vec4(7.0, 0.0, 1., 0.);
  if (i == 9) return vec4(3.0, 5.0, 0., 1.);
  if (i == 10) return vec4(1.0, 6.0, 0., 1.);
  if (i == 11) return vec4(7.0, 6.0, 0., 1.);
  if (i == 12) return vec4(6.0, 7.0, 5., 1.);
  if (i == 13) return vec4(3.0, 7.0, 4., 1.);
  if (i == 14) return vec4(0.0, 7.0, 1., 1.);
  if (i == 15) return vec4(9.0, 7.9, 0., 0.);                  /* taken */
  if (i == 16) return vec4(10.2, 8.5, 3., 0.);
  if (i == 17) return vec4(10.6, 7.3, 2., 1.);
  if (i == 18) return vec4(0., 0., 6., 0.);
  return vec4(0., 0., 7., 0.);
}
vec3 base(vec4 q){
  if (q.z > 6.5) return vec3(CLK.x, TB, CLK.y);
  if (q.z > 5.5) return vec3(CUP.x, TB, CUP.y);
  vec2 b = b2w(q.xy + .5);
  return vec3(b.x, q.x > 8.5 ? TB : 0., b.y);
}
float yaw(vec4 q){ return q.z > 6.5 ? .14 : q.z > 5.5 ? .35 : q.z == 2. ? (q.w > .5 ? 2.7 : .38) : q.z == 5. ? .3 : q.z == 3. ? .5 : .1; }
float tall(float k){ return k < .5 ? 1.06 : k < 1.5 ? 1.22 : k < 2.5 ? 1.55 : k < 3.5 ? 1.56 : k < 4.5 ? 1.82 : k < 5.5 ? 2.16 : k < 6.5 ? 1.95 : 2.2; }
float wide(float k){ return k > 5.5 ? 1.95 : k == 2. ? .52 : .44; }

float rbox(vec2 q, vec2 b, float r){ vec2 d = abs(q) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
/* the foot every man stands on: plinth, round moulding, bead, a stem sweeping up to its collars. q = (radius, height) */
float foot(vec2 q, float R, float hs, float rs, float rc){
  float d = rbox(q - vec2(0., .075), vec2(R, .075), .035);
  d = min(d, rbox(q - vec2(0., .19), vec2(R * .80, .06), .055));
  float r = rs + (R * .64 - rs) * exp(-max(q.y - .22, 0.) * 4.4);
  d = min(d, max((q.x - r) * .8, max(.15 - q.y, q.y - hs)));
  return min(d, rbox(q - vec2(0., hs + .02), vec2(rc, .045), .04));
}
float hD, hS;
void side(vec2 v, vec2 a, vec2 b){
  vec2 e = b - a, w = v - a, c = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
  hD = min(hD, dot(c, c));
  bvec3 t = bvec3(v.y >= a.y, v.y < b.y, e.x * w.y > e.y * w.x);
  if (all(t) || all(not(t))) hS = -hS;
}
/* the horse's head from the side, looking left */
float horse(vec2 v){
  hD = 9.; hS = 1.;
  side(v, vec2(.24, .22), vec2(.31, .46));
  side(v, vec2(.31, .46), vec2(.33, .74));
  side(v, vec2(.33, .74), vec2(.28, 1.02));
  side(v, vec2(.28, 1.02), vec2(.17, 1.24));
  side(v, vec2(.17, 1.24), vec2(.09, 1.32));
  side(v, vec2(.09, 1.32), vec2(.05, 1.50));                   /* ear */
  side(v, vec2(.05, 1.50), vec2(-.04, 1.33));
  side(v, vec2(-.04, 1.33), vec2(-.13, 1.25));                 /* brow */
  side(v, vec2(-.13, 1.25), vec2(-.27, 1.05));
  side(v, vec2(-.27, 1.05), vec2(-.40, .90));                  /* nose */
  side(v, vec2(-.40, .90), vec2(-.42, .79));
  side(v, vec2(-.42, .79), vec2(-.34, .72));                   /* chin */
  side(v, vec2(-.34, .72), vec2(-.20, .82));
  side(v, vec2(-.20, .82), vec2(-.06, .84));                   /* jaw */
  side(v, vec2(-.06, .84), vec2(-.02, .76));
  side(v, vec2(-.02, .76), vec2(-.13, .60));                   /* throat into the chest */
  side(v, vec2(-.13, .60), vec2(-.22, .42));
  side(v, vec2(-.22, .42), vec2(-.21, .22));
  side(v, vec2(-.21, .22), vec2(.24, .22));
  return sqrt(hD) * hS;
}
float man(vec3 v, float k){
  vec2 q = vec2(length(v.xz), v.y);
  if (k < .5) return min(foot(q, .35, .62, .095, .20), length(q - vec2(0., .855)) - .195);
  if (k < 1.5){
    float d = foot(q, .39, .80, .19, .265);
    float t = rbox(q - vec2(0., 1.02), vec2(.25 + .035 * smoothstep(.9, 1.15, q.y), .19), .02);
    t = max(t, -rbox(q - vec2(0., 1.24), vec2(.17, .15), .01));
    float a = abs(mod(atan(v.x, v.z) + .3, 1.0472) - .5236) * q.x - .05;
    return min(d, max(t, -max(a, 1.09 - q.y)));                                                           /* battlements */
  }
  if (k < 2.5){
    float d = foot(q, .39, .235, .3, .31);
    float h = horse(v.xy), th = mix(.21, .10, smoothstep(.35, 1.3, v.y - v.x * .3));
    h += .007 * smoothstep(.03, .16, v.x + .1 * (v.y - 1.)) * sin(v.y * 30. - v.x * 26.);                /* the cut mane */
    vec2 w = vec2(h, abs(v.z) - th) + .085;
    d = min(d, (length(max(w, 0.)) + min(max(w.x, w.y), 0.) - .085) * .85);
    float ck = (length((v - vec3(-.05, .98, 0.)) / vec3(.15, .15, .19)) - 1.) * .15;                    /* the round of the jaw */
    float br = (length((v - vec3(-.13, 1.13, 0.)) / vec3(.07, .06, .145)) - 1.) * .06;                  /* and of the brow */
    ck = min(ck, br);
    float hh = clamp(.5 + .5 * (ck - d) / .03, 0., 1.);
    return (mix(ck, d, hh) - .03 * hh * (1. - hh)) * .9;
  }
  if (k < 3.5){
    float d = foot(q, .38, .90, .09, .205);
    float y = (q.y - 1.19) / .26;
    float m = (length(vec2(q.x / (.185 - .035 * y), y)) - 1.) * .15;
    m = max(m, -max(abs(dot(v.xy - vec2(-.06, 1.26), vec2(.62, -.785))) - .017, v.x - .05));             /* the cut in the mitre */
    return min(min(d, m), length(q - vec2(0., 1.485)) - .055);
  }
  if (k < 4.5){
    float d = foot(q, .41, 1.14, .105, .235);
    float t = clamp((q.y - 1.2) / .38, 0., 1.);
    float rm = 1.575 + .028 * cos(atan(v.x, v.z) * 9.);                                                    /* the points of the coronet */
    float c = max((q.x - mix(.125, .275, t * t * .7 + .3 * t)) * .8, max(1.19 - q.y, q.y - rm));
    c = max(c, -(length(q - vec2(0., 1.75)) - .27));
    c = min(c, (length((q - vec2(0., 1.56)) / vec2(.19, .13)) - 1.) * .13);
    return min(min(d, c), length(q - vec2(0., 1.735)) - .062);
  }
  if (k < 5.5){
    float d = foot(q, .42, 1.28, .115, .25);
    float t = clamp((q.y - 1.34) / .34, 0., 1.);
    float c = max((q.x - mix(.135, .25, t)) * .85, max(1.33 - q.y, q.y - 1.68));
    c = min(c, (length((q - vec2(0., 1.68)) / vec2(.215, .11)) - 1.) * .11);
    vec3 e = abs(v - vec3(0., 1.95, 0.));                                                                  /* the cross */
    float up = max(e.x - (.034 + 1.5 * e.y * e.y), max(e.y - .165, e.z - .045));
    float ac = max(e.y - (.034 + 2.2 * e.x * e.x), max(e.x - .135, e.z - .045));
    return min(min(d, c), min(up, ac) * .85);
  }
  if (k < 6.5){
    float t = clamp((q.y - .12) / 1.66, 0., 1.), r = mix(.56, 1.05, pow(t, .62));
    float d = max((abs(q.x - r + .045) - .045) * .85, max(.12 - q.y, q.y - 1.80));
    d = min(d, rbox(q - vec2(0., .14), vec2(.58, .09), .03));
    d = min(d, rbox(q - vec2(0., 1.3), vec2(r - .06, .20), .01));                                         /* the coffee */
    vec2 h = v.xy - vec2(1.16, 1.0);
    d = min(d, length(vec2(length(h * vec2(1., .82)) - .37, v.z)) - .085);
    float sa = .07 + .16 * smoothstep(1.0, 1.9, q.x);
    d = min(d, max((abs(q.y - sa) - .03) * .85, q.x - 1.86));
    vec3 s = v - vec3(-1.05, .26, -.95);                                                                    /* a spoon */
    s.xz = rot(s.xz, .5);
    d = min(d, length(vec2(length(s.yz), max(abs(s.x + .1) - .75, 0.))) - .035);
    return min(d, (length((s - vec3(.78, .02, 0.)) / vec3(.26, .07, .16)) - 1.) * .07);
  }
  vec3 b = abs(v - vec3(0., .98, 0.)) - vec3(1.55, .84, .5) + .08;
  float d = length(max(b, 0.)) + min(max(b.x, max(b.y, b.z)), 0.) - .08;
  vec3 b2 = abs(v - vec3(0., .09, 0.)) - vec3(1.72, .09, .62);
  d = min(d, max(b2.x, max(b2.y, b2.z)));
  vec2 dl = vec2(abs(v.x) - .77, v.y - 1.0);
  d = min(d, length(vec2(length(dl) - .60, v.z + .5)) - .055);
  float ph = v.x < 0. ? 1.93 : 2.08;                                                                         /* one button down */
  return min(d, max(length(vec2(abs(v.x) - .77, v.z)) - .13, abs(v.y - ph + .15) - .15));
}

/* walk a ray to the nearest thing standing on the table */
float hT, hK; vec4 hQ; vec3 hV;
float nC, nT; vec4 nQ; vec3 nV;                                  /* the outline just missed: how much of it to lay in, where */
void walk(vec3 ro, vec3 rd, float far){
  hT = far; hK = -1.; nC = 0.;
  float a = dot(rd.xz, rd.xz);
  for (int i = 0; i < 20; i++){
    vec4 q = P(i);
    vec3 o = ro - base(q);
    float R = wide(q.z), bb = dot(o.xz, rd.xz), ds = bb * bb - a * (dot(o.xz, o.xz) - R * R);
    if (ds < 0.) continue;
    ds = sqrt(ds);
    float ya = -o.y / rd.y, yb = (tall(q.z) - o.y) / rd.y;
    float t = max(max((-bb - ds) / a, min(ya, yb)), 0.), t1 = min((-bb + ds) / a, max(ya, yb));
    if (t > t1 || t > hT) continue;
    float yw = yaw(q);
    vec3 ol = o, dl = rd; ol.xz = rot(o.xz, yw); dl.xz = rot(rd.xz, yw);
    for (int s = 0; s < 44; s++){
      float d = man(ol + dl * t, q.z);
      if (d < .004){ if (t < hT){ hT = t; hK = q.z; hQ = q; hV = ol + dl * t; } break; }
      float cv = 1. - d * CF / t / .0048;
      if (cv > nC){ nC = cv; nT = t; nQ = q; nV = ol + dl * t; }
      t += d;
      if (t > t1) break;
    }
  }
}
/* how much of the lamp a point sees past the men */
float lit(vec3 w){
  vec3 rd = normalize(LP - w);
  float a = dot(rd.xz, rd.xz), m = 1.;
  for (int i = 0; i < 20; i++){
    vec4 q = P(i);
    vec3 o = w - base(q);
    float R = wide(q.z) + .1, bb = dot(o.xz, rd.xz), ds = bb * bb - a * (dot(o.xz, o.xz) - R * R);
    if (ds < 0.) continue;
    ds = sqrt(ds);
    float t = max((-bb - ds) / a, .02), t1 = min((-bb + ds) / a, (tall(q.z) + .1 - o.y) / rd.y);
    if (t > t1) continue;
    float yw = yaw(q);
    vec3 dl = rd; o.xz = rot(o.xz, yw); dl.xz = rot(rd.xz, yw);
    for (int s = 0; s < 22; s++){
      float d = man(o + dl * t, q.z);
      m = min(m, .5 + .5 * d / (.012 + .045 * t));
      t += clamp(d, .025, .3);
      if (m < 0. || t > t1) break;
    }
  }
  m = clamp(m, 0., 1.);
  return m * m * (3. - 2. * m);
}

vec3 nrm(vec3 v, float k){
  vec2 e = vec2(.006, 0.);
  return normalize(vec3(man(v + e.xyy, k), man(v + e.yxy, k), man(v + e.yyx, k)) - man(v, k) + 1e-5);
}

/* a clock face: v from its centre, one unit to the rim */
vec3 dial(vec2 v, float t){
  float r = length(v), a = atan(v.x, v.y);
  vec3 c = hex(226., 216., 188.) * (1. - .16 * smoothstep(.4, 1., r));
  float tk = abs(fract(a / 6.2832 * 12. + .5) - .5) / 12. * 6.2832 * r;
  if (r > .70 && r < .92) c = mix(hex(96., 82., 78.), c, smoothstep(.03, .07, tk));
  vec2 h = vec2(sin(t), cos(t)), m = vec2(sin(t * 5. + 2.), cos(t * 5. + 2.));
  float s = clamp(dot(v, h), 0., .42), u = clamp(dot(v, m), 0., .68);
  c = mix(hex(40., 36., 44.), c, smoothstep(.0, .05, min(min(length(v - h * s) - .07, length(v - m * u) - .05), r - .11)));
  if (length(v - vec2(.0, .80)) < .11 && t < 2.) c = hex(178., 74., 62.);                                       /* the flag */
  return c;
}

/* the colour of a man, or of the cup or the clock, where the ray met it */
vec3 surface(vec3 ro, vec3 rd, bool full){
  vec3 v = hV, nl = nrm(v, hK), n = nl, w = ro + rd * hT;
  n.xz = rot(nl.xz, -yaw(hQ));
  vec3 L = normalize(LP - w);
  float I = pool(w.xz), df = dot(n, L);
  float see = full && df > -.1 ? lit(w + n * .03) : 1.;
  float rh = length(v.xz);
  vec3 alb; float gloss = 0., amb = 1.;
  if (hK < 5.5){
    float gr = noise(vec2(v.y * 3. + hQ.x * 7., atan(v.x, v.z) * 3.)) - .5;
    if (hQ.w > .5){ alb = hex(84., 48., 42.) * (1. + .5 * gr); gloss = .85; }
    else { alb = hex(250., 232., 196.) * (1. + .14 * gr); gloss = .40; }
    alb *= .91 + .18 * noise(vec2(v.y * 34. + hQ.y * 5., atan(v.x, v.z) * 2.));                              /* turning marks */
    /* the dirt of many games in the grooves */
    float ao = clamp(man(v + nl * .07, hK) / .07, 0., 1.);
    alb *= mix(vec3(.66, .55, .52), vec3(1.), ao);
    amb = (.35 + .65 * smoothstep(0., .6, v.y)) * (.5 + .5 * ao);
    if (hK == 2.){
      vec2 e = v.xy - vec2(-.125, 1.115);
      alb *= mix(.16, 1., smoothstep(.022, .042, length(e * vec2(.8, 1.2))));                                /* eye */
      alb *= mix(.3, 1., smoothstep(.014, .03, length(v.xy - vec2(-.36, .875))));                            /* nostril */
      alb *= mix(.4, 1., smoothstep(.006, .018, abs(v.y - .795 - .3 * (v.x + .34)) + step(-.24, v.x)));      /* mouth */
      float mn = smoothstep(.05, .14, v.x + .25 * (v.y - 1.)) * step(.45, v.y);                             /* locks of the mane */
      alb *= 1. - .38 * mn * smoothstep(.1, .8, sin(v.y * 30. - v.x * 26.));
    }
  } else if (hK < 6.5){
    alb = hex(206., 206., 216.); gloss = .5;
    if (rh < .98 && v.y > 1.45 && v.y < 1.52 && nl.y > .7){ alb = hex(70., 40., 30.); gloss = .3; }
    else {
      if (rh < 1.2 && nl.y < .6) alb = mix(hex(74., 96., 142.), alb, smoothstep(.04, .07, abs(v.y - 1.58)));      /* a painted band */
      if (v.y < .3) alb = mix(hex(84., 104., 146.), alb, smoothstep(.03, .06, abs(rh - 1.68)));
    }
    amb = .55 + .45 * smoothstep(0., 1.2, v.y);
  } else {
    float gr = noise(vec2(v.x * 2.4, v.y * 13. + v.z * 9.));
    alb = hex(150., 96., 64.) * (.72 + .5 * gr);
    I = max(I, .34); gloss = .25;
    vec2 dl = vec2(abs(v.x) - .77, v.y - 1.0);
    if (nl.z < -.6 && length(dl) < .56) alb = dial(vec2(v.x > 0. ? v.x - .77 : v.x + .77, dl.y) / .56, v.x > 0. ? 1.1 : 5.6) * .92;
    else if ((v.z < -.5 && length(dl) < .68) || v.y > 1.85){ alb = hex(206., 162., 90.); gloss = .7; }
  }
  /* lamp, the cool of the window from the back right, and the board's own warmth from below */
  float d = clamp(df, 0., 1.) * see;
  d = mix(d, smoothstep(.02, .5, d), .55);
  vec3 c = alb * (vec3(1.10, .94, .68) * I * d * (hQ.w < .5 && hK == 2. ? 1.32 : 1.2)
    + (hQ.w > .5 ? vec3(.24, .24, .32) : vec3(.33, .32, .36)) * amb * (.65 + .5 * clamp(dot(n, vec3(.55, .35, .5)), 0., 1.))
    + vec3(.30, .19, .11) * I * amb * clamp(-n.y * .6 + .35, 0., 1.));
  float sp = pow(max(dot(n, normalize(L - rd)), 0.), 46.), rim = pow(1. - max(dot(n, -rd), 0.), 4.);
  c += gloss * (vec3(1., .92, .74) * sp * see * I * 1.5 + vec3(.30, .36, .48) * rim * .38 * amb);
  return c;
}

/* handwriting nobody can read: one entry, x 0..1 along it */
float scrawl(float x, float y, float s){
  if (x < 0. || x > 1.) return 0.;
  float f = 9. + 8. * hash(vec2(s, 1.3)), g = 21. + 9. * hash(vec2(s, 4.1));
  float w = .17 * sin(x * f + s * 2.3) + .11 * sin(x * g + s), dw = .17 * f * cos(x * f + s * 2.3) + .11 * g * cos(x * g + s);
  float l = 1. - smoothstep(.07, .13, abs(y - w) / sqrt(1. + dw * dw * .10));
  float st = floor(hash(vec2(s, 8.8)) * 3.) * .4 + .06;                                                       /* one tall stroke */
  l = max(l, step(abs(x - st - y * .08), .035) * step(-.2, y) * step(y, .36));
  return l * step(.30, noise(vec2(x * 4. + s * 13., s)));
}
float paper(vec2 l){ return max(abs(l.x) - 2.2, abs(l.y) - 3.3); }

float gSh;                                                     /* how much of the lamp the paper and the slab leave to a spot */
vec3 table(vec2 g){
  float sh = 1.;
  vec2 ld = normalize(g - LP.xz);
  vec3 a = hex(98., 128., 104.) * (.80 + .36 * fbm3(g * 1.3) + .10 * noise(g * 14.));
  gD = (noise(g * .6) - .5) * .5;
  if (g.y > 20.2){ a = hex(150., 104., 72.) * (.8 + .4 * noise(vec2(g.x * .8, g.y * 9.))) * (g.y > 20.9 ? .55 : g.y < 20.32 ? .4 : 1.15); gD = 0.; }
  /* the shadow the slab of the board throws on the baize */
  vec2 l2 = rot(g - ld * .36 - BC, -BA);
  sh *= smoothstep(-.03, .12, max(abs(l2.x), abs(l2.y)) - 4.62);
  /* an older sheet, mostly under the new one */
  vec2 OC = SC + vec2(.55, .35), lo = rot(g - OC, .06);
  float eo = paper(lo);
  if (eo > 0.) sh *= mix(.4, 1., smoothstep(-.05, .10, paper(rot(g - ld * .10 - OC, .06))));
  else {
    a = hex(206., 190., 156.) * (.93 + .12 * noise(lo * 3.));
    if (abs(fract(lo.y * 2.) - .5) < .06) a *= .88;
    if (eo > -.03) a *= 1.12;
    gD = .06;
  }
  /* the score sheet */
  vec2 lc = rot(g - SC, -SA), lc2 = lc - rot(ld, -SA) * .12;
  float e = paper(lc);
  if (e > 0.) sh *= mix(.45, 1., smoothstep(-.06, .10, paper(lc2)));
  else {
    a = hex(236., 226., 200.) * (.95 + .08 * noise(lc * 2.) + .03 * noise(lc * 11.));
    a *= lc.y > 0. ? 1. - .10 * exp(-abs(lc.y - .1) * 9.) : 1.03 - .05 * exp(-abs(lc.y + .02) * 9.);            /* once folded in half */
    float r = (2.2 - lc.y) / .5, row = floor(r), fy = fract(r) - .5, ink = 0.;
    vec3 rule = hex(150., 164., 184.);
    if (lc.y > 2.2){                                                                                             /* the heading */
      float yy = lc.y - 2.86;
      ink = scrawl((lc.x + 1.9) / 1.5, yy * 2.2, 3.7) + scrawl((lc.x - .2) / 1.2, yy * 2.2, 8.2) + scrawl((lc.x + 1.9) / .9, (yy + .38) * 2.6, 5.1);
      if (abs(lc.y - 2.24) < .03) a = mix(a, rule, .8);
      if (abs(lc.y - 2.62) < .012 && abs(abs(lc.x) - 1.05) < .85) a = mix(a, rule, .55);
    } else if (row < 11.){
      float col = step(0., lc.x), cu = col < .5 ? (lc.x + 2.05) / 2. : (lc.x - .1) / 2.;
      a = mix(a, rule, step(.462, abs(fy)) * .55);
      if (abs(lc.x) < .022 || abs(lc.x + 1.69) < .012 || abs(lc.x - .46) < .012) a = mix(a, rule, .7);
      float s = row * 3.1 + col * 41.;
      if (cu < .17) ink = scrawl(cu / .11, fy, s + .7) * (col < .5 || row < 9. ? .75 : 0.);
      else if (cu < .58) ink = scrawl((cu - .21) / (.24 + .1 * hash(vec2(s, 2.))), fy, s + 1.3) * (col < .5 || row < 4.5 ? 1. : 0.);
      else ink = scrawl((cu - .62) / (.22 + .1 * hash(vec2(s, 3.))), fy, s + 2.9) * (col < .5 || row < 3.5 ? 1. : 0.);
      if (col < .5 && row == 6. && cu > .2 && cu < .6) ink = max(ink, step(abs(fy - .1 * sin(cu * 60.)), .13));     /* one move crossed out */
    }
    a = mix(a, hex(44., 44., 72.), min(ink, 1.) * .95);
    float ring = length((lc - vec2(.95, -.55)) * vec2(1., 1.03));                                                /* where the cup stood */
    float st = smoothstep(.12, .02, abs(ring - .78)) * (.35 + .65 * smoothstep(.3, .6, noise(lc * 2.3 + 4.)));
    a = mix(a, hex(160., 112., 70.), st * .62 + .08 * step(ring, .76));
    gD = -.12;
  }
  /* the pencil, lying across the unwritten corner and off the edge of the paper */
  vec2 pa = vec2(-1.45, -2.80), pb = vec2(1.75, -1.65), ab = pb - pa;
  float hs = clamp(dot(lc2 - pa, ab) / dot(ab, ab), 0., 1.);
  sh *= smoothstep(-.03, .05, length(lc2 - pa - ab * hs) - .12 * smoothstep(0., .1, hs));
  float h = clamp(dot(lc - pa, ab) / dot(ab, ab), 0., 1.);
  vec2 pr = lc - pa - ab * h;
  if (length(pr) < .118 * smoothstep(-.01, .11, h)){
    float s = dot(pr, vec2(-ab.y, ab.x)) / length(ab) / .118;
    a = s > .38 ? hex(250., 214., 128.) : s > -.35 ? hex(222., 164., 72.) : hex(150., 98., 52.);
    if (h < .13 + .012 * sin(s * 9.)) a = h < .045 ? hex(48., 46., 56.) : mix(hex(182., 146., 108.), hex(240., 212., 168.), smoothstep(-.5, .5, s));
    if (h > .88) a = (h > .945 ? hex(206., 128., 122.) : fract(h * 90.) < .4 ? hex(120., 122., 120.) : hex(206., 206., 190.)) * (.75 + .3 * smoothstep(-.8, .6, s));
    sh = 1.; gD = .35;
  }
  gSh = sh;
  return a;
}

/* the board: veneer squares, an inlaid line, a mitred border */
vec3 board(vec2 l){
  vec2 al = abs(l);
  float e = max(al.x, al.y);
  vec3 a;
  float bd = BA;
  if (e > 4.){
    vec2 gq = al.x > al.y ? l.yx : l;
    a = hex(112., 66., 46.) * (.72 + .34 * noise(gq * vec2(1.2, 13.)) + .22 * noise(gq * vec2(3., 46.)));
    if (e < 4.085) a = hex(214., 176., 118.);
    if (e > 4.115 && e < 4.14) a *= .55;
    if (abs(al.x - al.y) < .018) a *= .6;
    if (e > 4.55) a *= 1.35;
    if (al.x > al.y) bd += 1.57;
  } else {
    vec2 sq = floor(l + 4.), f = fract(l + 4.) - .5;
    float s = hash(sq + 2.);
    vec2 tr = clamp((.5 - abs(mod(l + 4.5, 2.) - 1.)) / .03, -1., 1.);
    float dk = .5 - .5 * tr.x * tr.y;
    vec2 gq = l * vec2(.9, 1.) + vec2(s * 17., s * 5.);
    float wv = noise(gq * vec2(.8, 2.6));
    float gr = noise(vec2(gq.x * 1.1, gq.y * 9. + wv * 5.)), fi = noise(vec2(gq.x * 3., gq.y * 27.));
    a = mix(mix(hex(66., 42., 36.), hex(128., 82., 58.), gr * .8 + .2 * fi), mix(hex(156., 116., 74.), hex(218., 184., 130.), gr * .7 + .3 * fi), dk);
    a *= .93 + .14 * s;
    float j = max(abs(f.x), abs(f.y));
    a *= 1. - .35 * smoothstep(.482, .5, j);
    if (dk < .5) a = mix(a, hex(176., 130., 90.), .35 * smoothstep(.42, .5, j) * step(.62, noise(l * 9.)));          /* worn corners */
  }
  gD = bd;
  return a;
}
/* its varnish: a sheen from the lamp, and the men given back faintly, upside down */
vec3 varnish(vec3 c, vec3 w, vec3 rd, float see){
  vec3 rr = vec3(rd.x, -rd.y, rd.z);
  float ls = max(dot(rr, normalize(LP - w)), 0.), kd = gD;
  c += vec3(1., .86, .6) * pool(w.xz) * see * (.06 * pow(ls, 5.) + .25 * pow(ls, 60.));
  walk(w, rr, 6.);
  if (hK > -.5) c = mix(c, surface(w, rr, false), (.12 + .5 * pow(1. - abs(rd.y), 3.)) * smoothstep(3.2, .2, hT));
  gD = kd;
  return c;
}

/* the room behind, almost out of the light */
vec3 room(vec2 p){
  float glow = exp(-length((p - vec2(-.80, .80)) * vec2(1., 1.5)) * 2.1);
  vec3 c = mix(hex(23., 29., 34.), hex(92., 72., 52.), glow * .8);
  c *= .86 + .28 * fbm3(p * vec2(2., 3.) + 7.) + .05 * step(.5, fract(p.x * 26.));
  gD = 1.45 + (noise(p * 3.) - .5) * .6;
  /* shelves of books at the left */
  float bx = -.335;
  if (p.x < bx){
    c = hex(24., 19., 21.) * (1. + 1.2 * glow);
    float sy = (p.y - .665) / .162, sr = floor(sy), fy = fract(sy) * .162;
    if (p.x > bx - .018) c = hex(84., 58., 44.) * (.35 + 1.1 * glow) * (p.x > bx - .005 ? 1.5 : .9);
    else if (fy < .014) c = hex(112., 78., 56.) * (.35 + 1.25 * glow) * (fy > .010 ? 1.45 : .75);
    else {
      /* books of uneven width: a row of cells, each cut once at random */
      float u = (p.x + 1.) * 30. + sr * 7.3, id = floor(u), f = fract(u), cut = .32 + .36 * hash(vec2(id, sr + 2.));
      float bk = id * 2. + step(cut, f), b0 = f < cut ? 0. : cut, b1 = f < cut ? cut : 1.;
      float r1 = hash(vec2(bk, sr + 5.)), r2 = hash(vec2(bk, sr + 9.)), x = (f - b0) / (b1 - b0);
      float bh = .094 + .042 * r1, gap = step(.90, hash(vec2(id, sr + 31.)));
      if (gap < .5 && fy - .014 < bh){
        vec3 bc = r2 < .2 ? hex(128., 60., 52.) : r2 < .4 ? hex(74., 98., 84.) : r2 < .56 ? hex(66., 82., 112.) : r2 < .74 ? hex(166., 126., 78.) : r2 < .88 ? hex(178., 160., 128.) : hex(92., 64., 74.);
        c = mix(bc, vec3(lum(bc)) * vec3(1.08, .95, .80), .5) * (.20 + .85 * glow) * (x < .28 ? 1.25 : x > .8 ? .55 : .95);
        float yy = (fy - .014) / bh;
        if (abs(yy - .80) < .022 || abs(yy - .18) < .016) c = mix(c, hex(214., 172., 98.) * (.25 + .9 * glow), step(.35, r1));
        if (b1 - b0 > .45 && abs(yy - .55) < .10 && abs(x - .5) < .3) c = mix(c, hex(206., 188., 150.) * (.25 + .8 * glow), .5 * step(.5, r2));
      } else if (gap > .5 && fy - .014 < .035) c = hex(150., 132., 104.) * (.2 + .9 * glow) * (.7 + .5 * step(.5, fract(fy * 100.)));   /* a few lying flat */
      gD = 1.57;
    }
    if (fy > .135 && p.x < bx - .018) c *= .55;
  }
  /* a night window, far right: lamps of other houses, a small moon, frost at the foot of the glass, a curtain */
  vec2 wq = p - vec2(.545, .875);
  if (abs(wq.x) < .185 && wq.y > -.165){
    c = mix(hex(52., 66., 96.), hex(26., 36., 60.), smoothstep(-.12, .14, wq.y));
    float hl = -.09 + .022 * floor(3. * noise(vec2(floor(p.x * 34.), 3.)));
    if (wq.y < hl){
      c = hex(24., 28., 42.);
      vec2 k = floor(p * vec2(86., 70.)), f = fract(p * vec2(86., 70.)) - .5;
      if (hash(k + 4.) > .87 && max(abs(f.x), abs(f.y)) < .40) c = hex(214., 158., 90.) * (.5 + .5 * hash(k));
    } else {
      vec2 m = wq - vec2(.075, .075);
      float r = length(m);
      c += hex(120., 132., 150.) * .30 * exp(-r * 26.);
      if (r < .021) c = hex(226., 222., 204.) * (length(m - vec2(.010, .005)) < .018 ? .55 : 1.);
    }
    c = mix(c, hex(120., 136., 162.), .35 * smoothstep(-.10, -.165, wq.y + .02 * noise(vec2(p.x * 40., 1.))));
    if (abs(wq.x) < .009 || abs(wq.y - .01) < .008 || abs(wq.x) > .168 || wq.y < -.150) c = hex(44., 42., 44.);
    if (wq.y > -.154 && wq.y < -.150) c = hex(98., 100., 112.);
    gD = .1;
  }
  float cu = p.x - .735 + .03 * smoothstep(.7, 1., p.y);
  if (cu > -.05 && p.y > .60){ c = hex(74., 60., 62.) * (.85 + .25 * sin(cu * 210. + sin(p.y * 7.))); gD = 1.57; }
  /* the empty chair across the table: a bent hoop, spindles, a scarf left over one shoulder */
  float cx = (p.x + .085) / .205, ex = abs(cx), hoop = .955 - .035 * cx * cx - .11 * pow(ex, 6.);
  if (ex < 1.08){
    float rim = p.y - hoop, on = 0., sd = 0.;
    if (p.y < hoop - .02){
      float fan = cx / (1. + .35 * (p.y - .66)) * 3.5, k = floor(fan + .5), f = fan - k;
      float th = .10 + .05 * smoothstep(.70, .80, p.y) * smoothstep(.92, .80, p.y);
      if (abs(f) < th && abs(k) < 3.5){ on = 1.; sd = 1. - smoothstep(-1., .6, f / th); gD = 1.57; }
    }
    float up = (ex - .955) / .06 * sign(cx);
    if (abs(up) < 1. && p.y < hoop - .01){ on = 1.; sd = 1. - smoothstep(-1., .8, up); gD = 1.57; }
    if (rim > -.034 && rim < 0. && ex < 1.03){ on = 1.; sd = smoothstep(-.034, 0., rim); gD = -cx * .3; }
    if (on > .5) c = mix(hex(40., 30., 32.), hex(156., 112., 78.), sd * (.45 + .55 * smoothstep(1., -1., cx)));
    float sx = cx - .60 - .05 * sin(p.y * 40.), sw = .19 + .03 * sin(p.y * 23.), sb = .735 + .03 * step(0., sx);
    if (abs(sx) < sw && rim < .012 && p.y > sb){
      c = mix(hex(66., 42., 50.), hex(136., 88., 86.), .5 + .4 * sin(sx * 34. + p.y * 20.)) * (.72 + .3 * smoothstep(.75, .95, p.y));
      if (abs(fract(p.y * 22.) - .5) < .14) c = mix(c, hex(160., 136., 118.), .5);
      if (p.y < sb + .02 && fract(p.x * 120.) < .4) c *= .4;                                                  /* its fringe */
      gD = 1.5;
    }
  }
  return c;
}

vec3 eye(vec2 p){ float y = p.y - .5; return normalize(vec3(p.x, y * CC - CF * CS, y * CS + CF * CC)); }
/* everything flat that one point shows: the room, or the paint of the table or the board and how it is lit.
   gA is what is there without the lamp, gB what the lamp adds */
vec3 gA, gB, gW; float gT, gO;
void flats(vec2 p){
  vec3 ro = vec3(0., CH, 0.), rd = eye(p), a;
  gB = vec3(0.); gT = 60.; gO = 0.; gW = ro;
  if (rd.y < -.001){
    float t = -CH / rd.y; vec3 w = ro + rd * t;
    vec2 l = rot(w.xz - BC, -BA);
    if (max(abs(l.x), abs(l.y)) < 4.62){ gSh = 1.; a = board(l); gO = 1.; }
    else {
      t = (TB - CH) / rd.y; w = ro + rd * t;
      l = rot(w.xz - BC, -BA);
      if (max(abs(l.x), abs(l.y)) < 4.62){ gSh = .25; a = hex(92., 52., 38.) * (.8 + .4 * noise(vec2(l.x * 2., p.y * 90.))); gD = 0.; }     /* the near edge of the slab */
      else if (w.z < 21.1) a = table(w.xz);
      else { gA = room(p - vec2(0., .02)); return; }
    }
    float I = pool(w.xz);
    gT = t; gW = w;
    gA = a * lamp(I, 0.); gB = a * (lamp(I, gSh) - lamp(I, 0.));
  } else gA = room(p - vec2(0., .02));
}

/* Edges here are a few pixels soft on purpose: the smallest brush goes only where it finds a slope, and follows it. */
vec3 motif(vec2 p){
  vec3 A = vec3(0.), B = vec3(0.);
  for (int i = 0; i < 5; i++){
    vec2 o = i == 0 ? vec2(-.0012, -.0028) : i == 1 ? vec2(.0028, -.0012) : i == 2 ? vec2(.0012, .0028) : i == 3 ? vec2(-.0028, .0012) : vec2(0.);
    flats(p + o);
    A += gA; B += gB;
  }
  vec3 ro = vec3(0., CH, 0.), rd = eye(p), w = gW;
  float far = gT, rD, see = gT < 50. ? lit(w) : 1.;
  vec3 c = (A + B * see) / 5.;
  if (gO > .5) c = varnish(c, w + vec3(0., .002, 0.), rd, see);
  rD = gD;
  walk(ro, rd, far);
  float cv = nC, nt = nT; vec4 nq = nQ; vec3 nv = nV;
  if (hK > -.5){ c = surface(ro, rd, true); rD = gD; }
  if (cv > 0. && nt < hT){ hK = nq.z; hQ = nq; hV = nv; hT = nt; c = mix(c, surface(ro, rd, true), cv); rD = gD; }
  gD = rD;
  /* steam from the cup, and the lamp's own haze in the air at the left */
  vec2 q = p - vec2(.522, .715);
  if (q.y > -.02 && q.y < .27 && abs(q.x) < .13){
    float up = smoothstep(-.02, .03, q.y) * (1. - smoothstep(.08, .27, q.y)), wd = .010 + .11 * max(q.y, 0.);
    float w1 = q.x + .018 - .030 * sin(q.y * 26.) * (.3 + 4. * q.y), w2 = q.x - .022 + .026 * sin(q.y * 21. + 1.4) * (.3 + 4. * q.y);
    float st = exp(-w1 * w1 / (wd * wd)) + .7 * exp(-w2 * w2 / (wd * wd));
    c += hex(176., 172., 172.) * st * up * .30 * (.55 + .7 * noise(vec2(q.x * 40., q.y * 16.)));
  }
  return c + hex(255., 206., 130.) * .13 * exp(-length((p - vec2(-.82, .98)) * vec2(1., 1.2)) * 3.2);
}
float dir(vec2 p){
  flats(p);
  float d = gD;
  vec3 ro = vec3(0., CH, 0.), rd = eye(p);
  walk(ro, rd, gT);
  if (hK < -.5) return d;
  vec3 n = nrm(hV, hK);
  return hK == 2. && hV.y > .3 ? 1.77 - hV.x * 1.3 : mix(1.57, .02, smoothstep(.45, .8, abs(n.y)));
}
`;
