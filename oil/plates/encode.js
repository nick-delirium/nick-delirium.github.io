/* OpenReplay: "Lossless". Abstract, and a panorama: it is a little over two frames wide and slides sideways as the page
   scrolls. Far left, loose threads, broken and apart. They gather into strands of three twisting fibres, are cut into
   runs of one flat colour, then into bits, on or off. On the far right every row runs together into one small star.
   Nothing is lost on the way; it only gets smaller. */
(window.PLATES = window.PLATES || {}).encode = `
vec3 pig(float k){ return k < .2 ? hex(132., 148., 173.) : k < .4 ? hex(157., 151., 184.) : k < .6 ? hex(185., 138., 138.) : k < .8 ? hex(141., 156., 130.) : hex(179., 154., 104.); }
const float NS = 24.;                                  /* streams */
const float US = .92;                                  /* where the star sits, across the whole panorama */
const float SS = 1.378;                                /* the same place in s */
/* s: 0..1 is the old single-frame picture (fibres, runs, bits). Below 0 the threads are apart; above 1 they converge. */
float sOf(float x){ return (x / asp + .5 - .30) / .45; }
float bandH(float s){
  float h = mix(.44, .105, smoothstep(.08, .78, s)) + .10 * (1. - smoothstep(-.62, 0., s));
  return max(h * clamp((SS - s) / (SS - 1.), 0., 1.), .0004);
}
float bandC(float s){ return .5 + .04 * sin(s * 5. + 1.) * (1. - smoothstep(.25, .75, s)); }
/* one strand of three fibres, seen from slot coordinate r (the strand's own slot is id..id+1) */
vec4 rawStrand(float id, float r, float s, float q, float sc, out float halo){
  float f = r - id, h1 = hash(vec2(id, 3.)), h2 = hash(vec2(id, 7.));
  float loose = 1. - smoothstep(.20, .36, s + (h1 - .5) * .12);
  float drift = (.20 * sin(q * (12. + 9. * h2) + h1 * 20.) + .22 * (fbm3(vec2(q * 9., id)) - .44)) * loose * (1. + 1.5 * sc);
  float m = 0.; vec3 k = pig(h1); halo = 0.;
  float thr = mix(-.3, .70, sc);                       /* far left most of each thread is missing */
  for (int j = 0; j < 3; j++){
    float fj = float(j);
    float g = smoothstep(thr, thr + .14, noise(vec2(q * 4.4 + fj * 7.3 + h2 * 9., id * 5.1 + fj * 1.7)));
    float off = (fj - 1.) * .20 * (.4 + .6 * loose) * sin(q * (26. + 8. * h2) * (1. - .6 * sc) + fj * 2.1 + id) + (fj - 1.) * .40 * sc + .5 * sc * sin(q * 5. + h1 * 30. + fj * 2.) + drift;
    float th = (.06 + .06 * noise(vec2(q * 28. + fj * 5., id * 1.7))) * (.35 + .65 * g);
    float d = abs(f - .5 - off);
    float fm = (1. - smoothstep(th, th + .035, d)) * smoothstep(0., .35, g);
    vec3 fk = mix(pig(h1), pig(fract(h1 + .2 * (fj + 1.))), .45 + .3 * sin(q * 9. + fj)) * (.95 + .45 * noise(vec2(q * 44. + fj * 3., id * 3.)));
    if (fm > m){ m = fm; k = fk; }
    halo = max(halo, exp(-pow(d / .34, 2.)) * g);
  }
  /* a few loose threads lift off the strand and fall back */
  float stray = 1. - smoothstep(.012, .03, abs(f - .5 - drift - .42 * sin(q * 40. + id * 3.) * step(.72, fbm3(vec2(q * 7., id + 4.)))));
  stray *= 1. - sc;
  if (stray * .5 > m){ m = stray * .5; k = pig(fract(h1 + .5)) * 1.1; }
  return vec4(k, m);
}
vec3 motif(vec2 p){
  float s = sOf(p.x), q = s * 1.3;
  float sc = 1. - smoothstep(-.52, .10, s);
  vec3 c = hex(15., 14., 18.) + hex(13., 12., 20.) * fbm3(p * 1.7 + 4.);
  float H = bandH(s), v = (p.y - bandC(s)) / H;
  /* the whole bundle gives off a little light of its own */
  c += hex(64., 46., 44.) * .30 * exp(-pow(max(abs(v) - .9, 0.) / .5, 2.)) * (.6 + .4 * (1. - smoothstep(.3, .9, s))) * (1. - .75 * sc);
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
      float body = (1. - smoothstep(.27, .33, abs(f - .5))) * smoothstep(.05, .10, fx) * (1. - smoothstep(.90, .95, fx)) * on;
      k = pig(hash(vec2(floor(seg / (1. + floor(h2 * 3.))), id)));          /* neighbours often repeat: that is what compresses */
      k *= .82 + .22 * step(.5, f) + .12 * fbm3(vec2(xr * 3., id));          /* a lit upper edge */
      k = mix(k, hex(236., 226., 206.), (1. - smoothstep(.02, .05, abs(fx - .16))) * step(abs(f - .5), .2) * .8);
      float hair = (1. - smoothstep(.03, .07, abs(f - .5))) * .45;
      m = max(body, hair * (1. - body));
      if (body < .5) k = mix(pig(h1) * .8, k, body * 2.);
      halo = exp(-pow((f - .5) / .42, 2.)) * on;
    } else {
      /* bits: squares on or off, eight to a byte, with a gap between bytes and now and then a marker */
      float xb = p.x * NS / .21, cell = floor(xb), fx = fract(xb);
      float byteGap = step(.5, mod(cell, 9.));
      float bit = step(.48, hash(vec2(cell, id)));
      float sq = (1. - smoothstep(.28, .36, abs(f - .5))) * (1. - smoothstep(.28, .36, abs(fx - .5))) * byteGap;
      float mark = step(.972, hash(vec2(cell * 1.3, id + 5.)));
      k = mix(mix(hex(56., 58., 72.), hex(236., 228., 210.), bit), hex(244., 200., 132.), mark);
      m = sq * mix(.45, 1., bit);
      halo = exp(-(pow((f - .5) / .5, 2.) + pow((fx - .5) / .5, 2.))) * bit * byteGap * (1. + 1.5 * mark);
      /* past the last byte the rows stop being bits: each becomes one line of its own colour, and the lines close on the star */
      float tt = clamp((s - 1.) / (SS - 1.), 0., 1.), fuse = smoothstep(.04, .40, tt);
      float line = 1. - smoothstep(.20, .34, abs(f - .5));
      m = mix(m, line * (.6 + .4 * tt), fuse);
      k = mix(k, mix(pig(h1) * 1.2, hex(248., 224., 182.), smoothstep(.25, .95, tt)), fuse);
      halo = mix(halo, exp(-pow((f - .5) / .5, 2.)) * (1. + tt), fuse);
    }
    c += k * halo * .34;                                  /* the glow sits under the paint, close to each strand */
    c = mix(c, k, m);
  }
  /* the star: everything that came in, in one point */
  vec2 dd = p - vec2((US - .5) * asp, .5);
  float d = length(dd);
  c += hex(241., 197., 131.) * (.60 * exp(-d * d / .010) + .15 * exp(-d / .20));
  c += hex(250., 230., 190.) * .55 * (exp(-abs(dd.y) / .008) * exp(-abs(dd.x) / .15) + exp(-abs(dd.x) / .008) * exp(-abs(dd.y) / .09));
  c = mix(c, hex(252., 240., 212.), 1. - smoothstep(.011, .024, d));
  return min(c, vec3(1.));
}
float dir(vec2 p){
  float s = sOf(p.x);
  if (s < .36) return .5 * cos(s * 26. + p.y * 9.);
  vec2 dd = p - vec2((US - .5) * asp, .5);
  if (s > 1.05) return atan(dd.y, dd.x) * smoothstep(.02, .10, length(dd));
  return (noise(p * 3.) - .5) * .15;
}
`;
