// Pilot: the CV as a cockpit dashboard. A typeset pilot file on the left, live instruments on the right.
// Components are EVA-UI (MIT), vendored in ./eva. The alert level rises as the file is read: each section of the
// file sets it, so the instruments degrade on the way down and recover on the way back up.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./fonts.css";
import { EvaShell } from "./eva/shell";
import type { EvaTheme } from "./eva/theme";
import { EvaSyncBlock, EvaStatusPlate, syncPreset } from "./eva/sync";
import { EvaWaveform } from "./eva/waveform";
import { EvaHexField } from "./eva/hex-field";
import { EvaConnectors, connectorsPreset, useConnectorsAutoplay } from "./eva/connectors";
import { EvaAreaChart } from "./eva/area-chart";
import { EvaLineChart } from "./eva/line-chart";
import { EvaPostLayer } from "./eva/post/post-layer";
import data from "./data.json";
import { EvaSystemMap, systemMapFail, type EvaSystemMapData } from "./eva/system-map";
import { EvaCountdownDigits } from "./eva/seven-seg";
import { EvaEmergency } from "./eva/emergency";
import { AlertDialog, AlertDialogBackdrop, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogClose } from "@ui-sdk/react/alert-dialog";
import { startFileFx } from "./fx";
import "./pilot.css";

type Level = "standby" | "contact" | "critical" | "berserk";
const NOTICES = [
  { jp: "", msg: "" },
  { jp: "接触", msg: "CONTACT. ONE SYSTEM OFFLINE" },
  { jp: "危機", msg: "CRITICAL. LINKS OUT OF PHASE" },
  { jp: "暴走", msg: "BERSERK. SYNCHRONISATION LOST" },
];
const ORDER: Level[] = ["standby", "contact", "critical", "berserk"];
const THEMES: { id: EvaTheme; label: string }[] = [
  { id: "original", label: "ORIGINAL" },
  { id: "modern", label: "MODERN" },
];
const THEME_KEY = "pilot-theme";

// the six systems the pilot holds, in the sync block's channel order
const LINKS = ["TRACKER", "PLAYER", "WEB APP", "MOBILE", "SPOT", "MCP"];

const SYSTEMS: EvaSystemMapData = {
  layout: "ring",
  center: "core",
  nodes: [
    { id: "core", label: "OPENREPLAY", kind: "platform" },
    { id: "tracker", label: "TRACKER", kind: "system", meta: ["RECORDS THE SESSION"] },
    { id: "player", label: "PLAYER", kind: "system", meta: ["REPLAYS THE SESSION"] },
    { id: "web", label: "WEB APP", kind: "system", meta: ["DASHBOARD"] },
    { id: "spot", label: "SPOT", kind: "system", meta: ["BROWSER EXTENSION"] },
    { id: "mcp", label: "MCP", kind: "system", meta: ["SESSIONS FOR AI HOSTS"] },
    { id: "swift", label: "IOS", kind: "system", meta: ["MOBILE SDK · SWIFT"] },
    { id: "flutter", label: "FLUTTER", kind: "system", meta: ["MOBILE SDK · DART"] },
    { id: "rn", label: "REACT NATIVE", kind: "system", meta: ["MOBILE SDK"] },
  ],
  links: ["tracker", "player", "web", "spot", "mcp", "swift", "flutter", "rn"].map((to, i) => ({ from: "core", to, weight: (i < 2 ? 3 : i < 5 ? 2 : 1) as 1 | 2 | 3 })),
  plate: { code: "OR", lines: ["OPENREPLAY", "FRONTEND SYSTEMS"], title: "管制" },
};
const FAILED: Record<Level, string[]> = { standby: [], contact: ["spot"], critical: ["spot", "web"], berserk: ["spot", "web", "player", "mcp"] };

const NOW_Q = (() => {
  const d = new Date(data.updated);
  return `${String(d.getUTCFullYear()).slice(2)} Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
})();
const COMMITS = data.commits.filter((c) => c.q !== NOW_Q);
const kilo = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : String(v));

/** the connector wall, playing by itself: it severs and seats down to what the alert level allows */
function Wall({ level }: { level: Level }) {
  const target = useMemo(() => connectorsPreset(level), [level]);
  const seated = useConnectorsAutoplay(target);
  return <EvaConnectors value={seated} onValueChange={() => {}} interactive={false} labels="none" variant="coupling" />;
}

function Seg<T extends string>({ label, items, value, onChange, className }: {
  label: string;
  items: { id: T; label: string; tone?: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={className ? `eu-seg ${className}` : "eu-seg"} role="radiogroup" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" role="radio" className="eu-seg-item" data-tone={it.tone} aria-checked={value === it.id} onClick={() => onChange(it.id)}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** A row of the page: a section of the file, and the instrument that goes with it. The instrument stays in view
 *  while its section scrolls; one taller than the screen sticks by its end instead of its start. */
function Row({ index, file, children }: { index: number; file: ReactNode; children: ReactNode }) {
  const side = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = side.current;
    if (!el) return;
    const place = () => {
      const bar = document.querySelector<HTMLElement>(".pl-bar");
      const gap = parseFloat(getComputedStyle(el).rowGap) || 12;
      const under = (bar ? bar.offsetHeight : 60) + gap;
      el.style.top = `${Math.min(under, innerHeight - el.offsetHeight - gap)}px`;
    };
    const ro = new ResizeObserver(place);
    ro.observe(el);
    const bar = document.querySelector(".pl-bar");
    if (bar) ro.observe(bar);
    addEventListener("resize", place);
    place();
    return () => {
      ro.disconnect();
      removeEventListener("resize", place);
    };
  }, []);
  return (
    <section className="pl-row" data-row={index}>
      <div className="eu-dash-card pl-file">
        <article className="pl-article">{file}</article>
      </div>
      <div className="pl-side" ref={side}>{children}</div>
    </section>
  );
}
/** time since the page was opened, on the seven-segment display */
function ActiveTime() {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const id = setInterval(() => setMs(performance.now() - t0), 90);
    return () => clearInterval(id);
  }, []);
  const s = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="pl-clock" title="Active time, this session">
      <EvaCountdownDigits className="pl-clock-svg" mins={String(Math.floor(s / 60) % 10)} secs={two(s % 60)} centis={two(Math.floor((ms % 1000) / 10))} />
    </div>
  );
}

function Mail({ children }: { children: ReactNode }) {
  // assembled on click, so the address is never in the markup
  const open = () => {
    const u = "nick.delirium", d = "proton.me";
    location.href = `mailto:${u}@${d}`;
  };
  return <button type="button" className="eu-btn" data-variant="primary" onClick={open}>{children}</button>;
}

const FileIdentity = () => (
    <>
      <p className="pl-kanji" aria-hidden="true">操縦者記録</p>
      <h1>Delirium</h1>
      <p className="pl-lead">Founding engineer at OpenReplay, the open-source session replay and data platform.</p>

      <p>Largest contributor to its UI, tracker and replayer codebases.</p>

      <table className="pl-table">
        <tbody>
          <tr><th>Callsign</th><td>delirium</td></tr>
          <tr><th>Class</th><td>Frontend engineer</td></tr>
          <tr><th>Specialisation</th><td>Toolsmith for AI coding agents</td></tr>
          <tr><th>Assigned unit</th><td>OpenReplay, since May 2022</td></tr>
          <tr><th>Station</th><td>Paris</td></tr>
          <tr><th>In service since</th><td>2018</td></tr>
          <tr><th>Primary armament</th><td>TypeScript</td></tr>
          <tr><th>Sidearms</th><td>Swift, Go</td></tr>
        </tbody>
      </table>
    </>
);
const FileSortie = ({ focus, setFocus }: { focus: string | null; setFocus: (id: string | null) => void }) => (
    <>
      <h2>Current sortie</h2>
      <p className="pl-brief" data-focus={focus ?? undefined}>
        <strong>OpenReplay.</strong> May 2022 to now. Responsible for the whole frontend: the web app, the tracker, the player,
        the <span data-sys="swift">Swift</span>, <span data-sys="flutter">Flutter</span> and <span data-sys="rn">React Native</span> SDKs and the Spot extension.
      </p>
      <h3>Objectives cleared</h3>
      <ul
        className="pl-objectives"
        data-focus={focus && !["swift", "flutter", "rn"].includes(focus) ? focus : undefined}
        onPointerOver={(e) => {
          const li = (e.target as Element).closest<HTMLElement>("li[data-sys]");
          if (li) setFocus(li.dataset.sys ?? null);
        }}
        onPointerLeave={() => setFocus(null)}
      >
        <li data-sys="tracker"><strong>Tracker.</strong> Rebuilt the tracker's recorder: one observer for the page, its iframes and shadow roots, and a versioned binary format, encoded and compressed in a worker while the session is still running.</li>
        <li data-sys="player"><strong>Player.</strong> Reworked the player and the recording reader. One engine now replays sessions in the web app, for mobile recordings and inside the MCP app.</li>
        <li data-sys="tracker"><strong>Pipeline.</strong> Designed the new tracker-to-player pipeline, which stores and processes a session with far less work.</li>
        <li data-sys="spot"><strong>Spot.</strong> Built the browser extension that records a bug as a video with its console and network logs, and the player for it.</li>
        <li data-sys="mcp"><strong>MCP app.</strong> Built it: search sessions, draw charts and watch replays from inside Claude or any other MCP host.</li>
        <li data-sys="web"><strong>UI 2.0.</strong> Led the refit, removed Redux from the app and moved the build to Vite.</li>
      </ul>
      <p><a href="https://github.com/openreplay/openreplay" rel="noopener">Inspect the source</a></p>
    </>
);
const FileRecord = () => (
    <>
      <h2>Service record</h2>
      <dl className="pl-log">
        <div><dt><b>OZON</b><span>2021 to 2022, senior frontend engineer</span></dt><dd>One of Russia's largest online marketplaces. Built delivery and warehouse tooling and co-wrote the secure delivery flow with one-time-code confirmation.</dd></div>
        <div><dt><b>Fortis</b><span>2020 to 2021, senior frontend engineer</span></dt><dd>A logistics platform. Built cargo tracking, document signing and hauling auctions. Co-founded its component library and mentored junior engineers.</dd></div>
        <div><dt><b>Studybay</b><span>2019 to 2020</span></dt><dd>An ed-tech platform. Worked on its move from Backbone to React.</dd></div>
        <div><dt><b>Kupibilet</b><span>2019</span></dt><dd>Gave the UI a new look, and reworked its redux-saga code so concurrent requests ran faster.</dd></div>
        <div><dt><b>BMSGroup</b><span>2018, first deployment</span></dt><dd>Wrote a landing-page generator that built a client's whole website and branding kit from a single WhatsApp message.</dd></div>
      </dl>
    </>
);
const FileComms = ({ onEject }: { onEject: () => void }) => (
    <>
      <h2>Hangar</h2>
      <dl className="pl-log">
        <div><dt><a href="https://github.com/nick-delirium/dolly" rel="noopener">dolly</a><span>Tool, open source</span></dt><dd>Task memory for AI coding agents: a board, a decision log and versioned specs kept as Markdown in the repo, so the next session picks up where the last one stopped.</dd></div>
        <div><dt><a href="https://nick-delirium.github.io/aurora/" rel="noopener">Aurora</a><span>Curio, in the browser</span></dt><dd>Generative wallpapers. Grainy gradients drawn on the GPU under glass that refracts the image behind it.</dd></div>
        <div><dt><a href="https://github.com/nick-delirium/disk-check" rel="noopener">Disk Check</a><span>Tool, for a Mac</span></dt><dd>Shows what fills a Mac's disk and clears it out safely. Live treemap, cleanup hints, a Trash with undo.</dd></div>
        <div><dt><a href="https://github.com/nick-delirium/lemmy-fennec" rel="noopener">Arctius</a><span>Reader, for a phone</span></dt><dd>A mobile client for Lemmy, the decentralised link aggregator.</dd></div>
        <div><dt><a href="https://nick-delirium.github.io/notalearn/" rel="noopener">Notation Quest</a><span>Game, in the browser</span></dt><dd>Teaches chess notation by play.</dd></div>
      </dl>

      <h2>Loadout</h2>
      <table className="pl-table pl-table-cols">
        <thead>
          <tr><th>Bay</th><th>Mounted</th><th>In reserve</th></tr>
        </thead>
        <tbody>
          <tr><td>Code</td><td>TypeScript, JavaScript</td><td>Go, Swift, Dart, Python</td></tr>
          <tr><td>Interface</td><td>React, MobX, Tailwind</td><td>Svelte, Solid, Vue, WebGL</td></tr>
          <tr><td>Mobile</td><td>React Native</td><td>Flutter, iOS</td></tr>
          <tr><td>Tooling</td><td>Vite, Bun, Playwright, GitHub Actions</td><td>Docker</td></tr>
          <tr><td>Server</td><td>Node</td><td>ClickHouse, Kafka</td></tr>
          <tr><td>AI</td><td>Claude Code, MCP</td><td>Codex, transformers.js</td></tr>
          <tr><td>Comms</td><td>English, Russian</td><td>A little French</td></tr>
        </tbody>
      </table>

      <h2>Off duty</h2>
      <p>EVE Online and sim racing when I have an evening free. Otherwise: books, anime, films and watchmaking. Trained as a chemical engineer: Saint Petersburg State Institute of Technology, 2014 to 2018.</p>

      <h2>Open channel</h2>
      <p>Open to senior frontend and AI engineering roles in Paris.</p>
      <p className="pl-actions">
        <Mail>Send an email</Mail>
        <a className="eu-btn" href="https://github.com/nick-delirium" rel="noopener">GitHub</a>
      </p>
      <div className="pl-eject">
        <button type="button" className="eu-btn pl-eject-btn" data-variant="emergency" onClick={onEject}>Emergency eject</button>
      </div>
    </>
);

function App() {
  const [theme, setTheme] = useState<EvaTheme>(() => {
    try {
      const t = localStorage.getItem(THEME_KEY);
      return t === "original" ? "original" : "modern";
    } catch {
      return "modern";
    }
  });
  const [level, setLevel] = useState<Level>("standby");
  const [eject, setEject] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const levelRef = useRef<Level>("standby");
  levelRef.current = level;
  useEffect(() => startFileFx(() => levelRef.current), []);
  // confirmed: the alarm wall fills the screen, then the pilot is out
  const launch = () => {
    setConfirm(false);
    setEject(true);
    setTimeout(() => {
      location.href = "/worlds/";
    }, 2600);
  };
  useEffect(() => {
    // coming back with the browser's Back button restores the page as it was left: clear the wall
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setEject(false);
    };
    addEventListener("pageshow", back);
    return () => removeEventListener("pageshow", back);
  }, []);
  const [notice, setNotice] = useState<{ k: number; n: number } | null>(null);
  const seen = useRef(0);
  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}
  }, [theme]);

  // the section of the file under the reader's eye sets the alert level
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const rows = [...document.querySelectorAll<HTMLElement>(".pl-row")];
      const eye = innerHeight * 0.45;
      let i = rows.findIndex((r) => r.getBoundingClientRect().bottom > eye);
      if (i < 0 || scrollY + innerHeight >= document.documentElement.scrollHeight - 4) i = rows.length - 1;
      const k = Math.min(i, ORDER.length - 1);
      // a rise in level is announced with a notice under the bar; coming back down is quiet
      if (k > seen.current) setNotice({ k, n: Date.now() });
      else if (k < seen.current) setNotice(null);
      seen.current = k;
      setLevel(ORDER[k]);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    read();
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(id);
  }, [notice]);

  const sync = useMemo(() => {
    const p = syncPreset(level);
    return { ...p, channels: p.channels.map((c, i) => ({ ...c, label: LINKS[i] ?? c.label })) };
  }, [level]);
  const map = useMemo(() => systemMapFail(SYSTEMS, FAILED[level]), [level]);
  const held = 8 - FAILED[level].length;
  const hot = level === "critical" || level === "berserk";
  const phase = { standby: 6, contact: 14, critical: 27, berserk: 41 }[level];
  const plate = {
    standby: { tone: "neutral" as const, label: "PATTERN BLUE", jp: "青" },
    contact: { tone: "warn" as const, label: "CONTACT", jp: "接触" },
    critical: { tone: "alert" as const, label: "CRITICAL", jp: "危機" },
    berserk: { tone: "alert" as const, label: "BERSERK", jp: "暴走" },
  }[level];

  return (
    <EvaShell theme={theme} className="pl-shell">
      <EvaPostLayer theme={theme} />
      <div data-level={level} className="pl-level">
        <header className="eu-dash-bar pl-bar">
          <div className="eu-dash-bar-left">
            <button type="button" className="eu-btn pl-back" data-variant="emergency" onClick={() => setConfirm(true)}>Eject</button>
            <span className="eu-dash-jp" aria-hidden="true">操縦者</span>
            <strong className="pl-unit-name">DELIRIUM</strong>
            <EvaStatusPlate className="pl-plate" tone={plate.tone} label={plate.label} labelJp={plate.jp} />
          </div>
          <div className="eu-dash-bar-right">
            <ActiveTime />
            <Seg label="Look" className="eu-theme-seg" items={THEMES} value={theme} onChange={setTheme} />
            <button type="button" className="pl-look" aria-label={`Look: ${theme}. Switch`} onClick={() => setTheme(theme === "modern" ? "original" : "modern")}>
              <span data-on={theme === "original"} />
              <span data-on={theme === "modern"} />
            </button>
          </div>
        </header>

        <main className="pl-main">
          <Row index={0} file={<FileIdentity />}>
            <div className="eu-dash-card pl-pad">
              <EvaWaveform
                phase={phase}
                speed={hot ? 1.8 : 1}
                title="RECORDER SIGNAL"
                readout={{ label: "OFFSET", unit: "°" }}
                height={460}
                ariaLabel="Recorder signal waveform"
              />
            </div>
          </Row>

          <Row index={1} file={<FileSortie focus={focus} setFocus={setFocus} />}>
            <div className="eu-dash-card">
              <EvaSystemMap {...map} plate={{ ...SYSTEMS.plate, result: { label: `${held}/8 ONLINE`, tone: held === 8 ? "ok" : "fail" } }} compact selected={focus} onSelect={(n) => setFocus(n && n.id !== "core" ? n.id : null)} aria-label="OpenReplay's frontend systems" />
            </div>
            <div className="eu-dash-card">
              <EvaAreaChart
                data={COMMITS}
                xKey="q"
                series={[{ key: "pilot", label: "DELIRIUM", tone: "amber" }, { key: "crew", label: "OTHER CONTRIBUTORS", tone: "grey" }]}
                stacked
                legend
                height={230}
                title="COMMITS"
                description={`${data.repo}, by quarter`}
              />
            </div>
          </Row>

          <Row index={2} file={<FileRecord />}>
            <div className="eu-dash-card">
              <EvaLineChart
                data={data.downloads}
                xKey="m"
                series={[{ key: "n", label: "DOWNLOADS", tone: "blue" }]}
                height={230}
                title="TRACKER DOWNLOADS"
                description={`${data.pkg} on npm, by month`}
                formatY={kilo}
              />
            </div>
            <div className="eu-dash-card pl-pad">
              <Wall level={level} />
            </div>
          </Row>

          <Row index={3} file={<FileComms onEject={() => setConfirm(true)} />}>
            <div className="eu-dash-card pl-sync">
              <EvaSyncBlock
                channels={sync.channels}
                scenario={sync.scenario}
                threshold={sync.threshold}
                duration={sync.duration}
                title="SYNCHRONISATION"
                titleJp="同期"
                source="OPENREPLAY · SYSTEM LINKS"
              />
            </div>
            <div className="eu-dash-card">
              <EvaHexField
                className="pl-hex"
                mode={hot ? "breach" : "operation"}
                intensity={{ standby: 72, contact: 82, critical: 92, berserk: 100 }[level]}
                title={hot ? "FIELD BREACHED" : "FIELD IN OPERATION"}
                nameplate="防壁"
                alarm={hot ? { line: "PATTERN", word: "BREACH" } : null}
                ariaLabel="Field monitor"
              />
            </div>
          </Row>
        </main>

        <div className="eu-toast-stack pl-toasts" role="status" aria-live="polite">
          {notice ? (
            <div key={notice.n} className="eu-toast" data-variant={notice.k >= 2 ? "emergency" : undefined}>
              <span className="eu-toast-jp" aria-hidden="true">{NOTICES[notice.k].jp}</span>
              <span className="eu-toast-msg">{NOTICES[notice.k].msg}</span>
              <button type="button" className="eu-toast-x" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
            </div>
          ) : null}
        </div>

        <AlertDialog open={confirm} onOpenChange={setConfirm}>
          <AlertDialogBackdrop className="eu-dialog-backdrop" />
          <AlertDialogContent className="eu-dialog pl-eject-dialog" data-variant="emergency">
            <div className="eu-dialog-hazard" aria-hidden="true" />
            <div className="eu-dialog-inner">
              <div className="pl-warn" aria-hidden="true">
                <span className="eu-dialog-jp">緊急脱出</span>
                <span className="pl-warn-tag">WARNING</span>
              </div>
              <AlertDialogTitle className="eu-dialog-title">Emergency eject</AlertDialogTitle>
              <AlertDialogDescription className="eu-dialog-desc">
                All links will be severed. The pilot leaves this world.
                <span className="pl-warn-line">THIS CANNOT BE ABORTED ONCE CONFIRMED</span>
              </AlertDialogDescription>
              <div className="eu-dialog-actions">
                <AlertDialogClose className="eu-btn">Abort</AlertDialogClose>
                <button type="button" className="eu-btn pl-go" data-variant="emergency" onClick={launch}>Confirm eject</button>
              </div>
            </div>
            <div className="eu-dialog-hazard" aria-hidden="true" />
          </AlertDialogContent>
        </AlertDialog>

        <EvaEmergency open={eject} onOpenChange={setEject} label="EJECT" code="DLR-08" message="Cockpit block released." dismissible={false} />
      </div>
    </EvaShell>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
