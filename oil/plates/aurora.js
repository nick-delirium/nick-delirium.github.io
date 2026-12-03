/* Aurora: light through glass. A table at dusk against a wall that is itself a slow evening gradient (teal, violet,
   rose, apricot). Low window light comes from the right; a prism throws a fan of colour across the table and up the
   wall behind a carafe of water, which shows it flipped. A tumbler and a glass stopper keep it company.
   Table edge at .34. Eye lands where the bright fan meets the carafe's dark left shoulder. */
(window.PLATES = window.PLATES || {}).aurora = `
const float TL = .34;
const vec2 FO = vec2(.20, -.02);
float el(vec2 p, vec2 c, vec2 r){ return 1. - smoothstep(.65, 1., length((p - c) / r)); }
const vec2 SD = vec2(-.965, .26);
float eg(vec2 p, vec2 a, vec2 b){ vec2 e = b - a; return ((p.x - a.x) * e.y - (p.y - a.y) * e.x) / length(e); }
float crR(float y){
  float k = 1. - smoothstep(.17, .25, y);
  float r = .13 * (1. - .22 * k * k);
  r = mix(r, .034, smoothstep(.45, .61, y));
  return r + .012 * smoothstep(.755, .77, y);
}
vec3 wallc(vec2 p){
  float g = clamp(.5 + .42 * p.x - .55 * (p.y - .62) + .24 * (fbm3(p * 1.6 + 2.) - .44), 0., 1.);
  vec3 c = mix(hex(58., 80., 92.), hex(110., 100., 146.), smoothstep(0., .36, g));
  c = mix(c, hex(178., 126., 138.), smoothstep(.36, .68, g));
  return mix(c, hex(224., 176., 138.), smoothstep(.68, 1., g));
}
vec3 tablec(vec2 p){
  vec3 c = mix(hex(98., 90., 116.), hex(172., 146., 136.), smoothstep(-.7, .6, p.x));
  c = mix(c, wallc(vec2(p.x, 2. * TL - p.y)), .16);
  c *= .92 + .16 * noise(vec2(p.x * 2.5, p.y * 45.));
  return c * (.80 + .20 * smoothstep(0., .3, p.y));
}
/* the fan of colour from the prism: rgb = colour, a = strength */
vec4 fan(vec2 p){
  vec2 w = p; if (p.y < TL) w.y = TL - (TL - p.y) * 2.;
  vec2 d = w - FO; float dist = length(d);
  if (d.x > .02 || d.y < .0) return vec4(0.);
  float u = (atan(d.y, -d.x) - 1.0) / .145 + (noise(w * 12.) - .5) * .16;
  float m = (1. - smoothstep(.82, 1.05, abs(u))) * smoothstep(.03, .09, dist);
  if (m <= 0.) return vec4(0.);
  float k = (u * .5 + .5) * 5.;
  vec3 c = hex(156., 138., 200.);
  c = mix(c, hex(150., 198., 166.), smoothstep(.85, 1.15, k));
  c = mix(c, hex(246., 230., 176.), smoothstep(1.85, 2.15, k));
  c = mix(c, hex(244., 190., 142.), smoothstep(2.85, 3.15, k));
  c = mix(c, hex(222., 150., 156.), smoothstep(3.85, 4.15, k));
  c = mix(hex(250., 238., 214.), c, smoothstep(.05, .24, dist));
  return vec4(c, m * (.88 - .25 * smoothstep(.3, 1.2, dist)) * (p.y < TL ? 1.05 : 1.));
}
/* shadow of a round thing standing at b: x = density, y = caustic */
vec2 rsh(vec2 p, vec2 b, float len, float w, float c0, float c1){
  vec2 d = p - b;
  float t = dot(d, SD) / len, n = dot(d, vec2(SD.y, -SD.x));
  if (t < -.06 || t > 1.06) return vec2(0.);
  float a = abs(n) / w;
  float m = (1. - smoothstep(.8, 1.1, a)) * smoothstep(-.04, .04, t) * (1. - smoothstep(.95, 1.04, t));
  float ca = exp(-n * n / (w * w * .11)) * smoothstep(c0, c0 + .08, t) * (1. - smoothstep(c1 - .1, c1, t));
  return vec2(m * (.42 + .25 * smoothstep(.45, .95, a)), m * ca);
}
/* everything but the glass: wall, window light, table, shadows, the fan */
vec3 scene0(vec2 p){
  vec3 c;
  if (p.y >= TL + (noise(vec2(p.x * 20., 1.)) - .5) * .005){
    c = wallc(p);
    float nb = (noise(p * 30.) - .5) * .014;
    float yb = .56 - .30 * (.60 - p.x);
    float inP = smoothstep(.06, .08, p.x + nb) * (1. - smoothstep(.61, .63, p.x + nb)) * smoothstep(yb, yb + .02, p.y + nb);
    float bars = max(1. - smoothstep(.013, .021, abs(p.x - .34 + nb)), 1. - smoothstep(.013, .021, abs(p.y - yb - .25 + nb)));
    c = mix(c, hex(250., 218., 174.), .34 * inP * (1. - bars));
    /* light shaken off the water onto the wall: a loose bright-rimmed pool */
    float v = length((p - vec2(-.44, .60)) * vec2(1., 1.5)) + .07 * (noise(p * 9.) - .5);
    if (v < .12) c = mix(c, hex(234., 198., 178.), .16 * (1. - smoothstep(.05, .075, v)) + .27 * (1. - smoothstep(.006, .018, abs(v - .068))));
    c *= 1. - .14 * (1. - smoothstep(TL, TL + .06, p.y));
  } else {
    c = tablec(p);
    float nb = (noise(p * 14.) - .5) * .05, ex = p.x + (TL - p.y) * .6 + nb;
    c = mix(c, hex(240., 204., 164.), .46 * smoothstep(.05, .13, ex) * smoothstep(.012, .03, abs(ex - .36)));
    vec2 s = vec2(0.);
    if (p.x < .0){
      float t = dot(p - vec2(-.08, .195), SD) / .40;
      s = rsh(p, vec2(-.08, .195), .40, crR(.17 + t * .61) * .45, .36, .74);
      vec2 s2 = rsh(p, vec2(-.47, .118), .19, .034, .30, .80);
      s = vec2(max(s.x, s2.x), max(s.y, s2.y));
    } else {
      float q = -max(max(eg(p, vec2(.23, .10), vec2(.35, .155)), eg(p, vec2(.35, .155), vec2(.22, .20))),
                     max(eg(p, vec2(.22, .20), vec2(.09, .14)), eg(p, vec2(.09, .14), vec2(.23, .10))));
      s.x = .66 * smoothstep(-.004, .008, q);
      s.y = el(p, vec2(.205, .158), vec2(.05, .012));
    }
    vec2 e = (p - vec2(.03, .05)) / vec2(.075, .021);
    float es = 1. - smoothstep(.7, 1.1, dot(e, e));
    s.x = max(s.x, .55 * es);
    e = (p - vec2(.012, .05)) / vec2(.026, .009);
    s.y = max(s.y, 1. - smoothstep(.5, 1.1, dot(e, e)));
    c = mix(c, c * vec3(.46, .47, .64), s.x);
    c = mix(c, hex(252., 230., 190.), s.y * .85);
  }
  vec4 f = fan(p);
  return mix(c, f.rgb, f.a);
}
vec3 carafeC(vec2 p, float s, float r, float yb){
  float a = abs(s), se = sqrt(max(1. - s * s, 0.));
  float yf = .43 - .02 * se, ys = .43 + .02 * se;
  vec3 c;
  if (p.y < yf){
    c = scene0(vec2(-.08 - s * r * 1.15, p.y + .015 * se)) * vec3(.90, .95, .97) + vec3(.03, .04, .055);
    c = mix(c, hex(232., 222., 214.), .5 * (1. - smoothstep(0., .012, yf - p.y)));        /* light under the surface */
    if (p.y < yb + .034){
      c = mix(c, hex(230., 212., 196.), .38);
      c = mix(c, hex(50., 50., 74.), .6 * (1. - smoothstep(.003, .008, abs(p.y - yb - .032))));
    }
  } else if (p.y < ys){
    c = mix(scene0(vec2(p.x, p.y + .03)), hex(204., 204., 218.), .5);
    c = mix(c, hex(50., 52., 76.), .65 * (1. - smoothstep(0., .008, p.y - yf)));
  } else {
    c = scene0(vec2(p.x - s * a * r * .3, p.y)) * .94 + .025;
  }
  float e = smoothstep(mix(.40, .70, smoothstep(.04, .12, r)), .98, a);
  c = mix(c, hex(42., 44., 66.), e * (s < 0. ? .9 : .62));
  /* the window in the glass: a tall light cut by its bar */
  float h = max(el(p, vec2(-.012, .372), vec2(.012, .03)), el(p, vec2(-.012, .272), vec2(.012, .046)));
  h = max(h, max(el(p, vec2(-.032, .505), vec2(.013, .03)), el(p, vec2(-.068, .685), vec2(.008, .045))));
  c = mix(c, hex(252., 240., 214.), h * .92);
  c = mix(c, hex(168., 170., 204.), .5 * step(-.68, s) * step(s, -.58) * step(.23, p.y) * step(p.y, .50));
  c = mix(c, hex(226., 218., 214.), .4 * step(.757, p.y));
  c = mix(c, hex(250., 238., 216.), .6 * step(.771, p.y) * step(-.2, s));
  return c;
}
vec3 tumblerC(vec2 p, float s, float r, float yb){
  float a = abs(s), se = sqrt(max(1. - s * s, 0.));
  float yf = .19 - .012 * se, ys = .19 + .012 * se;
  vec3 c;
  if (p.y < yf){
    c = scene0(vec2(-.47 - s * r * 1.1, p.y + .01 * se)) * vec3(.84, .9, .93) + vec3(.02, .03, .04);
    if (p.y < yb + .03){
      c = mix(c, hex(226., 210., 200.), .42);
      c = mix(c, hex(50., 50., 74.), .6 * (1. - smoothstep(.003, .007, abs(p.y - yb - .028))));
    }
  } else if (p.y < ys){
    c = mix(scene0(vec2(p.x, p.y + .02)), hex(204., 204., 218.), .5);
    c = mix(c, hex(50., 52., 76.), .6 * (1. - smoothstep(0., .006, p.y - yf)));
  } else {
    c = scene0(vec2(p.x - s * a * r * .3, p.y)) * .95 + .03;
  }
  c = mix(c, hex(44., 46., 68.), smoothstep(.62, .98, a) * (s < 0. ? .85 : .6));
  c = mix(c, hex(252., 240., 214.), .9 * step(.46, s) * step(s, .66) * step(.215, p.y) * step(p.y, .32) * step(.01, abs(p.y - .275)));
  c = mix(c, hex(168., 170., 204.), .45 * step(-.7, s) * step(s, -.58) * step(.14, p.y) * step(p.y, .33));
  /* the rim, an ellipse: bright toward the window */
  float rim = 1. - smoothstep(.003, .007, abs(abs(p.y - .36) - .016 * se));
  c = mix(c, mix(hex(150., 150., 180.), hex(250., 238., 216.), smoothstep(-.3, .5, s)), rim * .95);
  return c;
}
vec3 motif(vec2 p){
  /* carafe */
  if (abs(p.x + .08) < .15 && p.y > .16 && p.y < .785){
    float r = crR(p.y), s = (p.x + .08) / r;
    float yb = .192 - .022 * sqrt(max(1. - s * s, 0.));
    if (abs(s) < 1. && p.y > yb) return carafeC(p, s, r, yb);
  }
  /* tumbler */
  if (abs(p.x + .47) < .09 && p.y > .09 && p.y < .38){
    float r = .058 + .02 * (p.y - .10) / .26, s = (p.x + .47) / r;
    float se = sqrt(max(1. - s * s, 0.)), yb = .112 - .012 * se;
    if (abs(s) < 1. && p.y > yb && p.y < .36 + .016 * se) return tumblerC(p, s, r, yb);
  }
  /* the stopper, a glass ball: the room upside down in it */
  vec2 d = (p - vec2(.10, .09)) / .055;
  float l = length(d);
  if (l < 1.){
    vec3 c = scene0(vec2(.10 - d.x * .6, .41 - d.y * .38)) * .92 + .02;
    c = mix(c, hex(42., 44., 66.), .75 * smoothstep(.72, 1., l));
    c = mix(c, hex(252., 240., 214.), 1. - smoothstep(.16, .24, length(d - vec2(.38, .42))));
    return mix(c, hex(250., 226., 186.), .7 * (1. - smoothstep(.1, .3, length((d - vec2(-.45, -.55)) * vec2(1., 1.8)))));
  }
  /* prism */
  if (p.x > .22 && p.x < .60 && p.y > .09 && p.y < .375){
    vec2 A = vec2(.23, .10), B = vec2(.47, .10), C = vec2(.35, .31), V = vec2(.12, .055);
    float sd = -max(max(eg(p, B, B + V), eg(p, B + V, C + V)), max(eg(p, C + V, C), eg(p, C, B)));
    if (sd > 0.){
      float a = eg(p, B, B + V) / eg(C, B, B + V);
      vec3 c = mix(mix(hex(206., 186., 184.), hex(250., 238., 216.), a), scene0(p + vec2(-.06, .03)), .25);
      c = mix(c, hex(142., 134., 170.), .55 * step(.30, a) * step(a, .46));
      c = mix(c, mix(hex(138., 200., 162.), hex(160., 136., 206.), step(.07, a)), .7 * step(a, .14));
      return mix(c, hex(254., 246., 228.), step(.93, a));
    }
    float fr = -max(max(eg(p, A, B), eg(p, B, C)), eg(p, C, A));
    if (fr > 0.){
      float wc = (p.y - .10) / .21, wa = eg(p, B, C) / eg(A, B, C), wb = 1. - wa - wc;
      vec3 c = scene0(vec2(p.x - .10 + .1 * wc, p.y + .04)) * vec3(.84, .87, .95) + .05;
      c = mix(c, hex(54., 56., 82.), .5 * step(.50, wa));
      c = mix(c, hex(110., 110., 150.), .5 * step(wa, .5) * step(.45, wb));
      float inner = step(.2, min(wa, min(wb, wc)));
      c = mix(c, mix(hex(232., 150., 156.), hex(240., 226., 200.), smoothstep(.25, .4, wa)), .75 * inner);
      c = mix(c, hex(200., 200., 226.), .7 * (1. - smoothstep(.004, .008, -eg(p, C, A))));
      c = mix(c, hex(40., 42., 62.), .7 * (1. - smoothstep(.004, .009, -eg(p, A, B))));
      return mix(c, hex(254., 246., 228.), 1. - smoothstep(.004, .008, -eg(p, B, C)));
    }
  }
  return scene0(p);
}
float dir(vec2 p){
  if (abs(p.x + .08) < crR(p.y) && p.y > .17 && p.y < .78){
    if (abs(p.y - .43) < .02) return 0.;
    return 1.5708 + (p.x + .08) / crR(p.y) * .55 * smoothstep(.44, .5, p.y) * (1. - smoothstep(.56, .63, p.y));
  }
  if (abs(p.x + .47) < .075 && p.y > .10 && p.y < .37) return p.y > .345 ? 0. : 1.5708 + (p.x + .47) * 1.2;
  vec2 d = p - vec2(.10, .09);
  if (length(d) < .055) return atan(d.y, d.x) + 1.5708;
  if (p.x > .22 && p.x < .60 && p.y > .09 && p.y < .375){
    vec2 A = vec2(.23, .10), B = vec2(.47, .10), C = vec2(.35, .31), V = vec2(.12, .055);
    if (max(max(eg(p, B, B + V), eg(p, B + V, C + V)), max(eg(p, C + V, C), eg(p, C, B))) < 0.) return .43;
    if (max(max(eg(p, A, B), eg(p, B, C)), eg(p, C, A)) < 0.) return 1.05;
  }
  float f = fan(p).a;
  if (p.y < TL) return mix((noise(p * 4.) - .5) * .25, -.63, f * .8);
  return mix(1.15 + (noise(p * 2.5) - .5) * .9, 2.14, f);
}
`;
