// Plain-text exports of the CV, generated from index.html so they never drift from the page:
// cv.txt for people (curl-able, fixed width) and llms.txt for agents (https://llmstxt.org).
// The real name never appears: the page only ever carries the handle, and so do these.
import { parseHTML } from "linkedom";

const SITE = "https://nick-delirium.github.io/";
const W = 78;

const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
const txt = (el) => clean(el?.textContent);

/** greedy word wrap with a hanging indent */
function wrap(text, indent = "", first = indent, width = W) {
  const out = [];
  let line = first;
  for (const word of clean(text).split(" ")) {
    if (line.trim() && (line + word).length > width) {
      out.push(line.trimEnd());
      line = indent;
    }
    line += word + " ";
  }
  if (line.trim()) out.push(line.trimEnd());
  return out.join("\n");
}
const rule = (title) => `\n${("── " + title + " ").padEnd(W, "─")}\n`;
const abs = (href) => (href && !/^(https?:|mailto:)/.test(href) ? new URL(href, SITE).href : href);

function extract(html) {
  const { document: d } = parseHTML(html);
  const $ = (s, r = d) => r.querySelector(s);
  const $$ = (s, r = d) => [...r.querySelectorAll(s)];
  const mail = $(".js-mail");
  // status pills ("live", "new") read as separate words, not glued to the meta before them
  for (const st of $$(".state")) st.textContent = " · " + st.textContent;
  // links inside prose keep their target in plain text: "how it works (https://…)"
  for (const a of $$(".job-impact a, .hero-pitch a")) {
    const href = abs(a.getAttribute("href"));
    if (!a.textContent.includes(href.replace(/^https?:\/\//, "").replace(/\/$/, ""))) a.textContent = `${a.textContent} (${href})`;
  }
  return {
    logo: $(".boot-logo")?.textContent.replace(/^\n+|\s+$/g, "") || "",
    role: txt($(".hero-role")),
    status: txt($(".status")),
    lede: txt($(".hero-lede")),
    pitch: txt($(".hero-pitch")),
    facts: $$(".facts li").map(txt),
    now: { lead: txt($("#now .lead")), entries: $$("#now .entry").map((e) => ({ name: txt($(".entry-name", e)), meta: txt($(".entry-meta", e)), body: txt($(".entry-body p", e)), href: $(".entry-name a", e)?.href })) },
    jobs: $$(".exp-slides > .job:not(.job-dive):not(.job-earlier)").map((j) => ({
      co: txt($(".job-co", j)),
      href: $(".job-co a", j)?.href,
      role: txt($(".job-role", j)),
      when: [txt($(".job-when span", j)), txt($(".job-when i", j)), txt($(".job-when em", j))].filter(Boolean).join(" · "),
      impact: txt($(".job-impact", j)),
      list: $$(".job-list li", j).map(txt),
    })),
    timeline: $$(".timeline-log li").map((li) => [txt($("time", li)), txt($("p", li))]),
    shares: $$(".dive-facts li").map(txt),
    earlier: $$(".job-earlier .mini").map((m) => ({
      co: txt($(".mini-co", m)),
      role: txt($(".mini-when b", m)),
      when: txt($(".mini-when span", m)),
      impact: txt($(".mini-impact", m)),
      list: $$(".mini-list li", m).map(txt),
    })),
    projects: $$(".cards .card:not(.card-more)").map((c) => ({ name: txt($(".card-name", c)), href: abs($(".card-name a", c)?.href), desc: txt($(".card-desc", c)), meta: txt($(".card-meta", c)) })),
    stack: $$(".stack-row").map((r) => ({
      k: txt($(".stack-k", r)),
      tags: $$("li", r).map((li) => txt(li) + (li.classList.contains("t1") ? "*" : li.classList.contains("t3") ? "°" : "")),
    })),
    degree: [txt($(".degree h3")), txt($(".degree p"))],
    certs: $$(".certs li").map(txt),
    eduLead: txt($("#edu .lead")),
    hobbies: $$(".hobbies > li").map((li) => [txt($(".hb-k", li)), $$(".hb-t", li).length ? $$(".hb-t", li).map(txt).join(", ") : txt($(".hb-v", li))]),
    contact: {
      mail: mail ? `${mail.dataset.u} [at] ${mail.dataset.d}` : "",
      links: $$("#contact a.contact-line:not(.js-mail)").map((a) => [txt($(".cl-k", a)), txt($(".cl-v", a)), a.href]),
    },
  };
}

export function cvText(html, { extraLinks = [] } = {}) {
  const c = extract(html);
  const o = [];
  o.push(c.logo, "", `delirium · ${c.role}`, wrap(c.status, "  ", "● "), "", wrap(c.lede), "", wrap(c.pitch), "");
  for (const f of c.facts) o.push("  ▸ " + f);

  o.push(rule("CONTACT"), `  mail      ${c.contact.mail}`);
  for (const [k, v] of c.contact.links) o.push(`  ${k.padEnd(9)} ${v}`);
  o.push(`  web       ${SITE}`);
  for (const [label, url] of extraLinks) o.push(`  ${label.padEnd(9)} ${url}`);

  o.push(rule("NOW"), wrap(c.now.lead), "");
  for (const e of c.now.entries) o.push(`  ${e.name} — ${e.meta}${e.href ? "  " + e.href : ""}`, wrap(e.body, "    ", "    "), "");

  o.push(rule("EXPERIENCE"));
  c.jobs.forEach((j, i) => {
    o.push(`${j.co} — ${j.role}`, `  ${j.when}`, wrap(j.impact, "  ", "  "));
    for (const li of j.list) o.push(wrap(li, "    ", "  - "));
    o.push("");
    // the year-by-year timeline belongs to the first (current) role
    if (i === 0 && c.timeline.length) {
      o.push(wrap(`Year by year (${c.shares.join(", ")}):`, "    ", "  "));
      for (const [t, p] of c.timeline) o.push(wrap(p, "            ", `    ${t.padEnd(8)}`));
      o.push("");
    }
  });
  for (const e of c.earlier) {
    o.push(`${e.co} — ${e.role}`, `  ${e.when} · Saint Petersburg`, wrap(e.impact, "  ", "  "));
    for (const li of e.list) o.push(wrap(li, "    ", "  - "));
    o.push("");
  }

  o.push(rule("PROJECTS"));
  for (const p of c.projects) o.push(`  ${p.name}  ·  ${p.meta}${p.href ? `\n    ${p.href}` : ""}`, wrap(p.desc, "    ", "    "), "");

  o.push(rule("STACK"), "  * daily   ° have used   (no mark: comfortable)", "");
  for (const r of c.stack) o.push(wrap(r.tags.join(", "), "              ", `  ${r.k.padEnd(12)}`));

  o.push(rule("EDUCATION"), `  ${c.degree[0]}`, wrap(c.degree[1], "  ", "  "));
  for (const cert of c.certs) o.push(`  ▸ ${cert}`);
  o.push("", wrap(c.eduLead));

  o.push(rule("OFF-DUTY"));
  for (const [k, v] of c.hobbies) o.push(wrap(v, "                      ", `  ${k.padEnd(20)}`));

  o.push("", "".padEnd(W, "─"), `  generated from ${SITE} · every frame is text`, "");
  return o.join("\n");
}

export function llmsText(html, { pages = [] } = {}) {
  const c = extract(html);
  const o = [];
  o.push("# delirium", "", `> ${c.role.replace(/\s*·\s*/, " in ")}. ${c.pitch} ${c.status}.`, "");
  o.push("Key facts:");
  for (const f of c.facts) o.push(`- ${f}`);
  o.push("", "## CV", "", `- [Full CV as plain text](${SITE}cv.txt): experience, projects, stack, education and contact`);
  for (const [label, url, note] of pages) o.push(`- [${label}](${url}): ${note}`);
  o.push("", "## Experience", "");
  c.jobs.forEach((j, i) => {
    o.push(`- ${j.co}, ${j.role} (${j.when}): ${j.impact}`);
    if (i === 0) {
      for (const li of j.list) o.push(`  - ${li}`);
      if (c.shares.length) o.push(`  - Share of the codebase: ${c.shares.join(", ")}`);
    }
  });
  for (const e of c.earlier) o.push(`- ${e.co}, ${e.role} (${e.when}, Saint Petersburg): ${e.impact}`);
  o.push("", "## Projects", "");
  for (const p of c.projects) o.push(p.href ? `- [${p.name}](${p.href}): ${p.desc}` : `- ${p.name}: ${p.desc}`);
  o.push("", "## Contact", "", `- Email: ${c.contact.mail}`);
  const NAMES = { github: "GitHub", linkedin: "LinkedIn" };
  for (const [k, v, href] of c.contact.links) o.push(`- ${NAMES[k] || k}: [${v}](${href})`);
  o.push("");
  return o.join("\n");
}
