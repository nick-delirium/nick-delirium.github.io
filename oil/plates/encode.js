/* OpenReplay: "Lossless". Abstract, and a panorama: it is a little over two frames wide and slides sideways as the page
   scrolls. Far left, loose threads of light, broken and apart. They gather into strands of three twisting fibres, are cut
   into runs of one flat colour, then into bits, on or off. On the far right every row runs together into one small star.
   Nothing is lost on the way; it only gets smaller. Light travels along the strands, always towards the star. The dark
   around them stays empty. */
(window.PLATES = window.PLATES || {}).encode = `
vec3 pig(float k){ return k < .2 ? hex(116., 148., 190.) : k < .4 ? hex(156., 142., 200.) : k < .6 ? hex(202., 134., 138.) : k < .8 ? hex(134., 166., 134.) : hex(204., 168., 104.); }
const float NS = 24.;                                  /* streams */
const float US = .9207;                                 /* where the star sits, across the whole panorama */
const float SS = 1.378;                                /* the same place in s */
/* s: 0..1 is the old single-frame picture (fibres, runs, bits). Below 0 the threads are apart; above 1 they converge. */
float sOf(float x){ return (x / asp + .5 - .30) / .45; }
float bandH(float s){
  float h = mix(.44, .105, smoothstep(.08, .78, s)) + .10 * (1. - smoothstep(-.62, 0., s));
  return max(h * pow(clamp((SS - s) / (SS - 1.), 0., 1.), 1.12), .0004);
}
float bandC(float s){ return .5 + .04 * sin(s * 5. + 1.) * (1. - smoothstep(.25, .75, s)); }
/* a pulse of light on its way along a stream: a bright head on the right, a tail behind it */
float pulse(float q, float id, float every){
  float x = q * every + hash(vec2(id, 21.)) * 17., f = fract(x), on = step(.42, hash(vec2(floor(x), id + 31.)));
  return on * smoothstep(0., .86, f) * smoothstep(0., .5, f) * (1. - smoothstep(.90, .97, f));
}
/* one strand of three fibres, seen from slot coordinate r (the strand's own slot is id..id+1) */
vec4 rawStrand(float id, float r, float s, float q, float sc, out float halo){
  float f = r - id, h1 = hash(vec2(id, 3.)), h2 = hash(vec2(id, 7.));
  float loose = 1. - smoothstep(.20, .36, s + (h1 - .5) * .12);
  float drift = (.20 * sin(q * (12. + 9. * h2) + h1 * 20.) + .22 * (fbm3(vec2(q * 9., id)) - .44)) * loose * (1. + 1.5 * sc);
  float m = 0.; vec3 k = pig(h1); halo = 0.;
  float thr = mix(-.3, .70, sc);                       /* far left most of each thread is missing */
  float pl = pulse(q, id, 2.6);
  for (int j = 0; j < 3; j++){
    float fj = float(j);
    float g = smoothstep(thr, thr + .14, noise(vec2(q * 4.4 + fj * 7.3 + h2 * 9., id * 5.1 + fj * 1.7)));
    float off = (fj - 1.) * .20 * (.4 + .6 * loose) * sin(q * (26. + 8. * h2) * (1. - .6 * sc) + fj * 2.1 + id) + (fj - 1.) * .40 * sc + .5 * sc * sin(q * 5. + h1 * 30. + fj * 2.) + drift;
    float th = (.06 + .06 * noise(vec2(q * 28. + fj * 5., id * 1.7))) * (.35 + .65 * g);
    float d = abs(f - .5 - off);
    float fm = (1. - smoothstep(th, th + .035, d)) * smoothstep(0., .35, g);
    vec3 fk = mix(pig(h1), pig(fract(h1 + .2 * (fj + 1.))), .45 + .3 * sin(q * 9. + fj)) * (.82 + .45 * noise(vec2(q * 44. + fj * 3., id * 3.)));
    /* the fibre in front is lit, the ones behind it are in its shade: that is what makes it a twist and not a stripe */
    fk *= .74 + .42 * (.5 + .5 * cos(q * (26. + 8. * h2) * (1. - .6 * sc) + fj * 2.1 + id));
    fk = mix(fk, vec3(1.02, .95, .84), pl * (.42 - .14 * smoothstep(0., th + .02, d)));
    if (fm > m){ m = fm; k = fk; }
    halo = max(halo, exp(-pow(d / .34, 2.)) * g * (1. + .8 * pl));
  }
  /* a few loose threads lift off the strand and fall back */
  float stray = 1. - smoothstep(.012, .03, abs(f - .5 - drift - .42 * sin(q * 40. + id * 3.) * step(.72, fbm3(vec2(q * 7., id + 4.)))));
  stray *= 1. - sc;
  if (stray * .5 > m){ m = stray * .5; k = pig(fract(h1 + .5)) * 1.1; }
  return vec4(k, m);
}
vec3 motif(vec2 p){
  float X = p.x / asp + .5, s = sOf(p.x), q = s * 1.3;
  float sc = 1. - smoothstep(-.52, .10, s);
  vec2 dd = p - vec2((US - .5) * asp, .5);
  float d = length(dd);
  vec3 c = hex(14., 13., 17.) + hex(12., 11., 18.) * fbm3(p * 1.7 + 4.);
  float H = bandH(s), v = (p.y - bandC(s)) / H;
  /* the whole bundle gives off a little light of its own */
  c += hex(64., 46., 46.) * .28 * exp(-pow(max(abs(v) - .9, 0.) / .5, 2.)) * (.6 + .4 * (1. - smoothstep(.3, .9, s))) * (1. - .75 * sc);
  if (abs(v) < 1.06){
    float r = (v * .5 + .5) * NS, id = floor(r), f = fract(r);
    float h1 = hash(vec2(id, 3.)), h2 = hash(vec2(id, 7.));
    float stage = s + (h1 - .5) * .12;                  /* each stream is caught at a slightly different place */
    vec3 k = pig(h1); float m = 0., halo = 0.;
    if (stage < .36){
      /* raw. Where the threads are still apart they wander out of their own slot, so the neighbours are looked at too */
      for (int n = -1; n <= 1; n++){
        float nid = id + float(n);
        if (nid < 0. || nid > NS - 1.) continue;
        if (n != 0 && sc < .02 && stage > .2) continue;
        float hl; vec4 a = rawStrand(nid, r, s, q, sc, hl);
        if (a.a > m){ m = a.a; k = a.rgb; }
        halo = max(halo, hl);
      }
    } else if (id < 0. || id > NS - 1.){ m = 0.; }
    else if (stage < .66){
      /* runs: the strand cut into lengths, one flat colour each. A notch at the head of a run says how long it is;
         a hairline carries the stream between runs */
      float xr = q * (30. + 26. * h2) + h1 * 7., seg = floor(xr), fx = fract(xr);
      float on = step(.16, hash(vec2(seg, id)));
      float lit = step(.84, hash(vec2(seg * 1.7, id + 9.)));                 /* some of them carry a pulse */
      float body = (1. - smoothstep(.27, .33, abs(f - .5))) * smoothstep(.05, .10, fx) * (1. - smoothstep(.90, .95, fx)) * on;
      k = pig(hash(vec2(floor(seg / (1. + floor(h2 * 3.))), id)));          /* neighbours often repeat: that is what compresses */
      k *= .74 + .30 * step(.5, f) + .16 * fbm3(vec2(xr * 3., id));          /* a lit upper edge */
      k = mix(k, k * 1.18 + hex(34., 28., 20.), lit * (.4 + .6 * fx));
      k = mix(k, hex(240., 230., 208.), (1. - smoothstep(.02, .05, abs(fx - .16))) * step(abs(f - .5), .2) * .8);
      float hair = (1. - smoothstep(.03, .07, abs(f - .5))) * .5;
      m = max(body, hair * (1. - body));
      if (body < .5) k = mix(pig(h1) * .9, k, body * 2.);
      halo = exp(-pow((f - .5) / .42, 2.)) * on * (1. + .8 * lit);
    } else {
      /* bits: squares on or off, eight to a byte, with a gap between bytes and now and then a marker. Light runs through
         them in waves, and each row still remembers the colour it came in with */
      float xb = p.x * NS / .21, cell = floor(xb), fx = fract(xb);
      float byteGap = step(.5, mod(cell, 9.));
      float bit = step(.46, hash(vec2(cell, id)));
      float wave = smoothstep(.18, .56, fbm3(vec2(q * 7. - abs(v) * .8, id * .34 + 2.)) + .12 * sin(q * 46. + v * 2.));
      float side = mix(.21, .36, bit * (.35 + .65 * wave));
      float sq = (1. - smoothstep(side - .05, side + .03, abs(f - .5))) * (1. - smoothstep(side - .05, side + .03, abs(fx - .5))) * byteGap;
      float mark = step(.965, hash(vec2(cell * 1.3, id + 5.)));
      vec3 own = pig(h1) * 1.1;
      k = mix(own * .36, mix(own * 1.15, hex(255., 242., 216.), .16 + .84 * wave), bit);
      k = mix(k, hex(255., 204., 124.), mark);
      m = sq * mix(.5, 1., bit);
      halo = exp(-(pow((f - .5) / .55, 2.) + pow((fx - .5) / .55, 2.))) * bit * byteGap * (.5 + 1.9 * wave + 1.5 * mark);
      /* past the last byte the rows stop being bits: each becomes one line of its own colour, and the lines close on the star */
      float tt = clamp((s - 1.) / (SS - 1.), 0., 1.), fuse = smoothstep(.02, .34, tt + .10 * (h2 - .5));
      float pl = pulse(q, id + 80., 5.);
      float line = 1. - smoothstep(.18, .34, abs(f - .5));
      m = mix(m, line * (.62 + .38 * tt) * (1. - .35 * smoothstep(.80, 1., tt)), fuse);
      k = mix(k, mix(pig(h1) * (1.05 + .5 * tt), hex(255., 232., 192.), max(smoothstep(.30, .95, tt), .7 * pl)), fuse);
      halo = mix(halo, exp(-pow((f - .5) / .5, 2.)) * (1. + tt + pl), fuse);
    }
    c += k * halo * .34;                                  /* the glow sits under the paint, close to each strand */
    c = mix(c, k, m);
  }
  /* the star: everything that came in, in one point */
  c += hex(247., 190., 122.) * (.42 * exp(-d * d / .0026) + .46 * exp(-d * d / .010) + .14 * exp(-d / .19));
  c += hex(250., 230., 190.) * .45 * (exp(-abs(dd.y) / .007) * exp(-abs(dd.x) / .13) + exp(-abs(dd.x) / .007) * exp(-abs(dd.y) / .08));
  c = mix(c, hex(255., 246., 224.), 1. - smoothstep(.014, .029, d));
  /* too bright for paint: it goes to a warm white, not to yellow */
  float mx = max(c.r, max(c.g, c.b));
  return mx > 1. ? mix(c / mx, vec3(1., .97, .91), min(1., (mx - 1.) * 1.3)) : c;
}
/* the brush goes the way the light goes: along the strands, along the far streams, and round to the star */
float dir(vec2 p){
  float s = sOf(p.x), X = p.x / asp + .5;
  vec2 dd = p - vec2((US - .5) * asp, .5);
  float d = length(dd), radial = atan(dd.y, dd.x + 1e-6) * smoothstep(.02, .10, d);
  if (X > US) return radial;
  float v = (p.y - bandC(s)) / bandH(s), e = .01;
  float in1 = (bandC(s + e) + v * bandH(s + e) - p.y) / (e * .45 * asp);
  float out1 = -(p.y - .5) * 1.55 / (max(US - X, .03) * asp);
  float a = atan(mix(in1, out1, smoothstep(.95, 1.25, abs(v))));
  if (s < .36) a += .35 * cos(s * 26. + p.y * 9.) * (1. - smoothstep(.95, 1.25, abs(v)));
  a += (noise(p * 3.) - .5) * .18;
  return mix(a, dd.x < 0. ? atan(dd.y, dd.x - 1e-6) - 3.14159 * sign(dd.y + 1e-6) : radial, 1. - smoothstep(.10, .24, d));
}
`;
