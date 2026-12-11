// Pilot: the small behaviours of the file column. Plain DOM, no React state: none of this may cost a render.
//  - headings and table labels resolve from scrambled glyphs the first time they scroll into view
//  - a reading cursor in the file's margin follows the pointer (the middle of the screen on touch) and counts lines
//  - the instrument cards catch a soft glare under the pointer
//  - at the highest alert level, characters in the last section corrupt for a frame and recover
// Everything but the cursor is off under prefers-reduced-motion.

const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ0123456789#%/<>+=";
const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** resolve an element's text left to right out of noise; only for elements whose content is a single text node */
function decode(el: HTMLElement) {
  const node = el.firstChild;
  if (!node || node.nodeType !== 3 || el.childNodes.length !== 1) return;
  const text = node.nodeValue ?? "";
  const t0 = performance.now();
  const ms = Math.min(900, 260 + text.length * 22);
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const shown = Math.floor(text.length * k);
    node.nodeValue = k >= 1 ? text : text.slice(0, shown) + [...text.slice(shown)].map((c) => (c === " " ? " " : glyph())).join("");
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function startFileFx(getLevel: () => string) {
  const stops: (() => void)[] = [];
  const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
    addEventListener(type, fn, opts);
    stops.push(() => removeEventListener(type, fn, opts));
  };

  /* ── decode on arrival ── */
  if (!calm() && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          decode(e.target as HTMLElement);
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    document.querySelectorAll<HTMLElement>(".pl-article :is(h1, h2, h3, th), .pl-log dt > b").forEach((el) => io.observe(el));
    stops.push(() => io.disconnect());
  }

  /* ── reading cursor ── */
  const cursors = new Map<HTMLElement, HTMLElement>();
  document.querySelectorAll<HTMLElement>(".pl-file").forEach((file) => {
    const c = document.createElement("span");
    c.className = "pl-cursor";
    c.setAttribute("aria-hidden", "true");
    file.append(c);
    cursors.set(file, c);
  });
  stops.push(() => cursors.forEach((c) => c.remove()));
  let pointerY = -1;
  let touch = false;
  let raf = 0;
  const place = () => {
    raf = 0;
    const y = touch || pointerY < 0 ? innerHeight * 0.45 : pointerY;
    let before = 0; // lines of the files above this one, so the count runs through the whole record
    for (const [file, c] of cursors) {
      const r = file.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(file.firstElementChild ?? file).lineHeight) || 24;
      const inside = y >= r.top && y <= r.bottom;
      c.dataset.on = String(inside);
      if (inside) {
        const line = Math.floor((y - r.top) / lh);
        c.style.transform = `translateY(${line * lh}px)`;
        c.style.height = `${lh}px`;
        c.textContent = String(before + line + 1).padStart(3, "0");
      }
      before += Math.ceil(r.height / lh);
    }
  };
  const ask = () => {
    if (!raf) raf = requestAnimationFrame(place);
  };
  on("pointermove", (e) => {
    touch = e.pointerType === "touch";
    pointerY = e.clientY;
    ask();
    // glare: the card under the pointer learns where it is
    const card = (e.target as Element | null)?.closest?.<HTMLElement>(".pl-side > .eu-dash-card");
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    }
  }, { passive: true });
  on("scroll", ask, { passive: true });
  on("resize", ask);
  ask();
  stops.push(() => cancelAnimationFrame(raf));

  /* ── corruption at the highest level ── */
  if (!calm()) {
    const tick = setInterval(() => {
      if (getLevel() !== "berserk" || document.hidden) return;
      const last = [...document.querySelectorAll<HTMLElement>(".pl-row")].at(-1)?.querySelector(".pl-article");
      if (!last) return;
      const walker = document.createTreeWalker(last, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => ((n.nodeValue ?? "").trim().length > 12 && !n.parentElement?.closest("button, a, h2, h3, th") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
      });
      const nodes: Text[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode as Text);
      const onScreen = nodes.filter((n) => {
        const r = n.parentElement!.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight;
      });
      const node = onScreen[(Math.random() * onScreen.length) | 0];
      if (!node) return;
      const text = node.nodeValue ?? "";
      const at = (Math.random() * (text.length - 4)) | 0;
      const n = 1 + ((Math.random() * 3) | 0);
      node.nodeValue = text.slice(0, at) + Array.from({ length: n }, glyph).join("") + text.slice(at + n);
      setTimeout(() => {
        node.nodeValue = text;
      }, 90);
    }, 1400);
    stops.push(() => clearInterval(tick));
  }

  return () => stops.forEach((s) => s());
}
