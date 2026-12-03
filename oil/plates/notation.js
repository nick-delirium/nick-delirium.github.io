/* Notation Quest: a game being replayed from its score. Seen from a seated player's eye, across a green baize table:
   a walnut board in true perspective, mid-game, lit by a lamp out of frame at the upper left. To the right the score
   sheet with its two columns of pencil scrawl (the second column only half written), the pencil across it, two or
   three captured men standing beyond it and a cup at the edge of the light. The table edge sits at about .64; the
   room behind is dark, with the empty chair opposite, a chess clock at the back and a night window. Colours: sage green, walnut and lamp ivory.
   The eye lands on the ivory knight that has just been moved: the lightest light, on a dark square, with its shadow
   pointing at the sheet. */
(window.PLATES = window.PLATES || {}).notation = `
const float CH = 6.5, CF = 1.36, CS = .4067, CC = .9135;      /* eye height in squares, focal length, pitch 24 deg */
const vec2 LXZ = vec2(-8., 9.5); const float LY = 7.;          /* the lamp, over the table to the left */
const vec2 BC = vec2(-3.2, 11.3); const float BA = -.10;       /* board centre and turn */
const vec2 SC = vec2(4.0, 10.5); const float SA = .2;          /* score sheet centre and turn */
const vec2 CUP = vec2(6.6, 16.6);
float gD;
vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec3 scr(vec3 w){ float vy = w.y - CH; float yc = vy * CC + w.z * CS, zc = -vy * CS + w.z * CC; return vec3(CF * w.x / zc, .5 + CF * yc / zc, CF / zc); }
vec2 b2w(vec2 l){ return BC + rot(l - 4., BA); }
float pool(vec2 g){ vec2 d = (g - vec2(.8, 10.)) / vec2(9., 8.); float r = length(d) + .12 * (noise(g * .5) - .5); return exp(-r * r * .75) * (1. - .7 * smoothstep(.9, 1.25, r)); }
vec3 lamp(float I, float sh){ return vec3(.10, .13, .165) * (1. + I) + vec3(1.02, .89, .66) * I * (1. - sh); }
float cap(vec2 v, vec2 a, vec2 b, float ra, float rb){ vec2 ab = b - a; float h = clamp(dot(v - a, ab) / dot(ab, ab), 0., 1.); return length(v - a - ab * h) - mix(ra, rb, h); }

/* the men: file, rank, kind (0 pawn, 1 rook, 2 knight, 3 bishop, 4 queen, 5 king), dark. Far ones first. */
vec4 P(int i){
  if (i == 0) return vec4(10.2, 8.3, 2., 1.);
  if (i == 1) return vec4(9.2, 7.8, 0., 0.);
  if (i == 2) return vec4(10.7, 7.0, 0., 1.);
  if (i == 3) return vec4(0.0, 7.0, 1., 1.);
  if (i == 4) return vec4(3.0, 7.0, 4., 1.);
  if (i == 5) return vec4(6.0, 7.0, 5., 1.);
  if (i == 6) return vec4(1.0, 6.0, 0., 1.);
  if (i == 7) return vec4(5.0, 6.0, 0., 1.);
  if (i == 8) return vec4(2.0, 5.0, 0., 1.);
  if (i == 9) return vec4(4.0, 5.0, 3., 1.);
  if (i == 10) return vec4(7.0, 5.0, 0., 1.);
  if (i == 11) return vec4(4.0, 4.0, 0., 1.);
  if (i == 12) return vec4(1.0, 3.0, 0., 0.);
  if (i == 13) return vec4(3.0, 3.0, 4., 0.);
  if (i == 14) return vec4(7.0, 3.0, 2., 0.);
  if (i == 15) return vec4(4.0, 2.0, 0., 0.);
  if (i == 16) return vec4(2.0, 1.0, 5., 0.);
  return vec4(5.0, 1.0, 0., 0.);
}
float hgt(float k){ return k < .5 ? 1. : k < 1.5 ? 1.18 : k < 2.5 ? 1.55 : k < 3.5 ? 1.57 : k < 4.5 ? 1.8 : 2.16; }

/* silhouette of a man, v in squares from the centre of its foot. Returns (inside, how far across the turned form) */
vec2 shape(vec2 v, float k, float kE){
  float x = abs(v.x), y = v.y, w = -1.;
  if (y < 0.) return vec2(step(length(vec2(v.x / .37, y / (.37 * kE))), 1.), v.x / .37);
  if (y < .13) w = .37;
  else if (y < .22) w = mix(.33, .25, (y - .13) / .09);
  else if (k < .5){
    if (y < .58) w = mix(.2, .1, (y - .22) / .36);
    else if (y < .65) w = .2;
    else { float h = y - .85; if (abs(h) < .22) w = sqrt(.0484 - h * h); }
  } else if (k < 1.5){
    if (y < .85) w = mix(.24, .19, (y - .22) / .63);
    else if (y < 1.04) w = .3;
    else if (y < 1.18) w = (x > .07 && x < .17) ? -1. : .3;
  } else if (k < 2.5){
    float d = min(cap(v, vec2(.04, .32), vec2(.13, .8), .28, .23), cap(v, vec2(.13, .8), vec2(.0, 1.26), .23, .16));
    d = min(d, cap(v, vec2(.0, 1.24), vec2(-.42, .90), .16, .11));
    d = min(d, cap(v, vec2(.08, 1.32), vec2(.17, 1.58), .075, .025));
    return vec2(step(d, 0.), clamp((v.x - .0) / .34, -1., 1.));
  } else if (k < 3.5){
    if (y < .9) w = mix(.2, .09, (y - .22) / .68);
    else if (y < .97) w = .2;
    else if (y < 1.44){ float h = (y - 1.2) / .25; w = .2 * sqrt(max(1. - h * h, 0.)); }
    else { float h = y - 1.5; if (abs(h) < .07) w = sqrt(.0049 - h * h); }
  } else if (k < 4.5){
    if (y < 1.15) w = mix(.22, .1, (y - .22) / .93);
    else if (y < 1.23) w = .23;
    else if (y < 1.6) w = mix(.12, .29, (y - 1.23) / .37);
    else { float h = y - 1.69; if (abs(h) < .12) w = sqrt(.0144 - h * h); }
  } else {
    if (y < 1.25) w = mix(.24, .11, (y - .22) / 1.03);
    else if (y < 1.33) w = .24;
    else if (y < 1.68) w = mix(.13, .23, (y - 1.33) / .35);
    else if (y < 1.76) w = mix(.2, .08, (y - 1.68) / .08);
    else if (y < 2.16) w = abs(y - 1.97) < .065 ? .2 : .065;
  }
  if (w < 0.) return vec2(0.);
  return vec2(step(x, w), v.x / w);
}

vec3 room(vec2 p){
  vec3 c = mix(hex(22., 28., 34.), hex(60., 52., 48.), exp(-length((p - vec2(-.25, .62)) * vec2(1., 1.7)) * 2.4));
  c *= .82 + .4 * fbm3(p * vec2(2., 3.) + 7.);
  /* a night window, far right */
  vec2 wq = p - vec2(.53, .90);
  if (abs(wq.x) < .17 && wq.y > -.19){
    c = mix(hex(34., 44., 62.), hex(46., 56., 76.), smoothstep(-.19, .1, wq.y) * noise(p * 6.));
    if (abs(wq.x) < .009 || abs(wq.y + .02) < .008 || abs(wq.x) > .15 || wq.y < -.17) c = hex(28., 30., 34.);
  }
  /* the empty chair across the table */
  float cx = p.x + .09, top = .945 - 1.5 * cx * cx;
  float up = step(abs(abs(cx) - .2), .017) * step(p.y, top);
  float rail = step(abs(cx), .217) * (step(abs(p.y - top + .03), .03) + step(abs(p.y - .745), .014));
  float slat = step(abs(abs(cx) - .07), .016) * step(.745, p.y) * step(p.y, top);
  if (up + rail + slat > .5){
    c = mix(hex(54., 42., 42.), hex(118., 90., 70.), (1. - smoothstep(-.012, .01, abs(cx) - .2 + (cx > 0. ? .0 : .006))) * up * .8 + rail * smoothstep(top - .05, top, p.y) * .6);
    gD = rail > .5 ? .0 : 1.57;
  }
  return c;
}

vec3 table(vec2 g){
  float I = pool(g), sh = 0.;
  vec2 ld = normalize(g - LXZ);
  vec3 a = hex(104., 132., 106.) * (.84 + .36 * fbm3(g * 1.3));
  gD = (noise(g * .6) - .5) * .35;
  if (g.y > 20.3) a = hex(150., 112., 84.) * (g.y > 20.9 ? .6 : 1.);
  /* the board: a slab with a border */
  vec2 l = rot(g - BC, -BA);
  vec2 l2 = rot(g - ld * .32 - BC, -BA);
  if (max(abs(l2.x), abs(l2.y)) < 4.55) sh = .7;
  if (max(abs(l.x), abs(l.y)) < 4.55){
    sh = 0.;
    if (max(abs(l.x), abs(l.y)) > 4.){
      a = hex(104., 70., 54.) * (.9 + .25 * noise(l * vec2(1.5, 14.)));
      if (max(abs(l.x), abs(l.y)) < 4.09) a = hex(196., 160., 112.);
    } else {
      vec2 sq = floor(l + 4.);
      a = mod(sq.x + sq.y, 2.) < .5 ? hex(108., 72., 58.) : hex(204., 180., 138.);
      a *= .9 + .2 * noise(sq * 3.7 + l * vec2(.7, 5.));
    }
    gD = BA * .5;
  } else if (abs(l.x) < 4.55 && l.y < -4.55 && l.y > -4.9){ a = hex(60., 42., 38.); sh = .5; }
  /* the score sheet */
  vec2 lc = rot(g - SC, -SA);
  vec2 ldl = rot(ld, -SA);
  vec2 lc2 = lc - ldl * .13;
  if (abs(lc2.x) < 2.2 && abs(lc2.y) < 3.3) sh = max(sh, .55);
  if (abs(lc.x) < 2.2 && abs(lc.y) < 3.3){
    sh = 0.;
    a = hex(232., 222., 198.) * (lc.y > .15 ? .92 : 1.) * (.95 + .1 * noise(lc * 2.));
    float r = (2.3 - lc.y) / .5, row = floor(r), fy = fract(r) - .5, ink = 0.;
    if (lc.y > 2.3){
      ink = step(abs(lc.y - 2.82 - .07 * sin(lc.x * 8.)), .12) * step(.38, noise(vec2(lc.x * 2.6 + 2., 1.))) * step(abs(lc.x), 1.9);
      a = mix(a, hex(150., 160., 180.), step(lc.y, 2.37) * .7);
    } else if (row < 11.){
      float col = step(0., lc.x);
      float cu = col < .5 ? (lc.x + 2.0) / 1.9 : (lc.x - .15) / 1.9;
      a = mix(a, hex(176., 184., 198.), step(.43, abs(fy)) * .45);
      if (cu > 0. && cu < 1.){
        float seg = cu < .15 ? 0. : cu < .59 ? 1. : 2.;
        float a0 = seg < .5 ? .02 : seg < 1.5 ? .21 : .64;
        float len = seg < .5 ? .09 : .2 + .15 * hash(vec2(row, seg + col * 3.));
        float wr = col < .5 ? 1. : step(row, 4.5);
        if (col > .5 && row > 3.5 && seg > 1.5) wr = 0.;
        float x = (cu - a0) / len;
        float wv = .2 * sin(x * (8. + 7. * hash(vec2(row + 7., seg + col))) + row * 2.3) + .1 * sin(x * 23. + row);
        ink = wr * step(0., x) * step(x, 1.) * step(abs(fy - wv), .17) * step(.22, noise(vec2(x * 3.5 + row * 13., seg + col * 5.)));
      }
    }
    a = mix(a, hex(66., 68., 92.), ink * .88);
    gD = -.12;
  }
  /* the pencil, lying across the unwritten corner and off the edge of the paper */
  vec2 pa = vec2(-1.3, -2.75), pb = vec2(2.0, -1.75), ab = pb - pa;
  float hs = clamp(dot(lc2 - pa, ab) / dot(ab, ab), 0., 1.);
  if (length(lc2 - pa - ab * hs) < .13 * smoothstep(0., .1, hs) + .02) sh = max(sh, .7);
  float h = clamp(dot(lc - pa, ab) / dot(ab, ab), 0., 1.);
  vec2 pr = lc - pa - ab * h;
  if (length(pr) < .125 * smoothstep(-.01, .11, h)){
    float side = dot(pr, vec2(-ab.y, ab.x)) / length(ab);
    a = mix(hex(196., 140., 70.), hex(244., 206., 122.), smoothstep(-.02, .06, side));
    if (h < .11) a = h < .04 ? hex(52., 50., 60.) : hex(232., 204., 162.);
    if (h > .9) a = h > .95 ? hex(196., 132., 128.) : hex(150., 160., 150.);
    sh = 0.; gD = .35;
  }
  /* saucer */
  float sr = length(g - CUP);
  if (sr < 1.9){ a = hex(196., 198., 214.) * (sr > 1.4 ? 1. : sr > 1.2 ? .8 : .92); sh = 0.; }
  vec2 ce = CUP - LXZ; float cl = length(ce);
  sh = max(sh, .75 * (1. - smoothstep(-.1, .2, cap(g, CUP, CUP + ce / cl * 3.4, .75, .85))));
  /* cast shadows of the men */
  for (int i = 0; i < 18; i++){
    vec4 q = P(i);
    vec2 b = b2w(q.xy + .5), e = b - LXZ, rr = g - b;
    float dl = length(e), H = hgt(q.z), len = H * dl / (LY - H * .6);
    if (dot(rr, rr) > (len + .6) * (len + .6)) continue;
    vec2 dn = e / dl;
    float hh = clamp(dot(rr, dn) / len, 0., 1.);
    float sd = length(rr - dn * len * hh) - mix(.36, .17, hh);
    sh = max(sh, .86 * (1. - smoothstep(-.07, .06 + .2 * hh, sd)));
  }
  return a * lamp(I, sh);
}

vec3 scene(vec2 p){
  gD = 1.1 + (noise(p * 3.) - .5) * .9;
  vec2 s = vec2(p.x, p.y - .5);
  vec3 d = vec3(s.x, s.y * CC - CF * CS, s.y * CS + CF * CC);
  vec3 c = room(p);
  if (d.y < -.001){
    float t = CH / -d.y;
    vec2 g = vec2(t * d.x, t * d.z);
    if (g.y < 21.2){
      g += (vec2(noise(g * 2.7), noise(g * 2.7 + 31.)) - .5) * .07;
      c = table(g);
    }
  }
  /* a chess clock at the back, almost out of the light */
  vec3 ks = scr(vec3(-6.4, 0., 18.4));
  vec2 kv = (p - ks.xy) / ks.z;
  if (abs(kv.x) < 1.65 && kv.y > 0. && kv.y < 2.05){
    vec3 kl = lamp(pool(vec2(-6.4, 18.4)) + .13, 0.);
    float dx = abs(kv.x) - .8, dr = length(vec2(dx, kv.y - .85));
    if (kv.y < 1.72){
      c = (kv.y > 1.56 ? hex(170., 126., 92.) : hex(104., 72., 58.)) * kl;
      if (dr < .68) c = hex(168., 140., 96.) * kl;
      if (dr < .56) c = (dx * (kv.x > 0. ? 1. : -.6) + (kv.y - .85) * .8 > .0 && abs(dx * .8 - (kv.y - .85) * (kv.x > 0. ? .6 : -1.)) < .07 ? hex(60., 54., 60.) : hex(222., 214., 192.)) * kl;
      gD = 1.57;
    } else if (abs(dx) < .13 && kv.y < (kv.x < 0. ? 1.84 : 2.0)){ c = hex(176., 146., 100.) * kl; gD = 1.57; }
  }
  /* the cup */
  vec3 cs = scr(vec3(CUP.x, 0., CUP.y));
  vec2 v = (p - cs.xy) / (cs.z * 1.3);
  if (abs(v.x) < 1.4 && v.y > -.5 && v.y < 2.1){
    float kE = CH / length(vec3(CUP.x, CH, CUP.y)), I = pool(CUP);
    float w = mix(.52, .84, clamp(v.y / 1.45, 0., 1.));
    float rim = length(vec2(v.x / .84, (v.y - 1.45) / (.84 * kE)));
    vec3 por = hex(204., 204., 222.), pos = hex(84., 88., 116.);
    float hd = abs(length((v - vec2(.9, .8)) * vec2(1., .8)) - .3);
    if (hd < .075 && v.x > w - .03){ c = mix(pos, por, .45) * lamp(I, 0.); gD = 1.57; }
    if ((v.y >= 0. && v.y <= 1.45 && abs(v.x) < w) || (v.y < 0. && length(vec2(v.x / .52, v.y / (.52 * kE))) < 1.)){
      float u = v.x / w;
      c = mix(mix(pos, por, (1. - smoothstep(-.1, .55, u))), hex(240., 236., 232.), (1. - smoothstep(0., .12, abs(u + .5))) * .7) * lamp(I, 0.);
      gD = 1.57;
    }
    if (rim < 1.){
      c = mix(pos, por, smoothstep(-.6, .5, v.x / .84)) * lamp(I, 0.);
      if (rim > .86) c = por * 1.05 * lamp(I, 0.);
      else if (length(vec2(v.x / .72, (v.y - 1.45 + .32 * kE) / (.72 * kE))) < 1.) c = hex(86., 54., 44.) * lamp(I, 0.) * (1. + .5 * (1. - smoothstep(-.5, 0., v.x)));
      gD = 0.;
    }
  }
  /* the men, far to near */
  for (int i = 0; i < 18; i++){
    vec4 q = P(i);
    vec2 b = b2w(q.xy + .5);
    vec3 sp = scr(vec3(b.x, 0., b.y));
    vec2 m = (p - sp.xy) / (sp.z * 1.3);
    if (abs(m.x) > .52 || m.y < -.3 || m.y > 2.25) continue;
    m += (vec2(noise(p * 70.), noise(p * 70. + 5.)) - .5) * .016;
    float kE = CH / length(vec3(b.x, CH, b.y));
    vec2 f = shape(m, q.z, kE);
    if (f.x < .5) continue;
    vec2 ld = normalize(LXZ - b);
    float u = clamp(f.y, -1., 1.);
    float df = (u * ld.x - sqrt(1. - u * u) * ld.y) * .85 + .18;
    float t1 = smoothstep(-.2, .0, df), t2 = smoothstep(.2, .42, df);
    vec3 k = q.w > .5 ? mix(mix(hex(24., 22., 32.), hex(60., 42., 50.), t1), hex(112., 76., 76.), t2)
                      : mix(mix(hex(126., 114., 126.), hex(196., 168., 134.), t1), hex(252., 238., 202.), t2);
    k += (q.w > .5 ? .03 : .08) * smoothstep(.7, 1., u) * vec3(.8, .9, 1.);
    k = mix(k, q.w > .5 ? hex(232., 196., 176.) : hex(255., 246., 224.), (1. - smoothstep(.0, .12, abs(df - .9))) * (q.w > .5 ? .8 : .5));
    k *= .8 + .2 * smoothstep(0., .45, m.y);
    c = k * lamp(pool(b), 0.) * 1.06;
    gD = 1.57;
  }
  return c;
}
vec3 motif(vec2 p){ return scene(p); }
float dir(vec2 p){ scene(p); return gD; }
`;
