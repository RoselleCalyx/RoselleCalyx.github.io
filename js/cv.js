/* The CV is composed from the same published content as the website:
   profile, biography, interests, education and papers come from their own pages,
   and only CV-only details (experience, skills, contact extras) live under `cv`.
   It waits for the complete cloud read, so a printed or generated PDF is current. */
(function () {
  "use strict";
  const root = document.getElementById("cv");
  if (!root) return;
  const api = window.SiteContent;
  const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const text = value => typeof value === "string" ? value.trim() : "";
  const safe = value => api ? api.url(value, { email: true }) : "";

  const sv = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    mail: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>'),
    phone: sv('<path d="M5 3h3.5l1.7 4.4-2.2 1.4a11 11 0 0 0 7.2 7.2l1.4-2.2L21 15.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>'),
    pin: sv('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>'),
    globe: sv('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>'),
    scholar: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3 1 9l11 6 9-4.9V17h2V9z"/><path fill="currentColor" d="M5 13.2v3.6C6.8 18.9 9.2 20 12 20s5.2-1.1 7-3.2v-3.6L12 17z"/></svg>`,
    linkedin: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.4 2H3.6A1.6 1.6 0 0 0 2 3.6v16.8A1.6 1.6 0 0 0 3.6 22h16.8a1.6 1.6 0 0 0 1.6-1.6V3.6A1.6 1.6 0 0 0 20.4 2zM8 19H5V9.5h3zM6.5 8.2a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5zM19 19h-3v-4.6c0-1.1 0-2.5-1.5-2.5S12.8 13 12.8 14.3V19h-3V9.5h2.8v1.3h.1a3.1 3.1 0 0 1 2.8-1.5c3 0 3.5 2 3.5 4.5z"/></svg>`,
    github: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .6a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.2-1.3-5.2-5.7 0-1.3.4-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.7.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.1v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .6z"/></svg>`,
    star4: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1c.5 6.4 4.6 10.5 11 11-6.4.5-10.5 4.6-11 11-.5-6.4-4.6-10.5-11-11 6.4-.5 10.5-4.6 11-11z"/></svg>`
  };
  // A quiet Saturn mark: the site's emblem, drawn as line art for print.
  const RINGS = `<svg class="cv-mark" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor">
    <circle cx="32" cy="32" r="11" stroke-width="1.4"/>
    <ellipse cx="32" cy="32" rx="27" ry="8.5" transform="rotate(-18 32 32)" stroke-width="1.1"/>
    <ellipse cx="32" cy="32" rx="22" ry="6.4" transform="rotate(-18 32 32)" stroke-width=".6" opacity=".6"/>
  </svg>`;

  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof content === "string") node.textContent = content;
    else if (Array.isArray(content)) node.append(...content.filter(Boolean));
    else if (content) node.append(content);
    return node;
  }
  function link(href, label, className) {
    const target = safe(href);
    if (!target) return el("span", className, label);
    const a = el("a", className, label);
    a.href = new URL(target, location.href).href;
    if (!target.startsWith("mailto:")) a.rel = "noopener";
    return a;
  }
  function section(title, ...children) {
    const content = children.flat().filter(Boolean);
    if (!content.length) return null;
    const head = el("h2", "cv-section-title");
    head.insertAdjacentHTML("afterbegin", ICON.star4);
    head.append(el("span", "", title));
    return el("section", "cv-section", [head, ...content]);
  }
  function entry({ title, date, sub, note, bullets }) {
    const head = el("div", "cv-entry-head", [el("h3", "cv-entry-title", title), date ? el("span", "cv-date", date) : null]);
    const meta = sub || note ? el("p", "cv-entry-sub", [sub ? el("span", "", sub) : null, note ? el("span", "cv-entry-note", note) : null]) : null;
    const list = bullets && bullets.length ? el("ul", "cv-bullets", bullets.map(item => el("li", "", item))) : null;
    return el("article", "cv-entry", [head, meta, list]);
  }

  // Author names are matched loosely: "Chen Jia", "Chen Jia*", "C. Jia" and "C Jia".
  const plainName = value => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[*†‡§¶#]/g, "").replace(/[.,]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  function isOwner(author, name) {
    const a = plainName(author), n = plainName(name);
    if (!a || !n) return false;
    if (a === n) return true;
    const parts = n.split(" "), last = parts[parts.length - 1];
    return a === parts[0][0] + " " + last || a === parts.map(part => part[0]).slice(0, -1).join("") + " " + last;
  }
  function role(authors, name) {
    const index = authors.findIndex(author => isOwner(author, name));
    if (index < 0) return "";
    const marked = /\*/.test(authors[index]);
    if (marked && authors.slice(0, index).every(author => /\*/.test(author))) return "Co-first author";
    return index === 0 ? "First author" : "";
  }
  const LINK_LABELS = { pdf: "PDF", code: "Code", project: "Paper", data: "Data" };
  function publication(paper, number, name) {
    const authors = el("p", "cv-pub-authors");
    paper.authors.forEach((author, index) => {
      if (index) authors.append(", ");
      authors.append(isOwner(author, name) ? el("strong", "cv-me", author) : author);
    });
    const venue = text(paper.venue), year = paper.year ? String(paper.year) : "";
    const where = el("p", "cv-pub-venue", [venue || year ? el("span", "", venue + (venue && year && !venue.includes(year) ? ", " : "") + (venue.includes(year) ? "" : year)) : null]);
    const tags = [role(paper.authors, name), text(paper.cvNote), paper.type === "preprint" && !/arxiv|preprint|review/i.test(venue + " " + (paper.cvNote || "")) ? "Preprint" : ""].filter(Boolean);
    // Tags travel together, so a long venue never strands a single link.
    const group = el("span", "cv-tags", tags.map(tag => el("span", "cv-tag", tag)));
    for (const [key, label] of Object.entries(LINK_LABELS)) {
      if (paper.links && safe(paper.links[key])) group.append(link(paper.links[key], label, "cv-tag cv-tag-link"));
    }
    if (group.childNodes.length) where.append(group);
    return el("li", "cv-pub", [el("span", "cv-pub-num", "[" + number + "]"), el("div", "", [el("p", "cv-pub-title", paper.title), authors, where])]);
  }

  // Education detail reads "Institution. Description." on the website;
  // the CV shows the institution as its own line when that shape is used.
  function splitDetail(detail) {
    const value = text(detail), match = /^([^.]+(?:\([^)]*\))?)\.\s+(.+)$/.exec(value);
    return match ? [match[1].trim(), match[2].trim()] : [value, ""];
  }

  function render(data) {
    const { site, home, cv, papers, updatedAt } = data, name = text(site.name) || "Curriculum Vitae";
    document.title = name + " · Curriculum Vitae";
    const headline = text(cv.headline) || [text(site.role), text(site.affiliation)].filter(Boolean).join(" · ");
    const contact = [
      site.email && [ICON.mail, link("mailto:" + site.email, site.email)],
      cv.phone && [ICON.phone, link("tel:" + cv.phone.replace(/[^\d+]/g, ""), cv.phone)],
      (cv.address || site.location) && [ICON.pin, el("span", "", cv.address || site.location)],
      cv.website && [ICON.globe, link(cv.website, cv.website.replace(/^https?:\/\//, "").replace(/\/$/, ""))],
      site.links?.scholar && [ICON.scholar, link(site.links.scholar, "Google Scholar")],
      site.links?.github && [ICON.github, link(site.links.github, site.links.github.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))],
      site.links?.linkedin && /linkedin\.com\/in\//.test(site.links.linkedin) && [ICON.linkedin, link(site.links.linkedin, "LinkedIn")]
    ].filter(Boolean).map(([icon, node]) => { const li = el("li", "", node); li.insertAdjacentHTML("afterbegin", icon); return li; });

    const header = el("header", "cv-head", [
      el("div", "cv-id", [el("h1", "cv-name", name), headline ? el("p", "cv-headline", headline) : null]),
      el("ul", "cv-contact", contact)
    ]);
    header.firstChild.insertAdjacentHTML("afterend", RINGS);

    const summary = text(cv.summary) ? cv.summary.split(/\n+/) : (home.bio || []);
    const interests = (home.interests || []).filter(Boolean);
    const profile = section("Profile",
      summary.filter(text).map(paragraph => el("p", "cv-summary", paragraph)),
      interests.length ? el("p", "cv-interests", [el("span", "cv-label", "Research interests"), ...interests.map(item => el("span", "cv-chip", item))]) : null);

    const education = section("Education", (home.education || []).filter(item => text(item.title)).map(item => {
      const [institution, description] = splitDetail(item.detail);
      return entry({ title: item.title, date: text(item.date).replace(/\s+to\s+/i, " – "), sub: institution, note: description, bullets: (item.notes || []).filter(text) });
    }));

    const experience = section("Research experience", (cv.experience || []).filter(item => text(item.title)).map(item =>
      entry({ title: item.title, date: item.date, sub: item.org, note: item.note, bullets: (item.bullets || []).filter(text) })));

    const shown = papers.filter(paper => paper && paper.published !== false && text(paper.title) && paper.type !== "project" && (cv.publications !== "selected" || paper.selected))
      .map((paper, order) => ({ paper, order })).sort((a, b) => (b.paper.year || 0) - (a.paper.year || 0) || a.order - b.order).map(item => item.paper);
    const equal = shown.some(paper => paper.authors.some(author => /\*/.test(author)));
    const publications = section(cv.publications === "selected" ? "Selected publications" : "Publications",
      shown.length ? el("ol", "cv-pubs", shown.map((paper, index) => publication(paper, shown.length - index, name))) : null,
      shown.length && equal ? el("p", "cv-footnote", "* Equal contribution.") : null);

    const additional = section("Additional information", (cv.additional || []).filter(item => text(item.label) && text(item.text)).length
      ? el("dl", "cv-facts", cv.additional.filter(item => text(item.label) && text(item.text)).flatMap(item => [el("dt", "", item.label), el("dd", "", item.text)])) : null);

    const stamp = updatedAt ? new Date(updatedAt) : null;
    const updated = stamp && Number.isFinite(stamp.getTime()) ? stamp.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) : "";
    root.replaceChildren(header, ...[profile, education, experience, publications, additional].filter(Boolean));
    root.removeAttribute("aria-busy");

    // Running footer on every printed page (Chrome supports @page margin boxes).
    const css = value => '"' + value.replace(/["\\]/g, "\\$&").replace(/[\r\n]+/g, " ") + '"';
    document.getElementById("cv-page-style").textContent =
      `@page { @bottom-left { content: ${css(name + " · Curriculum Vitae" + (updated ? " · " + updated : ""))}; } }`;
    const status = document.getElementById("cvUpdated");
    if (status) status.textContent = updated ? "Updated " + updated : "";
  }

  async function load() {
    // The startup snapshot may be a cache; the full read decides what is current.
    const fresh = api ? await api.refreshed : null;
    if (fresh && fresh.revision >= api.revision) api.apply(fresh.content);
    const source = fresh ? "cloud" : api ? api.source : "static";
    let defaults = {};
    try {
      const response = await fetch("data/site-defaults.json?v=20261101-cv1", { cache: "no-cache" });
      if (response.ok) defaults = await response.json();
    } catch (_) { /* The published content alone is enough to render. */ }
    const home = { ...defaults.home, ...window.HOME_CONTENT };
    // Until CV details are first published, education keeps the checked-in
    // CV notes for entries that still share the same title.
    if (!window.CV_CONTENT && Array.isArray(home.education) && Array.isArray(defaults.home?.education)) {
      home.education = home.education.map(item => {
        const base = defaults.home.education.find(other => other.title === item.title);
        return base && Array.isArray(base.notes) && !item.notes ? { ...item, notes: base.notes, detail: text(item.detail) ? item.detail : base.detail } : item;
      });
    }
    render({
      site: { ...defaults.site, ...window.SITE, links: { ...defaults.site?.links, ...window.SITE?.links } },
      home,
      cv: { ...defaults.cv, ...window.CV_CONTENT },
      papers: (window.PAPERS || defaults.papers || []).filter(record).map(paper => ({ ...paper, authors: Array.isArray(paper.authors) ? paper.authors : [] })),
      updatedAt: (fresh && fresh.updatedAt) || (api && api.updatedAt) || null
    });
    await document.fonts?.ready;
    document.documentElement.dataset.cvSource = source;
    document.documentElement.dataset.cvState = "ready";
  }

  document.getElementById("cvPrint")?.addEventListener("click", () => window.print());
  load().catch(error => {
    console.error("CV could not be composed:", error);
    root.replaceChildren(el("p", "cv-error", "The CV could not be loaded. Please refresh the page."));
    document.documentElement.dataset.cvState = "error";
  });
})();
