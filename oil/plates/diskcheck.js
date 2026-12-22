/* Disk Check: an old apothecary's wall of drawers, every one a different size, packed edge to edge like a treemap
   you could open. Plan: the cabinet fills the frame, floor at the bottom, cornice at the top with the brass rail the
   ladder runs on. Window light falls from the upper left down to the right, cut into panes by the glazing bars and
   thick with dust; the rest is cool shadow. Honey and walnut woods with sage, slate and rose painted fronts, the paint
   rubbed through at the edges and round the pulls: knobs, cup pulls, rings and bails, some with a card in a brass
   frame. A few drawers stand open on files, wool and rolled plans and throw shadows; pigeonholes hold jars, papers,
   scrolls and a row of old discs. A library ladder leans on the right with a cloth over one rung, a drawer has been
   lifted out and stood on the floor, something green has grown down over the cornice. The eye lands on the one big
   compartment that has been cleared out: sunlit, a paler patch where things stood, and a cat already making use of
   the free space. */
(window.PLATES = window.PLATES || {}).diskcheck = `
const float FLR = .092, CB = .122, CT = .915;
vec2 cLo, cHi; float cId, cK, cD, cO;      /* the cell found: corners, id, kind (0 shut, 1 open, 2 pigeonhole, 3 the empty one), how far out, what is in it */

vec2 wob(vec2 p){ return p + (vec2(noise(p * 5.), noise(p * 5. + 7.3)) - .5) * .008; }
float box(vec2 q, vec2 b){ vec2 d = abs(q) - b; return max(d.x, d.y); }
float seg(vec2 q, vec2 a, vec2 b){ vec2 e = b - a; return length(q - a - e * clamp(dot(q - a, e) / dot(e, e), 0., 1.)); }
float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }

void cellAt(vec2 p){
  vec2 lo = vec2(-1.2, CB), hi = vec2(1.2, CT);
  float id = 16., fx = 0., tiny = 0.;
  if (p.x < -.07){
    if (p.x < -.43){ hi.x = -.43; id = 16.; }
    else {
      lo.x = -.43; hi.x = -.07;
      if (p.y > .77){ lo.y = .77; id = 17.; }
      else if (p.y > .60){ lo.y = .60; hi.y = .77; if (p.x < -.28){ hi.x = -.28; id = 24.; } else { lo.x = -.28; id = 25.; fx = 2.; } }
      else { hi.y = .60; id = 18.; }
    }
  } else if (p.x < .30){
    lo.x = -.07; hi.x = .30;
    if (p.y > .71){ lo.y = .71; id = 19.; } else if (p.y > .40){ lo.y = .40; hi.y = .71; id = 20.; fx = 1.; } else if (p.y > .25){ lo.y = .25; hi.y = .40; if (p.x < .11){ hi.x = .11; id = 26.; } else { lo.x = .11; id = 27.; fx = 3.; } }
    else { hi.y = .25; id = 21.; }
  } else { lo.x = .30; if (p.y > .47){ lo.y = .47; id = 22.; } else { hi.y = .47; id = 23.; } }
  if (fx < .5){
    for (int i = 0; i < 7; i++){
      vec2 sz = hi - lo;
      float h = hash(vec2(id, 2.7)), h2 = hash(vec2(id, 9.1));
      if (sz.x * sz.y < mix(.0065, .09, h2 * h2 * h2)) break;
      float r = .3 + .4 * h;
      if (sz.x > sz.y * (1.1 + .9 * hash(vec2(id, 5.5)))){
        if (sz.x < .14) break;
        float m = lo.x + sz.x * r;
        if (p.x < m){ hi.x = m; id = id * 2.; } else { lo.x = m; id = id * 2. + 1.; }
      } else {
        if (sz.y < .095) break;
        float m = lo.y + sz.y * r;
        if (p.y < m){ hi.y = m; id = id * 2.; } else { lo.y = m; id = id * 2. + 1.; }
      }
    }
    vec2 sz = hi - lo;
    float a = sz.x * sz.y;
    if (a > .009 && a < .04 && hash(vec2(id, 4.4)) < .22){            /* a nest of tiny drawers */
      vec2 n = clamp(floor(sz / vec2(.066, .05)), vec2(2.), vec2(5., 4.));
      vec2 g = min(floor((p - lo) / sz * n), n - 1.);
      lo += g / n * sz; hi = lo + sz / n;
      id = id * 31. + g.x + g.y * 7. + 500.; tiny = 1.;
    }
  }
  vec2 sz = hi - lo;
  float a = sz.x * sz.y, k = hash(vec2(id, 6.6));
  cK = 0.; cD = 0.; cO = 0.;
  if (fx > 1.5){ cK = 1.; cD = .062; cO = fx - 1.; }
  else if (fx > .5) cK = 3.;
  else if (tiny > .5){ if (k < .07) cK = 2.; }
  else if (a < .035 && sz.y > .05 && sz.y < .2){
    if (k < .15){ cK = 1.; cD = .03 + .025 * hash(vec2(id, 1.1)); cO = floor(3. * hash(vec2(id, 7.9))); }
    else if (k < .32 && a < .016) cK = 2.;
  }
  cLo = lo; cHi = hi; cId = id;
}

/* bare wood: long streaks, finer lines in them, now and then a knot. u runs with the grain */
vec3 wood(vec2 u, float id, vec3 c){
  u += vec2(id * 3.7, id * 1.9);
  vec2 kc = floor(u * vec2(4., 9.)), kf = (fract(u * vec2(4., 9.)) - .5) / vec2(4., 9.);
  float kn = step(.90, hash(kc + 3.3)), kr = length(kf * vec2(.5, 1.));
  u.y += kn * .012 * exp(-kr * 60.) * sign(kf.y);
  float a = noise(vec2(u.x * 5., u.y * 62.)), b = noise(vec2(u.x * 16., u.y * 190.));
  c *= .80 + .30 * a + .14 * b;
  return c * (1. - .50 * kn * smoothstep(.012, .004, kr));
}
/* the front of a drawer before anything is screwed to it. e = distance to its edge, r = distance to its pull */
vec3 paintOf(float id, vec2 q, vec2 sz, float e, float r){
  float k = hash(vec2(id, 8.8));
  vec2 gq = sz.y > sz.x * 1.15 ? q.yx : q;
  vec3 bare = wood(gq, id, hash(vec2(id, 9.9)) < .5 ? hex(196., 152., 96.) : hex(168., 118., 80.));
  if (k < .15) return wood(gq, id, hex(164., 118., 82.));
  if (k >= .15 && k < .38) return wood(gq, id, hex(198., 156., 98.));
  if (k >= .90) return wood(gq, id, hex(126., 92., 74.));
  vec3 c = k < .56 ? hex(122., 138., 112.) : k < .67 ? hex(112., 122., 136.) : k < .76 ? hex(160., 112., 104.) : hex(202., 188., 156.);
  c *= .90 + .10 * noise(vec2(gq.x * 7. + id, gq.y * 120.)) + .10 * (noise(gq * 11. + id) - .5);
  /* rubbed through where hands and other drawers have been */
  float w = noise(q * vec2(150., 120.) + id) * .5 + noise(q * 52. + id * 2.) * .5;
  float rub = max(smoothstep(.0125, .0, e), .8 * smoothstep(.026, .010, r)) * (.35 + .35 * hash(vec2(id, 17.)));
  return mix(c, mix(bare, c, .15), smoothstep(-.04, .05, w - 1. + rub));
}
/* brass: knob, cup pull, ring, bail. Distance to its outline, r its size */
float pull(vec2 q, float r, float ty){
  if (ty < .5) return length(q) - r;
  if (ty < 1.5) return max(length(vec2(q.x * .56, q.y - .35 * r)) - 1.25 * r, q.y - .5 * r);
  if (ty < 2.5) return min(length(q - vec2(0., .55 * r)) - .5 * r, abs(length(q + vec2(0., .5 * r)) - r) - .24 * r);
  return min(max(abs(length(vec2(q.x * .52, q.y - .1 * r)) - 1.1 * r) - .24 * r, q.y - .1 * r), length(vec2(abs(q.x) - 2.1 * r, q.y - .1 * r)) - .55 * r);
}

/* a drawer front: joint, bevel, sometimes a panel, a card in a brass frame, its pull, sometimes cloth or papers over the edge */
vec3 front(vec2 q, vec2 lo, vec2 hi, float id, float ov){
  vec2 sz = hi - lo, c = .5 * (lo + hi);
  float ex = min(q.x - lo.x, hi.x - q.x), ey = min(q.y - lo.y, hi.y - q.y), e = min(ex, ey);
  float sm = min(sz.x, sz.y), g = .0034;
  g += (q.y - lo.y < ex || hi.x - q.x < ey) && e < .01 ? .0016 : 0.;                     /* the gap shows wider away from the light */
  if (e < g) return hex(38., 31., 34.);
  float r = clamp(sm * .125, .0062, .0125), h3 = hash(vec2(id, 3.3)), h4 = hash(vec2(id, 21.7));
  float ty = sm < .058 ? 0. : h4 < .40 ? 0. : h4 < .66 ? 1. : h4 < .82 ? 2. : 3.;
  if (sz.x < r * 7.) ty = min(ty, 2.);
  vec2 kq = q - c;
  bool two = sz.x > .24;
  if (two) kq.x = abs(kq.x) - sz.x * .26;
  bool card = h3 < .55 && sz.y > .072 && sz.x > .085;
  vec2 lq = kq - vec2(0., r * 1.4 + .013);
  if (card) kq.y += r * 1.5;
  vec3 k = paintOf(id, q, sz, e - g, length(kq));
  float b = clamp(sm * .085, .0038, .0085);
  float up = ey < ex ? (q.y > c.y ? 1.30 : .60) : (q.x < c.x ? 1.14 : .70);
  if (e < g + b) k *= up;
  else if (sm > .115){
    float pa = e - .030 - .012 * hash(vec2(id, 13.));                                       /* a panel let into it */
    if (pa > 0. && pa < .0075) k *= 1.92 - up;
    else if (pa > .0075 && pa < .010) k *= up * .5 + .45;
    else if (pa > .010) k *= .95;
  }
  if (sz.x > .19 && sz.y > .11 && h4 > .55){                                                  /* brass corners on a few of the big ones */
    float co = ex + ey;
    if (co < .030 && e > g + .001) k = mix(hex(222., 180., 104.), hex(128., 90., 52.), smoothstep(.010, .030, co)) * (length(vec2(ex, ey) - .0085) < .0024 ? .5 : 1.);
  }
  if (card){
    float le = box(lq, vec2(.0235, .0105)), sl = box(lq - vec2(.002, -.003), vec2(.0245, .0115));
    if (sl < 0.) k *= .55;
    if (le < 0.){
      k = le > -.0034 ? (lq.y > lq.x * .2 ? hex(230., 190., 112.) : hex(150., 110., 62.)) : hex(230., 218., 190.);
      if (le < -.0045 && abs(abs(lq.y) - .0026) < .0010 && lq.x < .014 * hash(vec2(id, 31. + sign(lq.y))) && noise(vec2(q.x * 260., id)) > .3) k = hex(128., 112., 108.);
    }
  }
  if (pull(kq - vec2(.75, -.95) * r, r * 1.08, ty) < 0.) k *= .46;
  float pd = pull(kq, r, ty);
  if (pd < 0.){
    float s = dot(kq, vec2(.62, -.78)) / r;
    if (ty > .5 && ty < 1.5) s = -kq.y / r * 1.2 + .1;
    if (ty > 1.5) s = s * .7 + .1;
    k = mix(hex(248., 214., 138.), hex(178., 130., 64.), smoothstep(-.6, .35, s));
    k = mix(k, hex(94., 64., 40.), smoothstep(.35, 1.0, s));
    if (ty < .5 && length(kq - vec2(-.32, .36) * r) < .30 * r) k = hex(255., 246., 214.);
  } else if (ty < .5 && pd < r * .30) k = mix(hex(150., 108., 60.), hex(86., 60., 42.), step(kq.y, kq.x));       /* its rosette */
  if (!card && h3 > .72 && sz.y > .085){                                                    /* a keyhole */
    vec2 h = kq - vec2(0., r * 2.6);
    if (length(h) < r * .52) k = hex(204., 160., 92.);
    if (length(h - vec2(0., r * .1)) < r * .20 || box(h + vec2(0., r * .15), vec2(r * .09, r * .2)) < 0.) k = hex(34., 28., 30.);
  }
  if (ov > .5){
    float u = (q.x - lo.x) / sz.x, h0 = hash(vec2(id, 12.)), a0 = .10 + .3 * h0, a1 = a0 + .45, dn = hi.y - q.y;
    if (u > a0 - .02 && u < a1 + .04){
      if (ov < 1.5){                                                                        /* a shawl */
        float fo = sin(q.x * 210. + id + 2. * sin(q.y * 30.)), len = sz.y * (.44 + .20 * noise(vec2(q.x * 30. + id, 3.)) + .10 * u);
        if (u > a0 && u < a1 && dn < len){
          k = mix(hex(112., 74., 76.), hex(192., 142., 130.), .5 + .5 * fo);
          if (abs(dn - len + .022) < .0045 || abs(dn - len + .034) < .002) k = mix(k, hex(236., 214., 178.), .75);
          if (dn > len - .008) k *= step(.4, fract(q.x * 190.)) * .5 + .55;
        } else if (dn < len + .008 && u > a0 + .02) k *= .55;
      } else {                                                                              /* sheets slipping out */
        for (int i = 0; i < 3; i++){
          float fi = float(i), t = (hash(vec2(id, fi + 40.)) - .5) * .5;
          vec2 c0 = vec2(lo.x + sz.x * (a0 + .08 + .14 * fi), hi.y), d = q - c0;
          d = vec2(d.x * cos(t) + d.y * sin(t), -d.x * sin(t) + d.y * cos(t));
          float pw = .024, pl = sz.y * (.34 + .3 * hash(vec2(id, fi + 50.)));
          if (box(d + vec2(-.003, pl * .5 + .004), vec2(pw, pl * .5 + .012)) < 0.) k *= .6;
          if (box(d + vec2(0., pl * .5), vec2(pw, pl * .5 + .012)) < 0.){
            k = mix(hex(236., 224., 196.), hex(206., 192., 166.), .5 * fi) * (.90 + .14 * smoothstep(-pw, pw, d.x));
            if (abs(fract(d.y * 105.) - .5) < .13 && abs(d.x) < pw * .72 && noise(vec2(d.x * 170., floor(d.y * 105.))) > .28) k *= .72;
          }
        }
      }
    }
  }
  return k;
}

/* what shows inside a pulled-out drawer, seen a little from above. up = height above its front, d = how far it is out */
vec3 inside(vec2 q, vec2 lo, vec2 hi, float id, float d, float ov){
  float ex = min(q.x - lo.x, hi.x - q.x), up = q.y - (hi.y - d), v = up / d;
  if (ex < .0034) return hex(38., 31., 34.);
  float wl = .0105 - .004 * v;
  if (ex < wl) return q.x < .5 * (lo.x + hi.x) ? hex(126., 94., 70.) : hex(208., 172., 122.) * (1.05 - .3 * v);
  vec3 c = mix(hex(58., 46., 46.), hex(24., 20., 26.), v);
  float t = hash(vec2(id, 61.));
  if (ov > .5 && ov < 1.5) t = .5;
  if (ov > 1.5) t = .1;
  if (t < .42){                                                                              /* files, their tabs staggered */
    float w = 48., s = floor(q.x * w + id * 3.), f = fract(q.x * w + id * 3.), h = hash(vec2(s, id));
    float top = d * (.42 + .50 * h) + .006 * step(fract(h * 7.), .4) * step(.2, f) * step(f, .75);
    if (up < top){
      vec3 p = h > .82 ? hex(146., 158., 134.) : h < .16 ? hex(190., 134., 122.) : h < .30 ? hex(140., 152., 170.) : mix(hex(236., 224., 198.), hex(196., 176., 142.), fract(h * 13.));
      c = p * (f < .18 ? 1.12 : f > .82 ? .62 : .94) * (up > top - .0035 ? 1.18 : .72 + .28 * up / top);
    }
  } else if (t < .74){                                                                       /* balls of wool, folded cloth */
    for (int i = 0; i < 5; i++){
      float fi = float(i), r = d * (.34 + .16 * hash(vec2(id, fi)));
      vec2 b = q - vec2(mix(lo.x + .024, hi.x - .024, (fi + .5) / 5. + .06 * (hash(vec2(fi, id)) - .5)), hi.y - d + r * (.72 + .5 * mod(fi, 2.)));
      float l = length(b);
      if (l < r){
        float h = hash(vec2(id + 3., fi));
        vec3 p = h < .3 ? hex(178., 112., 104.) : h < .55 ? hex(126., 142., 120.) : h < .8 ? hex(214., 190., 144.) : hex(114., 128., 156.);
        float an = fi * 1.7, st = sin((b.x * cos(an) + b.y * sin(an)) * 640. + 2.5 * sin((b.y * cos(an) - b.x * sin(an)) * 160.));
        c = p * (1.05 - .55 * smoothstep(-.6, .9, dot(b, vec2(.62, -.78)) / r)) * (.88 + .20 * st);
      }
    }
  } else {                                                                                   /* rolled plans */
    float w = 40., s = floor(q.x * w + id), f = fract(q.x * w + id) - .5, h = hash(vec2(s, id + 2.));
    float top = d * (.45 + .5 * h);
    if (up < top && abs(f) < .44) c = mix(hex(238., 224., 192.), hex(150., 126., 98.), smoothstep(-.25, .42, f)) * (up > top - .005 ? (abs(f) < .16 ? .45 : 1.1) : 1.);
  }
  return c * mix(1., .62, smoothstep(.55, 1., v));
}

/* a pigeonhole: a dark recess with jars, a tied stack of papers, scrolls end on, books, or old discs in a row */
vec3 hole(vec2 q, vec2 lo, vec2 hi, float id){
  vec2 sz = hi - lo;
  float e = min(min(q.x - lo.x, hi.x - q.x), min(q.y - lo.y, hi.y - q.y));
  if (e < .0055) return e < .0026 ? hex(38., 31., 34.) : (q.y - lo.y < .0055 ? hex(214., 176., 122.) : q.x - lo.x < .0055 ? hex(116., 88., 68.) : hex(150., 116., 84.));
  vec2 il = lo + .0055, isz = sz - .011, f = (q - il) / isz, a = q - il;
  vec3 k = mix(hex(26., 22., 28.), hex(84., 66., 60.), smoothstep(.85, .15, f.y) * smoothstep(.0, .5, f.x));
  float t = hash(vec2(id, 14.));
  if (t < .34){                                                                              /* jars */
    float n = max(2., floor(isz.x / .029)), j = floor(f.x * n), w = isz.x / n, x = (fract(f.x * n) - .5) * w, h = hash(vec2(j, id));
    float jh = isz.y * (.48 + .30 * h), bw = w * .40, nk = jh * .80;
    float hw = a.y < nk ? bw - .0015 * smoothstep(.004, .0, a.y) : bw * .72;
    if (a.y < jh && abs(x) < hw){
      float g = hash(vec2(j + 3., id)), u = x / hw;
      vec3 p = g < .3 ? hex(120., 146., 126.) : g < .52 ? hex(196., 138., 76.) : g < .74 ? hex(108., 126., 158.) : hex(206., 194., 168.);
      k = p * (1.08 - .5 * smoothstep(-.3, 1., u));
      if (a.y > jh * (.30 + .35 * g) && a.y < nk && g < .74) k = mix(k, hex(160., 164., 160.), .42);     /* half full */
      if (abs(u + .5) < .15 && a.y < nk * .9) k = mix(k, hex(255., 246., 220.), .75);
      if (a.y > nk) k = mix(hex(214., 176., 116.), hex(112., 84., 60.), smoothstep(-.4, .8, u));                /* cork */
      if (abs(a.y - jh * .34) < jh * .11 && abs(u) < .62 && h > .35) k = hex(226., 214., 186.) * (1. - .25 * step(.2, u));
    }
  } else if (t < .56){                                                                       /* papers tied with string */
    float s = floor(q.y * 210.), top = .42 + .40 * hash(vec2(id, 15.));
    if (f.y < top && f.x > .06 + .09 * hash(vec2(s, id)) && f.x < .94 - .11 * hash(vec2(s, id + 1.))){
      k = mix(hex(236., 226., 202.), hex(166., 148., 124.), hash(vec2(s, 3.))) * (.78 + .3 * f.y / top);
      if (abs(f.x - .5 - .02 * sin(f.y * 9.)) < .022) k = hex(150., 84., 72.);
    } else if (f.y >= top && f.y < top + .10 && abs(abs(f.x - .5) - .05) < .045) k = hex(150., 84., 72.);
  } else if (t < .74){                                                                       /* scrolls */
    float cs = clamp(isz.y * .46, .020, .034);
    vec2 g = a / cs; g.x += .5 * mod(floor(g.y), 2.);
    vec2 gf = fract(g) - .5; float d = length(gf);
    if (d < .46 && floor(g.y) < 2. && a.y < isz.y * .97)
      k = d < .19 ? hex(44., 34., 34.) : mix(hex(226., 204., 164.), hex(128., 102., 80.), smoothstep(-.3, .4, gf.x - gf.y)) * (abs(d - .31) < .04 ? .70 : 1.);
  } else if (t < .88){                                                                       /* discs, stood on edge and leaning */
    float r = isz.y * .43;
    for (int i = 0; i < 6; i++){
      vec2 b = a - vec2(r * .95 + float(i) * r * .46, r + .001);
      if (r * 1.45 + float(i) * r * .46 > isz.x) continue;
      float l = length(b * vec2(1.5, 1.)) / r;
      if (l < 1.){
        float an = atan(b.y, b.x * 1.5);
        k = l < .13 ? hex(40., 34., 38.) : l < .32 ? hex(190., 118., 84.) : mix(hex(76., 72., 84.), hex(206., 206., 214.), pow(abs(cos(an - 2.2)), 7.)) * (l > .93 ? 1.35 : .95 + .1 * sin(l * 60.));
      }
    }
  } else {                                                                                   /* books, the last one leaning */
    float w = .0135, s = floor(a.x / w), ff = fract(a.x / w), h = hash(vec2(s, id)), top = .58 + .34 * h;
    if (f.y < top && a.x < isz.x - .012){
      vec3 p = h < .25 ? hex(144., 74., 62.) : h < .5 ? hex(88., 108., 96.) : h < .7 ? hex(188., 148., 92.) : h < .86 ? hex(84., 98., 128.) : hex(204., 188., 154.);
      k = p * (ff < .25 ? 1.2 : ff > .8 ? .55 : .92);
      if (abs(f.y / top - .82) < .035 || abs(f.y / top - .2) < .03) k = hex(222., 182., 110.) * (ff > .8 ? .6 : 1.);
    }
  }
  return k * mix(1., .60, smoothstep(.60, 1., f.y));
}

/* the cat, sitting up and looking out at us, its tail laid out behind. One unit is its height */
float earOf(vec2 e){ return max(-e.y - .06, (abs(e.x) * .18 + e.y * .105 - .0189) / .2084); }
float cat(vec2 q){
  float d = (length((q - vec2(.03, .24)) / vec2(.235, .26)) - 1.) * .235;
  d = smin(d, (length((q - vec2(.05, .11)) / vec2(.275, .125)) - 1.) * .125, .06);
  d = smin(d, (length((q - vec2(.0, .45)) / vec2(.185, .22)) - 1.) * .185, .06);
  float h = (length((q - vec2(-.02, .665)) / vec2(.215, .170)) - 1.) * .17;
  h = min(h, min(earOf(vec2(q.x + .145 + .12 * (q.y - .78), q.y - .78)), earOf(vec2(q.x - .105 - .12 * (q.y - .78), q.y - .78))));
  d = smin(d, h, .07);
  float t = min(seg(q, vec2(.24, .06), vec2(.44, .05)), min(seg(q, vec2(.44, .05), vec2(.55, .10)), seg(q, vec2(.55, .10), vec2(.55, .21))));
  return min(d, t - .045);
}

/* the cleared compartment: a lit box, seen a little from above, with the window's panes lying across it */
vec3 hollow(vec2 q, vec2 lo, vec2 hi){
  float e = min(min(q.x - lo.x, hi.x - q.x), min(q.y - lo.y, hi.y - q.y));
  if (e < .004) return hex(38., 31., 34.);
  if (e < .012) return q.y - lo.y < .012 ? hex(246., 212., 154.) : (hi.x - q.x < .012 ? hex(206., 164., 112.) : hex(132., 100., 76.)) * (.9 + .2 * noise(q.yx * vec2(9., 200.)));
  vec2 ol = lo + .012, oh = hi - .012;
  float a = (q.x - ol.x) / .048, b = (oh.x - q.x) / .030, c = (q.y - ol.y) / .072, d = (oh.y - q.y) / .030, m = min(min(a, b), min(c, d));
  float n = noise(q * 45.), shx = ol.x + .118, shy = oh.y - .046;
  vec3 k;
  if (m >= 1.){                                                                              /* the back: five boards */
    float bd = (q.x - ol.x - .048) * 17.5, bi = floor(bd), bf = fract(bd);
    float lit = smoothstep(-.004, .008, q.x - shx + (n - .5) * .008) * smoothstep(-.004, .008, shy - q.y + (n - .5) * .008);
    vec2 g = q - vec2(shx, shy);
    lit *= smoothstep(.0030, .0062, abs(g.x - .046));                                         /* a glazing bar */
    vec3 w = wood(q.yx * vec2(1., .8), bi + 90., hex(232., 190., 130.));
    w = mix(w, hex(240., 212., 164.), .55 * step(box(q - vec2(ol.x + .108, ol.y + .118), vec2(.052, .050)), 0.));        /* paler where a box stood for years */
    if (bf < .05) w *= .55;
    if (bf > .05 && bf < .10) w *= 1.12;
    k = w * mix(vec3(.36, .34, .42), vec3(1.20, 1.10, .92), lit);
    k *= 1. - .30 * smoothstep(1.9, 1., c) * (1. - lit * .5);
  } else if (c <= m){                                                                        /* the floor */
    float x = (q.x - ol.x - .048 * c) / (oh.x - ol.x - .078 * c);
    float lit = smoothstep(0., .012, q.x - (ol.x + mix(.010, .118, c)) + (n - .5) * .008);
    float gx = q.x - ol.x - mix(.055, .164, c);
    lit *= smoothstep(.0030, .0062, abs(gx));
    vec3 w = wood(vec2(x * .3, q.y * .55), 71., hex(240., 204., 148.));
    if (abs(fract(c * 2.4 + .15) - .5) > .465) w *= .74;
    k = w * mix(vec3(.46, .44, .52), vec3(1.22, 1.13, .96), lit);
    k = mix(k, k * vec3(1.10, 1.06, .98), step(abs(x - .30), .12) * step(abs(c - .62), .24));
  } else if (d <= m) k = hex(38., 30., 34.) * (1. + .5 * (1. - d));
  else if (a <= m) k = wood(q.yx, 33., hex(92., 70., 64.));
  else k = wood(q.yx, 35., q.y < shy + .02 ? hex(238., 194., 132.) : hex(112., 86., 80.));
  /* the cat, and its shadow stretching away behind it */
  vec2 at = vec2(ol.x + .212, ol.y + .032); float s = .185;
  vec2 v = (q - at) / s;
  k *= mix(vec3(.46, .42, .48), vec3(1.), smoothstep(.10, .34, length((v - vec2(.34, .045)) * vec2(.62, 3.4))));
  float cd = cat(v);
  if (cd < 0.){
    vec2 gr = vec2(cat(v + vec2(.03, 0.)), cat(v + vec2(0., .03))) - cd;                      /* which way its outline faces */
    float rm = smoothstep(-.075, -.012, cd) * smoothstep(-.1, .9, dot(gr, vec2(-.62, .78)) / .03);
    k = mix(hex(46., 36., 38.), hex(86., 62., 54.), smoothstep(-.12, .0, cd)) * (.62 + .85 * noise(vec2(v.x * 62. + 5. * v.y * v.x, v.y * 24.)));   /* fur */
    k = mix(k, hex(232., 170., 108.), rm * .9);
    k = mix(hex(176., 142., 114.), k, smoothstep(.035, .085, length((v - vec2(-.01, .40)) * vec2(1.1, .60))));     /* a pale bib */
    vec2 ey = vec2(abs(v.x + .02) - .085, v.y - .665);
    k = mix(hex(222., 180., 100.), k, smoothstep(.016, .034, length(ey * vec2(.8, 1.25))));                    /* two eyes */
  }
  k *= 1. + .08 * sin(cd * s * 850.) * smoothstep(.0125, .006, abs(cd * s));                  /* its outline gone over with a small brush */
  return k;
}

/* the window light on the wall: a broad band crossed by glazing bars, leaves moving somewhere outside it, a fainter one below */
float shaft(vec2 p){
  float t = .7 * p.x + p.y + (noise(p * 9.) - .5) * .020;
  float L = smoothstep(.350, .395, t) * (1. - smoothstep(.965, 1.01, t));
  L *= smoothstep(.013, .026, abs(t - .815));
  L *= smoothstep(.006, .016, abs(p.x + .34 - .10 * (p.y - .8)));
  float lf = smoothstep(.28, .50, fbm3(p * vec2(13., 11.) + 3.)) + smoothstep(-.60, -.25, p.x) + .2;
  L *= min(lf, 1.);
  return max(L, .5 * smoothstep(-.32, -.27, t) * (1. - smoothstep(-.02, .04, t)) * smoothstep(.007, .02, abs(p.x + .55 - .1 * p.y)));
}

/* the ladder: 1 rail, 2 rung, 3 brass */
const float RAIL = .9505;
float railL(float y){ return mix(.475, .372, y); }
float railR(float y){ return mix(.645, .522, y); }
float rung(vec2 p){ return mod(p.y - .085 + (p.x - railL(p.y)) * .035, .113); }
float ladder(vec2 p){
  if (p.y < .022 || p.y > .985) return 0.;
  float xl = railL(p.y), xr = railR(p.y), d = min(abs(p.x - xl), abs(p.x - xr));
  if (d < .0165){ return p.y < .046 ? 3. : 1.; }
  if (p.y < .925 && p.x > xl && p.x < xr && rung(p) < .0215) return 2.;
  return 0.;
}
float hook(vec2 p){                                                                          /* its two hooks over the rail */
  vec2 a = p - vec2(railL(RAIL), RAIL), b = p - vec2(railR(RAIL), RAIL);
  float l = min(max(abs(length(a) - .0145) - .0032, -a.y - .004), max(abs(length(b) - .0145) - .0032, -b.y - .004));
  return min(l, min(box(a - vec2(.0145, -.012), vec2(.0032, .012)), box(b - vec2(.0145, -.012), vec2(.0032, .012))));
}
float cloth(vec2 p){                                                                         /* a duster hung over a rung */
  float x = p.x - .513, y = p.y - .5405 + .035 * (p.x - railL(p.y));
  float w = .034 + .10 * max(-y, 0.) * .35 + .003 * sin(y * 60.);
  return max(abs(x + y * .05) - w, max(y - .0245, -y - .098 - .005 * sin(x * 90. + 1.) - .22 * x));
}

/* the drawer that has been lifted out and stood on the floor, full of rolled plans */
bool crate(vec2 p, out vec3 k){
  vec2 lo = vec2(-.375, .016), hi = vec2(-.125, .108);
  k = vec3(0.);
  if (p.x > lo.x && p.x < hi.x && p.y > lo.y && p.y < hi.y){ k = front(p, lo, hi, 77., 0.) * 1.1; return true; }
  bool on = false;
  float v = (p.y - hi.y) / .036, in_ = .020 * v;
  if (v >= 0. && v < 1. && p.x > lo.x + in_ && p.x < hi.x - in_){
    float ex = min(p.x - lo.x - in_, hi.x - in_ - p.x);
    k = v > .86 ? hex(206., 168., 118.) : ex < .008 ? (p.x < -.25 ? hex(124., 94., 72.) : hex(196., 160., 114.)) : hex(40., 33., 36.);
    on = true;
  }
  for (int i = 0; i < 8; i++){
    float fi = float(i), h = hash(vec2(fi, 71.)), x0 = mix(lo.x + .030, hi.x - .030, (fi + .5) / 8.), y0 = hi.y + .006 + .014 * mod(fi * 3., 4.) / 4.;
    vec2 a = vec2(x0, y0), b = a + vec2((h - .5) * .075, .040 + .055 * hash(vec2(fi, 72.)));
    vec2 ax = normalize(b - a), r = p - a;
    float al = dot(r, ax), ac = dot(r, vec2(ax.y, -ax.x)), rd = .0078 + .004 * h;
    if (al > 0. && abs(ac) < rd && al < length(b - a) && p.y > hi.y){
      k = mix(hex(246., 230., 196.), hex(146., 120., 92.), smoothstep(-.4, 1., ac / rd));
      if (abs(al - .026) < .0028) k = h < .5 ? hex(160., 84., 72.) : hex(96., 112., 138.);                         /* a ribbon round each */
      on = true;
    }
    vec2 en = p - b; en = vec2(dot(en, vec2(ax.y, -ax.x)), dot(en, ax) * 2.2);
    if (length(en) < rd){ k = length(en) < rd * .42 ? hex(74., 58., 50.) : hex(250., 236., 206.); on = true; }
  }
  return on;
}

/* leaves hanging over the cornice, upper left. 0 none, else how lit */
float ivy(vec2 p){
  float on = 0.;
  if (p.x > -.45 || p.y < .60) return 0.;
  for (int i = 0; i < 3; i++){
    float fi = float(i), x0 = i == 0 ? -.690 : i == 1 ? -.625 : -.560, ln = i == 0 ? .30 : i == 1 ? .20 : .12;
    for (int j = 0; j < 9; j++){
      float t = (float(j) + .6) / 9., y = 1.0 - ln * 1.0 * t - .03, h = hash(vec2(fi + 2., float(j)));
      vec2 c = vec2(x0 + .014 * sin(t * 9. + fi * 2.) + (mod(float(j), 2.) - .5) * .026, y);
      float a = (mod(float(j), 2.) - .5) * 2.0 + (h - .5) * 1.2 - 1.57;
      vec2 q = p - c; q = vec2(q.x * cos(a) + q.y * sin(a), -q.x * sin(a) + q.y * cos(a)) / (.015 + .009 * h);
      float w = .62 * sqrt(max(1. - q.x * q.x, 0.)) * (1. - .35 * q.x);                      /* a pointed leaf */
      if (abs(q.x) < 1. && abs(q.y) < w) on = (abs(q.y) < .09 ? 1.35 : q.y > 0. ? 1.12 : .80) * (.8 + .4 * h);
    }
    float sx = x0 + .014 * sin((.97 - p.y) / ln * 9. + fi * 2.);
    if (on == 0. && abs(p.x - sx) < .0018 && p.y > .97 - ln) on = .5;
  }
  return on;
}

vec3 look(vec2 p){
  float L = shaft(p);
  vec3 alb, k; float own = 0., sun = 1.;
  if (crate(p, k)){ alb = k; L = max(L, .16); }
  else if (p.y < FLR){                                                                       /* the floor: wide boards running away from us */
    float z = 1. / (.34 - p.y), bx = p.x * z * 1.15 + 3.2, bi = floor(bx), bf = fract(bx);
    alb = wood(vec2(z * 1.6 + hash(vec2(bi, 4.)) * 9., bx * .42), bi, hex(146., 112., 86.)) * (.84 + .28 * hash(vec2(bi, 1.)));
    if (bf < .03) alb *= .42; else if (bf < .06) alb *= 1.2;
    alb *= mix(.42, 1., smoothstep(FLR, FLR - .030, p.y));
    vec2 s = p - vec2(-.055, .040); s.x += s.y * .9;                                         /* two sheets that got away */
    vec2 s2 = p - vec2(.235, .030); s2.x -= s2.y * 1.3;
    if (box(s - vec2(.004, -.004), vec2(.040, .015)) < 0. || box(s2 - vec2(.004, -.004), vec2(.034, .012)) < 0.) alb *= .5;
    if (box(s, vec2(.040, .015)) < 0.) alb = hex(226., 214., 188.) * (abs(fract(s.y * 130.) - .5) < .14 && abs(s.x) < .030 ? .78 : 1.);
    if (box(s2, vec2(.034, .012)) < 0.) alb = hex(214., 202., 178.);
    if (p.x > -.36 && p.x < -.055 - p.y * 1.1 && p.y < .080) alb *= .52;
    if (ladder(p + vec2(-.040, .012)) > 0.) alb *= .6;
  } else if (p.y < CB){                                                                      /* plinth */
    float y = p.y - FLR;
    alb = wood(p, 5., y > .021 ? hex(200., 156., 106.) : hex(104., 76., 60.)) * (y > .017 && y < .021 ? .5 : 1.);
  } else if (p.y > CT){                                                                      /* cornice: bead, dentils, the brass rail, a deep cove */
    float y = p.y - CT;
    alb = y < .006 ? hex(66., 48., 42.) : y < .014 ? hex(206., 162., 110.) : y < .030 ? (fract(p.x * 38.) < .58 ? hex(184., 142., 98.) * (fract(p.x * 38.) < .10 ? 1.2 : fract(p.x * 38.) > .48 ? .66 : 1.) : hex(62., 46., 42.)) : y < .060 ? hex(92., 68., 56.) : y < .072 ? hex(170., 128., 90.) : hex(74., 56., 50.);
    alb = wood(p, 8., alb);
    float ra = p.y - RAIL;
    if (abs(ra + .010) < .006) alb *= .5;
    if (abs(ra) < .0062) alb = mix(hex(120., 84., 46.), hex(255., 224., 150.), smoothstep(-.0055, .0028, ra)) * (ra > .0045 ? .8 : 1.);
    vec2 br = vec2(abs(fract(p.x * 2.6 + .32) - .5) / 2.6, ra);
    if (box(br, vec2(.0065, .012)) < 0.) alb = ra > 0. ? hex(236., 194., 116.) : hex(134., 96., 54.);
  } else {
    vec2 w = wob(p);
    cellAt(w);
    vec2 lo = cLo, hi = cHi; float id = cId, kd = cK, d = cD, ov = cO, fid = id; bool cov = false;
    for (int i = 0; i < 4; i++){
      cellAt(w + vec2(0., .018 + .018 * float(i)));
      if (!cov && cK == 1. && cId != id && w.y > cLo.y - cD){
        cov = true; fid = cId;
        alb = front(w + vec2(0., cD), cLo, cHi, cId, cO) * 1.12;
      }
    }
    if (!cov){
      if (kd == 3.){ alb = hollow(w, lo, hi); own = 1.; }
      else if (kd == 2.){ alb = hole(w, lo, hi, id); sun = .6; }
      else if (kd == 1.){ if (w.y < hi.y - d) alb = front(w + vec2(0., d), lo, hi, id, ov) * 1.12; else { alb = inside(w, lo, hi, id, d, ov); sun = .8; } }
      else alb = front(w, lo, hi, id, 0.);
    }
    float sh = 0.;                                                                           /* what stands open keeps the light off what is under it */
    for (int i = 0; i < 4; i++){
      float t = .04 + .04 * float(i);
      cellAt(w + vec2(-.5 * t, t));
      if (cK == 1. && cId != fid){
        float dy = cLo.y - cD - w.y;
        if (dy > 0. && w.x > cLo.x + dy * .55 && w.x < cHi.x + dy * .55) sh = max(sh, 1. - smoothstep(cD * 1.2, cD * 1.7, dy));
      }
    }
    sh = max(sh, .8 * smoothstep(CT - .034, CT - .010, p.y + .004 * noise(vec2(p.x * 30., 1.))));                          /* the cornice's own shade */
    L *= 1. - sh; alb *= 1. - .34 * sh;
    if (own < .5 && (ladder(p + vec2(-.045, .040)) > 0. || cloth(p + vec2(-.045, .040)) < 0.)){ L *= .10; alb *= .86; }
    if (own < .5 && ivy(p + vec2(-.018, .022)) > 0.){ L *= .25; alb *= .85; }
  }
  float wm = smoothstep(.15, .55, .7 * p.x + p.y) * smoothstep(1.25, .85, .7 * p.x + p.y);                                /* light thrown back into the shade beside the band */
  vec3 dim = mix(vec3(.46, .49, .60), vec3(.60, .56, .56), wm);
  vec3 c = own > .5 ? alb : alb * mix(dim, vec3(1.78, 1.54, 1.14), L * sun);
  float iv = ivy(p);
  if (iv > 0.) c = mix(hex(58., 76., 58.), hex(112., 124., 84.), iv - .5) * iv * mix(vec3(.60, .66, .74), vec3(1.30, 1.18, .90), shaft(p));

  float LL = shaft(p), ld = ladder(p);
  vec3 lit = mix(vec3(.56, .57, .66), vec3(1.60, 1.40, 1.06), LL);
  if (ld > 0.){
    float xl = railL(p.y), xr = railR(p.y), s = abs(p.x - xl) < .0165 ? p.x - xl : p.x - xr;
    if (ld == 2.){
      float r = rung(p) / .0215;
      k = wood(p, 12., hex(206., 166., 112.)) * mix(.42, 1.16, smoothstep(.0, .75, r)) * (r > .9 ? .85 : 1.);
      if (p.x < xl + .024) k *= .55;                                                         /* in the shade of the rail */
      if (abs(p.x - mix(xl, xr, .5)) < .042) k *= 1.10;                                       /* worn pale by feet */
    } else {
      k = ld == 3. ? hex(212., 164., 92.) : wood(p.yx, s == p.x - xl ? 14. : 15., hex(200., 158., 106.));
      k *= s < -.0125 ? 1.25 : s < .0075 ? 1.02 : .50;
      if (ld == 1. && s < .0075 && length(vec2(s + .003, mod(rung(vec2(xl, p.y)) + .046, .113) - .0565)) < .0034) k *= .45;   /* pegs */
    }
    k *= ld == 2. ? .86 + .28 * noise(vec2(p.x * 22., p.y * 230.)) : .86 + .28 * noise(vec2(s * 230., p.y * 22.));
    c = k * lit;
  }
  if (hook(p) < 0.) c = hex(226., 180., 104.) * lit;
  float cl = cloth(p);
  if (cl < 0.){
    float fo = sin((p.x - .513) * 120. + (p.y - .54) * 9.);
    k = mix(hex(104., 72., 76.), hex(186., 138., 126.), .5 + .5 * fo);
    float y = p.y - .5405 + .035 * (p.x - railL(p.y));
    if (abs(y + .070) < .0045 || abs(y + .084) < .0022) k = mix(k, hex(236., 216., 182.), .7);
    if (y > .010) k *= 1.15;
    c = k * lit;
  }
  if (p.y < .030 && (length(p - vec2(railL(.02), .018)) < .0135 || length(p - vec2(railR(.02), .018)) < .0135)){             /* wheels */
    vec2 a = p - vec2(p.x < .56 ? railL(.02) : railR(.02), .018);
    c = (length(a) < .005 ? hex(236., 192., 112.) : hex(60., 48., 48.)) * lit;
  }
  return c;
}

vec3 motif(vec2 p){
  /* edges a few pixels soft on purpose: the smallest brush goes only where it finds a slope, and follows it */
  vec3 c = look(p + vec2(-.0011, -.0025)) + look(p + vec2(.0025, -.0011)) + look(p + vec2(.0011, .0025)) + look(p + vec2(-.0025, .0011));
  c *= .25;
  /* fine lines drawn along the ladder's edges, so that they stay straight */
  float ld = min(min(abs(abs(p.x - railL(p.y)) - .0165), abs(abs(p.x - railR(p.y)) - .0165)), p.x > railL(p.y) && p.x < railR(p.y) && p.y < .925 ? min(rung(p), abs(rung(p) - .0215)) : 1.);
  if (p.y < .985) c *= 1. + .075 * sin(ld * 850. + .8) * smoothstep(.0125, .006, ld);
  /* the air: haze along the band, dust turning in it */
  float t = .7 * p.x + p.y, a = smoothstep(.28, .55, t) * (1. - smoothstep(.85, 1.08, t));
  float st = .6 + .4 * noise(vec2(t * 26., (p.x - .7 * p.y) * 1.3));
  c += vec3(.050, .039, .022) * a * st;
  for (int i = 0; i < 2; i++){
    vec2 g = p * (i == 0 ? 15. : 26.) + float(i) * 5.7, id = floor(g), o = (vec2(hash(id + 2.2), hash(id + 6.1)) - .5) * .7;
    float h = hash(id + 9.4), r = length(fract(g) - .5 - o) / (i == 0 ? 15. : 26.);
    if (h > .52) c += vec3(1., .86, .58) * a * (.20 + .45 * (h - .52)) * exp(-r * r / (i == 0 ? 1.1e-5 : 5e-6));
  }
  c = mix(c, 1.02 - .98 * exp(-c * 1.65), smoothstep(.60, 1.25, lum(c)) * .85);                       /* hold the lights back from white */
  return c;
}

float dir(vec2 p){
  if (p.y < FLR) return p.x > -.375 && p.x < -.125 ? 0. : 1.5708 + p.x * 1.1 + (noise(p * 4.) - .5) * .2;
  if (cloth(p) < 0.) return 1.5;
  float l = ladder(p);
  if (l == 1.) return 1.68;
  if (l == 2.) return -.03;
  if (p.y < CB || p.y > CT) return 0.;
  vec2 w = wob(p);
  cellAt(w);
  vec2 sz = cHi - cLo;
  float a = sz.y > sz.x * 1.15 ? 1.5708 : 0.;
  if (cK == 2.) a = 1.5708;
  if (cK == 3.) a = w.y < cLo.y + .08 ? 0. : 1.5708;
  return a + (noise(p * 6.) - .5) * .3;
}
`;
