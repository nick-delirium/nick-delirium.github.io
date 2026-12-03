/* Disk Check: an old apothecary's wall of drawers, every one a different size, packed edge to edge like a treemap
   you could open. Plan: the cabinet fills the frame, floor at the bottom, cornice at the top. A shaft of warm
   window light falls from the upper left down to the right; the rest is cool shadow. Honey and walnut woods with
   sage, slate and rose painted fronts, brass pulls. A few drawers stand open and throw shadows, two spill cloth
   and papers, a ladder leans on the right. The eye lands on the one big compartment that has been cleared out:
   empty, sunlit, its dark ceiling against its bright back wall. */
(window.PLATES = window.PLATES || {}).diskcheck = `
const float FLR = .075, CB = .105, CT = .925;
vec2 cLo, cHi; float cId, cK, cD, cO;      /* the cell found: corners, id, kind (0 shut, 1 open, 2 pigeonhole, 3 the empty one), how far out, overflowing */

vec2 wob(vec2 p){ return p + (vec2(noise(p * 5.), noise(p * 5. + 7.3)) - .5) * .009; }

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
  if (fx > 1.5){ cK = 1.; cD = .055; cO = fx - 1.; }
  else if (fx > .5) cK = 3.;
  else if (tiny > .5){ if (k < .07) cK = 2.; }
  else if (a < .035 && sz.y > .05 && sz.y < .2){
    if (k < .15){ cK = 1.; cD = .03 + .025 * hash(vec2(id, 1.1)); cO = floor(3. * hash(vec2(id, 7.9))); }
    else if (k < .32 && a < .016) cK = 2.;
  }
  cLo = lo; cHi = hi; cId = id;
}

vec3 paintOf(float id, vec2 q, vec2 sz){
  float k = hash(vec2(id, 8.8));
  vec3 c = k < .15 ? hex(164., 124., 88.) : k < .42 ? hex(192., 156., 102.) : k < .57 ? hex(124., 140., 116.) : k < .67 ? hex(110., 126., 148.)
         : k < .76 ? hex(172., 122., 114.) : k < .90 ? hex(206., 192., 160.) : hex(132., 100., 80.);
  vec2 gq = sz.y > sz.x * 1.15 ? q.yx : q;
  return c * (.88 + .22 * noise(vec2(gq.x * 5. + id, gq.y * 90.)));
}

/* a drawer front: joint, bevel, sometimes a panel, a label holder, a brass pull, sometimes cloth or papers hanging over it */
vec3 front(vec2 q, vec2 lo, vec2 hi, float id, float ov){
  vec2 sz = hi - lo, c = .5 * (lo + hi);
  float ex = min(q.x - lo.x, hi.x - q.x), ey = min(q.y - lo.y, hi.y - q.y), e = min(ex, ey);
  float sm = min(sz.x, sz.y), g = .0035;
  if (e < g) return hex(46., 38., 40.);
  vec3 k = paintOf(id, q, sz);
  float b = clamp(sm * .09, .004, .009);
  float up = ey < ex ? (q.y > c.y ? 1.26 : .66) : (q.x < c.x ? 1.12 : .74);
  if (e < g + b) k *= up;
  else if (sm > .13){
    if (e > .034 && e < .042) k *= 1.9 - up;
    else if (e >= .042) k *= .93;
  }
  float r = clamp(sm * .13, .0065, .013);
  vec2 kq = q - c;
  if (sz.x > .24) kq.x = abs(kq.x) - sz.x * .26;
  if (hash(vec2(id, 3.3)) < .5 && sz.y > .075 && sz.x > .09){
    vec2 lq = abs(kq - vec2(0., r * 1.5 + .012)) - vec2(.024, .0095);
    kq.y += r * 1.3;
    float le = max(lq.x, lq.y);
    if (le < 0.) k = le > -.0032 ? hex(196., 158., 88.) : hex(228., 216., 190.);
  }
  if (length(kq - vec2(.7, -.9) * r) < r * 1.15) k *= .52;
  if (length(kq) < r) k = mix(hex(252., 232., 170.), hex(170., 130., 66.), smoothstep(-.6 * r, .7 * r, dot(kq, vec2(.7, -.7))));
  if (ov > .5){
    float u = (q.x - lo.x) / sz.x, h0 = hash(vec2(id, 12.));
    float a0 = .10 + .3 * h0, a1 = a0 + .45;
    if (u > a0 && u < a1){
      if (ov < 1.5){
        float len = sz.y * (.38 + .3 * noise(vec2(q.x * 30. + id, 3.))) * smoothstep(a0, a0 + .05, u) * (1. - .4 * smoothstep(a1 - .2, a1, u));
        if (hi.y - q.y < len) k = hex(210., 150., 144.) * (.72 + .5 * noise(vec2(q.x * 110. + id, q.y * 7.)));
      } else {
        float s = floor(q.x * 42. + id);
        float len = sz.y * (.15 + .5 * hash(vec2(s, id)));
        if (hi.y - q.y < len) k = mix(hex(240., 230., 208.), hex(204., 192., 168.), hash(vec2(s, 2.)));
      }
    }
  }
  return k;
}

/* what shows inside a pulled-out drawer, seen a little from above */
vec3 inside(vec2 q, vec2 lo, vec2 hi, float id, float d, float ov){
  float ex = min(q.x - lo.x, hi.x - q.x);
  if (ex < .0035) return hex(46., 38., 40.);
  if (ex < .014) return hex(190., 158., 116.);
  float s = floor(q.x * 38. + id * 3.), hs = hash(vec2(s, id));
  float hgt = d * (.2 + .8 * hs) * mix(.6, 1.1, ov);
  if (q.y - (hi.y - d) < hgt) return hs > .8 ? hex(152., 164., 142.) : hs < .15 ? hex(196., 142., 134.) : mix(hex(240., 230., 208.), hex(200., 188., 162.), hash(vec2(s, 2.)));
  return hex(50., 42., 46.);
}

/* a pigeonhole: a dark recess with jars, a stack of papers or rolled sheets end on */
vec3 hole(vec2 q, vec2 lo, vec2 hi, float id){
  vec2 sz = hi - lo;
  float e = min(min(q.x - lo.x, hi.x - q.x), min(q.y - lo.y, hi.y - q.y));
  if (e < .005) return e < .0025 ? hex(46., 38., 40.) : (q.y - lo.y < .005 ? hex(204., 170., 120.) : hex(136., 106., 80.));
  vec2 il = lo + .005, isz = sz - .01, f = (q - il) / isz;
  vec3 k = mix(hex(40., 34., 40.), hex(92., 76., 72.), smoothstep(.75, .2, f.y) * smoothstep(.05, .5, f.x));
  float t = hash(vec2(id, 14.));
  if (t < .4){
    float n = max(2., floor(isz.x / .028)), j = floor(f.x * n), jf = fract(f.x * n);
    float jh = .45 + .35 * hash(vec2(j, id));
    if (jf > .14 && jf < .86 && f.y < jh){
      float jk = hash(vec2(j + 3., id));
      k = jk < .3 ? hex(150., 168., 150.) : jk < .55 ? hex(198., 150., 96.) : jk < .8 ? hex(128., 144., 170.) : hex(216., 204., 180.);
      k *= jf < .36 ? 1.25 : jf > .68 ? .7 : 1.;
      if (f.y > jh - .09 / max(isz.y * 12., .5)) k = hex(226., 212., 184.);
    }
  } else if (t < .72){
    float s = floor(q.y * 150.), top = .3 + .5 * hash(vec2(id, 15.));
    if (f.y < top && f.x > .06 + .1 * hash(vec2(s, id)) && f.x < .94 - .14 * hash(vec2(s, id + 1.)))
      k = mix(hex(238., 228., 206.), hex(186., 172., 150.), hash(vec2(s, 3.)));
  } else {
    float cs = min(isz.y * .46, .03);
    vec2 g = (q - il) / cs; g.x += .5 * mod(floor(g.y), 2.);
    vec2 gf = fract(g) - .5;
    if (floor(g.y) < 2. && q.y - il.y < isz.y * .95){
      float d = length(gf);
      if (d < .46) k = d < .14 ? hex(70., 58., 56.) : mix(hex(240., 228., 204.), hex(190., 174., 148.), smoothstep(-.3, .4, gf.x - gf.y));
    }
  }
  return k;
}

/* the cleared compartment: a lit box, seen a little from above */
vec3 hollow(vec2 q, vec2 lo, vec2 hi){
  float e = min(min(q.x - lo.x, hi.x - q.x), min(q.y - lo.y, hi.y - q.y));
  if (e < .004) return hex(46., 38., 40.);
  if (e < .011) return q.y - lo.y < .011 ? hex(240., 208., 152.) : (hi.x - q.x < .011 ? hex(206., 168., 116.) : hex(140., 108., 82.));
  vec2 ol = lo + .011, oh = hi - .011;
  float a = (q.x - ol.x) / .05, b = (oh.x - q.x) / .032, c = (q.y - ol.y) / .07, d = (oh.y - q.y) / .03;
  float m = min(min(a, b), min(c, d)), n = noise(q * 45.);
  float shx = ol.x + .135, shy = oh.y - .095;
  if (m >= 1.){
    float lit = smoothstep(0., .012, q.x - shx + (n - .5) * .012) * smoothstep(0., .012, shy - q.y + (n - .5) * .012);
    return mix(hex(86., 66., 66.), hex(246., 216., 158.), lit) * (.95 + .07 * step(.5, fract(q.x * 13.)));
  }
  if (c <= m) return mix(hex(118., 96., 92.), hex(252., 232., 186.), smoothstep(0., .014, q.x - (ol.x + mix(.04, .135, c)) + (n - .5) * .01));
  if (d <= m) return hex(40., 32., 36.);
  if (a <= m) return hex(72., 56., 56.);
  return q.y < shy ? hex(226., 188., 132.) : hex(112., 90., 88.);
}

float shaft(vec2 p){
  float t = .7 * p.x + p.y + (noise(p * 9.) - .5) * .025;
  float L = smoothstep(.36, .40, t) * (1. - smoothstep(.96, 1., t));
  L *= smoothstep(.016, .028, abs(t - .815));
  return max(L, .5 * smoothstep(-.30, -.26, t) * (1. - smoothstep(-.02, .03, t)));     /* a second, fainter window lower down */                 /* the window's glazing bar */
}

float ladder(vec2 p){
  if (p.y < .03) return 0.;
  float xl = mix(.47, .365, p.y), xr = mix(.655, .525, p.y);
  if (abs(p.x - xl) < .02 || abs(p.x - xr) < .02) return 1.;
  if (p.x > xl && p.x < xr && mod(p.y - .10 + (p.x - xl) * .04, .118) < .03) return 2.;
  return 0.;
}

vec3 motif(vec2 p){
  float L = shaft(p);
  vec3 alb; float own = 0.;
  vec2 bl = vec2(-.36, .014), bh = vec2(-.12, .118);                 /* a drawer taken out and left on the floor, full */
  float bs = floor(p.x * 40.);
  if (p.x > bl.x && p.x < bh.x && p.y > bl.y && p.y < bh.y + .012 + .04 * hash(vec2(bs, 5.))){
    if (p.y < bh.y) alb = front(p, bl, bh, 77., 0.) * 1.1;
    else alb = hash(vec2(bs, 6.)) > .8 ? hex(196., 142., 134.) : mix(hex(240., 230., 208.), hex(196., 184., 160.), hash(vec2(bs, 2.)));
    L = max(L, .12);
  } else if (p.y < FLR){
    alb = hex(150., 122., 100.) * (.85 + .25 * noise(vec2(p.x * 3., p.y * 70.)));
    alb *= mix(.55, 1., smoothstep(FLR, FLR - .03, p.y));
    if (mod(p.x * (1.4 - p.y * 3.) + 3., .21) < .008) alb *= .6;
    if (p.x > bl.x + .03 && p.x < bh.x + .07 - p.y) alb *= .6;
  } else if (p.y < CB){
    alb = p.y > CB - .008 ? hex(190., 154., 110.) : hex(104., 78., 62.);
  } else if (p.y > CT){
    float y = p.y - CT;
    alb = y < .012 ? hex(84., 62., 52.) : y < .03 ? hex(176., 140., 100.) : y < .05 ? hex(120., 90., 70.) : hex(64., 52., 52.);
  } else {
    vec2 w = wob(p);
    cellAt(w);
    vec2 lo = cLo, hi = cHi; float id = cId, kd = cK, d = cD, ov = cO;
    float fid = id; bool cov = false;
    for (int i = 0; i < 3; i++){
      cellAt(w + vec2(0., .022 + .022 * float(i)));
      if (!cov && cK == 1. && cId != id && w.y > cLo.y - cD){
        cov = true; fid = cId;
        alb = front(w + vec2(0., cD), cLo, cHi, cId, cO) * 1.14;
      }
    }
    if (!cov){
      if (kd == 3.){ alb = hollow(w, lo, hi); own = 1.; }
      else if (kd == 2.) alb = hole(w, lo, hi, id);
      else if (kd == 1.) alb = w.y < hi.y - d ? front(w + vec2(0., d), lo, hi, id, ov) * 1.14 : inside(w, lo, hi, id, d, ov);
      else alb = front(w, lo, hi, id, 0.);
    }
    float sh = 0.;
    for (int i = 0; i < 4; i++){
      float t = .04 + .04 * float(i);
      cellAt(w + vec2(-.5 * t, t));
      if (cK == 1. && cId != fid){
        float dy = cLo.y - cD - w.y;
        if (dy > 0. && w.x > cLo.x + dy * .55 && w.x < cHi.x + dy * .55) sh = max(sh, 1. - smoothstep(cD * 1.3, cD * 1.7, dy));
      }
    }
    L *= 1. - sh; alb *= 1. - .25 * sh;
    if (own < .5 && ladder(p + vec2(-.045, .04)) > 0.) L *= .12;
  }
  vec3 c = own > .5 ? alb * mix(.7, 1., L) : alb * mix(vec3(.64, .67, .76), vec3(1.48, 1.32, 1.06), L);
  float ld = ladder(p);
  if (ld > 0.){
    float LL = shaft(p);
    vec3 k = hex(198., 166., 118.) * (.9 + .2 * noise(vec2(p.x * 60., p.y * 6.)));
    if (ld == 1.){
      float xl = mix(.47, .365, p.y), xr = mix(.655, .525, p.y);
      float s = abs(p.x - xl) < .02 ? p.x - xl : p.x - xr;
      k *= s < .009 ? 1.12 : .6;
    } else k *= mod(p.y - .10 + (p.x - mix(.47, .365, p.y)) * .04, .118) > .009 ? 1.08 : .55;
    c = k * mix(vec3(.74, .76, .84), vec3(1.36, 1.24, 1.02), LL);
  }
  return c;
}

float dir(vec2 p){
  if (p.y < FLR) return (noise(p * 4.) - .5) * .2;
  if (ladder(p) == 1.) return 1.68;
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
