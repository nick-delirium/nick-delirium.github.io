/* Arctius: a northern archipelago at blue dusk. Many small snow islands, one lit hut on each, lamps of small boats
   crossing between them: separate places that talk to each other, which is what a federated network is.
   Plan: horizon at .60 under a heavy slate sky with one apricot band of last light (brightest left of centre) and
   a faint green veil of aurora top right. Dark calm sea, paler under the horizon. Thirteen islands shrink, pale and
   blue towards the horizon; each has a hut, a warm window and its reflection. Four boats with lamps and pale wakes.
   Carried by slate blue, snow lavender and lamp yellow. The eye lands on the window of the near hut (lower left)
   and its long reflection: lightest light against the darkest wall. A jetty with a moored skiff leads off right. */
(window.PLATES = window.PLATES || {}).arctius = `
const float HZ = .60;
float prof(float x, float sd){
  float a = max(1. - x * x, 0.);
  float b = sd > 12.5 ? .60 + .30 * cos((x + .28) * 2.6) + .22 * (noise(vec2(x * 4., sd)) - .5) : .40 + 1.05 * noise(vec2(x * 1.9 + sd * 3.1, sd));
  return .44 * pow(a, .8) * b + .035 * (noise(vec2(x * 9. + sd, sd * 2.)) - .5) * a;
}
vec3 sky(vec2 p){
  float h = (p.y - HZ) / (1. - HZ);
  vec3 c = mix(hex(236., 190., 150.), hex(184., 140., 146.), smoothstep(0., .11, h));
  c = mix(c, hex(104., 110., 146.), smoothstep(.08, .30, h));
  c = mix(c, hex(58., 66., 96.), smoothstep(.3, 1., h));
  c = mix(c, hex(250., 214., 164.), .8 * exp(-(pow((p.x + .25) * 2.2, 2.) + h * h * 160.)));
  /* aurora, faint, behind the cloud */
  float au = exp(-pow((h - .66 - .10 * sin(p.x * 5. + 1.)) / .13, 2.)) * smoothstep(-.15, .45, p.x) * (.45 + .55 * noise(vec2(p.x * 26., 1.)));
  /* the heavy deck, with its underside catching the last light */
  float cl = fbm3(vec2(p.x * 1.5 + 2., p.y * 5.5)) + (h - .30) * .55;
  float deck = smoothstep(.36, .46, cl);
  vec3 cc = mix(hex(138., 110., 134.), hex(52., 60., 88.), smoothstep(.36, .56, cl));
  c = mix(c, cc, deck * .92);
  c = mix(c, hex(128., 188., 156.), .5 * au * (1. - .6 * deck));
  /* long thin bars across the band */
  float bar = smoothstep(.50, .58, fbm3(vec2(p.x * 2.2 + 9., p.y * 34.))) * smoothstep(.03, .08, h) * (1. - smoothstep(.2, .32, h));
  c = mix(c, hex(112., 94., 122.), bar * .8);
  /* a far shore along the horizon */
  float land = .006 + .055 * noise(vec2(p.x * 3.3 + 3., 1.)) * smoothstep(.25, .6, noise(vec2(p.x * 1.6, 7.))) + .008 * noise(vec2(p.x * 24., 2.));
  if (p.y - HZ < land) c = mix(hex(98., 98., 134.), hex(150., 138., 160.), smoothstep(.02, .05, p.y - HZ));
  return c;
}
vec3 sea(vec2 p){
  float t = (HZ - p.y) / HZ;
  vec3 c = mix(hex(186., 154., 150.), hex(84., 100., 138.), smoothstep(0., .12, t));
  c = mix(c, hex(42., 54., 88.), smoothstep(.1, 1., t));
  c = mix(c, hex(214., 176., 150.), .6 * exp(-(pow((p.x + .25) * 2.4, 2.) + t * 9.)));
  float n = noise(vec2(p.x * (2.5 + 7. * (1. - t)), p.y * (40. + 240. * (1. - t))));
  c = mix(c, hex(98., 114., 150.), smoothstep(.55, .78, n) * .46 * (1. - .5 * t));
  return c;
}
void island(inout vec3 c, vec2 p, float cx, float wy, float w, float sd, float hx){
  float x = (p.x - cx) / w, dy = (p.y - wy) / w;
  if (abs(x) > 1.5 || dy > .55 || dy < -1.5) return;
  float far = smoothstep(.2, .585, wy);
  float ws = max(w * .028, .0045);
  vec2 wc = vec2(cx + (hx - .035) * w, wy + w * .115);
  float bright = mix(1., .6, far);
  vec3 lampc = mix(hex(255., 226., 150.), hex(244., 180., 120.), far);
  vec3 haze = hex(120., 122., 156.);
  if (dy < 0.){
    float h = prof(x + .03 * sin(dy * 70.), sd);
    float m = (1. - smoothstep(h * .85 - .03, h * .85 + .03, -dy)) * step(abs(x), 1.);
    c = mix(c, mix(hex(26., 34., 56.), haze * .7, far), m * .6);
    float cw = ws * (1.2 + 1.6 * (-dy));
    float r = (1. - smoothstep(cw * .5, cw * 1.5, abs(p.x - wc.x + ws * .9 * sin(dy * 55.)))) * (1. - smoothstep(.15, 1.1, -dy));
    r *= smoothstep(.25, .5, noise(vec2(x * 3., p.y * 150. + sd)));
    c = mix(c, lampc, r * bright * .9);
    return;
  }
  float h = prof(x, sd);
  if (abs(x) < 1. && dy < h){
    float sl = (prof(x + .05, sd) - prof(x - .05, sd)) * 10.;
    float lit = smoothstep(-.25, .3, sl + .5 * (noise(vec2(x * 6. + sd, dy * 14.)) - .5)) * (.45 + .55 * dy / max(h, .01));
    vec3 snow = mix(hex(104., 118., 168.), hex(206., 206., 226.), smoothstep(.25, .6, lit));
    snow = mix(snow, hex(78., 92., 140.), .6 * smoothstep(.55, .75, noise(vec2(x * 5. + sd, dy * 9. - x * 3.))) * (1. - smoothstep(.3, .6, lit)));
    snow = mix(snow, hex(230., 208., 196.), .5 * lit * smoothstep(.6, 1., dy / max(h, .01)));
    float rk = 1. - smoothstep(.0, .015, dy - .03 - .075 * noise(vec2(x * 7. + sd, 3.)));
    rk = max(rk, smoothstep(.70, .75, noise(vec2(x * 7. + sd * 2., dy * 18.))) * (1. - smoothstep(.2, .5, lit)) * step(dy, h * .6));
    vec3 k = mix(snow, hex(40., 44., 62.) * (.8 + .5 * noise(vec2(x * 30., dy * 30.))), rk);
    c = mix(k, haze, far * .55);
  }
  /* the hut */
  vec2 q = (p - vec2(cx + hx * w, wy + w * .055)) / w;
  if (w > .06){
    if (q.x > .12 && q.x < .30 - q.y * 2. && q.y > .0 && q.y < .05) c = mix(c, mix(hex(70., 86., 134.), haze, far * .5), .7);   /* its shadow on the snow */
    if (abs(q.x) < .12 && q.y > -.006 && q.y < .11) c = mix(mix(hex(40., 32., 40.), hex(72., 52., 50.), step(q.x, .06)), haze, far * .45);
    if (q.y >= .11 && q.y < .19 && abs(q.x) < .14 - (q.y - .11) * .9) c = mix(mix(hex(120., 132., 174.), hex(214., 212., 228.), smoothstep(.11, .16, q.y)), haze, far * .5);
    if (w > .3){
      if (abs(q.x - .065) < .016 && q.y > .15 && q.y < .225) c = hex(48., 40., 46.);            /* chimney */
      if (abs(q.x - .075) < .02 && q.y > -.006 && q.y < .075) c = hex(30., 26., 32.);             /* door */
      float sm = smoothstep(.5, .7, fbm3(vec2(q.x * 30. - q.y * 12., q.y * 14.))) * (1. - smoothstep(.02, .06 + q.y * .25, abs(q.x - .065 - (q.y - .23) * .35))) * smoothstep(.23, .26, q.y) * (1. - smoothstep(.34, .52, q.y));
      c = mix(c, hex(132., 130., 160.), sm * .6);
    }
  }
  vec2 d = abs(p - wc);
  float gl = exp(-length((p - wc) / vec2(1., .8)) / (ws * 2.6));
  c += lampc * gl * .5 * bright;
  if (d.x < ws && d.y < ws * 1.15) c = lampc * bright + (1. - bright) * hex(60., 30., 20.);
  if (w > .3 && (d.x < ws * .12 || d.y < ws * .12) && d.x < ws && d.y < ws * 1.15) c = hex(120., 70., 40.);
}
void boat(inout vec3 c, vec2 p, vec2 b, float s, float sg){
  vec2 q = (p - b) / s;
  if (abs(q.x) > .55 || q.y > .1 || q.y < -.2) return;
  float u = -q.x * sg;
  float th = max(.009, .005 / s) + .07 * max(u, 0.);
  float wk = (1. - smoothstep(th * .5, th, abs(q.y + .006 + .004 * sin(u * 60.)))) * step(0., u) * (1. - smoothstep(.12, .5, u));
  c = mix(c, hex(186., 196., 220.), wk * .9);
  vec2 lp = vec2(sg * .034, .04);
  float lr = max(.008, .0042 / s);
  float rr = (1. - smoothstep(lr * .6, lr * 1.6, abs(q.x - lp.x + lr * sin(q.y * 240.)))) * step(q.y, -.008) * (1. - smoothstep(.02, .17, -q.y)) * smoothstep(.2, .5, noise(vec2(q.x, q.y * 150.)));
  c = mix(c, hex(250., 196., 128.), rr * .8);
  if (q.y > -.006 && q.y < .016 && abs(q.x) < .044 + q.y * .7) c = hex(26., 28., 40.);
  if (q.y >= .016 && q.y < .036 && abs(q.x + sg * .008) < .012) c = hex(30., 30., 42.);
  if (abs(q.x - lp.x) < .003 && q.y > .01 && q.y < lp.y) c = hex(30., 30., 42.);
  c += hex(255., 204., 130.) * .55 * exp(-length(q - lp) / (lr * 2.2));
  if (length(q - lp) < lr) c = hex(255., 222., 150.);
}
vec3 motif(vec2 p){
  if (p.y >= HZ + .09) return sky(p);
  vec3 c = p.y >= HZ ? sky(p) : sea(p);
  /* far to near */
  island(c, p, -.52, .580, .050, 1., .1);
  island(c, p, .12, .575, .060, 2., -.2);
  island(c, p, .50, .568, .075, 3., .2);
  island(c, p, -.17, .553, .085, 4., .15);
  island(c, p, .66, .535, .10, 5., -.3);
  island(c, p, -.60, .520, .11, 6., .25);
  island(c, p, .27, .505, .12, 7., .1);
  boat(c, p, vec2(-.04, .528), .30, 1.);
  island(c, p, -.29, .465, .14, 8., -.25);
  island(c, p, -.90, .470, .13, 17., .2);
  island(c, p, .92, .455, .12, 18., -.1);
  boat(c, p, vec2(.44, .468), .50, -1.);
  island(c, p, .58, .415, .17, 9., .2);
  island(c, p, .05, .395, .13, 10., .3);
  boat(c, p, vec2(-.42, .425), .65, 1.);
  island(c, p, -.66, .355, .20, 11., .3);
  boat(c, p, vec2(.19, .335), 1., 1.);
  island(c, p, .44, .270, .22, 12., -.2);
  island(c, p, -.22, .170, .46, 13., .22);
  island(c, p, -.62, .085, .075, 14., 9.);
  island(c, p, -.47, .050, .045, 15., 9.);
  /* the jetty off the near island, and a skiff tied to it */
  vec2 A = vec2(.0, .176), B = vec2(.27, .112);
  float tx = (p.x - A.x) / (B.x - A.x);
  if (tx > 0. && tx < 1.){
    float jy = mix(A.y, B.y, tx), e = p.y - jy;
    float post = step(abs(fract(tx * 6. + .5) - .5), .06);
    if (e < -.012 && e > -.05) c = mix(c, hex(22., 28., 46.), .55 * step(.3, noise(vec2(p.x * 40., p.y * 160.))) * (.4 + .6 * post));
    if (post > .5 && e < 0. && e > -.032) c = hex(30., 30., 42.);
    if (e < 0. && e > -.009) c = hex(34., 32., 44.);
    if (e >= 0. && e < .008) c = mix(hex(120., 132., 172.), hex(190., 194., 216.), smoothstep(0., .008, e));
  }
  vec2 s = p - vec2(.33, .088);
  if (s.y > -.004 && s.y < .012 && abs(s.x) < .04 + s.y * .8) c = mix(hex(30., 30., 42.), hex(150., 158., 188.), step(.008, s.y) * step(abs(s.x), .034));
  if (s.y <= -.004 && s.y > -.022 && abs(s.x) < .038) c = mix(c, hex(22., 28., 46.), .6);
  /* the hill we stand on: a snow bank with rocks, bottom right */
  float yb = -.05 + .25 * smoothstep(.22, .80, p.x) + .025 * noise(vec2(p.x * 9., 4.));
  if (p.y < yb){
    float e = yb - p.y;
    c = mix(hex(156., 164., 198.), hex(80., 94., 140.), smoothstep(.0, .035, e + .02 * (noise(p * 30.) - .5)));
    c = mix(c, hex(60., 72., 112.), smoothstep(.05, .16, e));
    if (noise(p * vec2(13., 20.) + 3.) > .76 && e > .02) c = hex(36., 38., 56.);
  }
  return c;
}
float dir(vec2 p){
  if (p.y >= HZ) return (noise(p * 3.) - .5) * .5 + .12;
  float x = (p.x + .22) / .46, dy = (p.y - .17) / .46;
  if (abs(x) < 1. && dy > 0. && dy < prof(x, 13.)) return atan((prof(x + .05, 13.) - prof(x - .05, 13.)) * 10.) * .8;
  return (noise(p * 4.) - .5) * .12;
}
`;
