// Visit log for kayzee-work: tells /api/v that someone opened the page, and later what they opened.
// No cookies and nothing saved on the visitor's device. Also reports problems (errors, failed pictures/videos,
// rage and dead clicks), the part of the page they left on and the load time.
(() => {
  if (window.top !== window) return;            // a page shown inside the side panel is part of the same visit
  if (/^(localhost|127\.|\[::1\])/.test(location.host)) return;
  const t0 = Date.now(), opens = [];
  let id = null, sent = 0, lastSig = "", maxScroll = 0;
  const q = new URLSearchParams(location.search);
  const utm = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "ref", "from"].filter(k => q.get(k)).map(k => k + "=" + q.get(k)).join("&");
  const c = navigator.connection || {};
  const nav = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0] || {}).type || "";
  const body = {
    path: location.pathname, hash: location.hash, query: location.search.slice(0, 300), ref: document.referrer, utm, title: document.title,
    lang: navigator.language, langs: (navigator.languages || []).join(","), tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    screen: screen.width + "x" + screen.height, view: innerWidth + "x" + innerHeight, dpr: devicePixelRatio || 1, touch: navigator.maxTouchPoints || 0,
    conn: c.effectiveType || "", mem: navigator.deviceMemory || null, cores: navigator.hardwareConcurrency || null,
    dark: matchMedia("(prefers-color-scheme: dark)").matches, nav,
  };
  const post = (data, beacon) => {
    const json = JSON.stringify(data);
    if (beacon && navigator.sendBeacon) return navigator.sendBeacon("/api/v", new Blob([json], {type: "application/json"}));
    return fetch("/api/v", {method: "POST", headers: {"content-type": "application/json"}, body: json, keepalive: true});
  };
  post(body).then(r => r.ok ? r.json() : null).then(j => { if (j) id = j.id; }).catch(() => {});
  const secs = () => Math.round((Date.now() - t0) / 1000);

  // ---- problems: things that broke or confused the visitor ----
  // k: "js" (script error), "load" (picture/video/frame that failed), "rage" (3 fast clicks on one spot),
  //    "dead" (clicked something that does nothing)
  const probs = [];
  const addProb = (k, v) => { if (probs.length < 40) probs.push({t: secs(), k, v: String(v).slice(0, 200)}); };
  const desc = el => {
    if (!el || !el.tagName) return "?";
    const txt = (el.getAttribute("aria-label") || el.alt || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 50);
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/)[0] : "";
    const sec = el.closest && el.closest("section");
    const where = sec ? " in " + (sec.id || sec.dataset.act || sec.getAttribute("aria-label") || sec.className.split(" ")[0] || "section") : "";
    return el.tagName.toLowerCase() + (el.id ? "#" + el.id : cls) + (txt ? ' "' + txt + '"' : "") + where;
  };
  addEventListener("error", e => {
    const t = e.target;
    if (t && t !== window && t.tagName) return addProb("load", t.tagName.toLowerCase() + " " + String(t.currentSrc || t.src || t.href || "").replace(location.origin, ""));
    if (e.message) addProb("js", e.message + (e.filename ? " @ " + e.filename.replace(location.origin, "") + ":" + e.lineno : ""));
  }, true);
  addEventListener("unhandledrejection", e => addProb("js", "Promise: " + ((e.reason && e.reason.message) || e.reason)));
  let down = {x: 0, y: 0}, clicks = [], dead = 0;
  addEventListener("pointerdown", e => { down = {x: e.clientX, y: e.clientY}; }, true);
  document.addEventListener("click", e => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return; // a drag, not a click
    const now = Date.now();
    clicks = clicks.filter(c => now - c.at < 800 && Math.hypot(c.x - e.clientX, c.y - e.clientY) < 40);
    clicks.push({at: now, x: e.clientX, y: e.clientY});
    if (clicks.length === 3) addProb("rage", desc(e.target));
    const live = e.target.closest && e.target.closest("a,button,input,select,textarea,label,summary,video,iframe,dialog,[role=button],[tabindex],[data-id],[data-key]");
    if (!live && dead < 15 && clicks.length === 1 && getComputedStyle(e.target).cursor !== "pointer") { dead++; addProb("dead", desc(e.target)); }
  }, true);

  // ---- which part of the page they were looking at when they left ----
  const lookingAt = () => {
    const mid = innerHeight / 2;
    const sec = [...document.querySelectorAll("main > section, main > div")].find(x => { const r = x.getBoundingClientRect(); return r.top <= mid && r.bottom >= mid; });
    return sec ? (sec.id || sec.dataset.act || sec.getAttribute("aria-label") || sec.className.split(" ")[0] || "") : "";
  };
  const loadMs = () => { const n = performance.getEntriesByType && performance.getEntriesByType("navigation")[0]; return n && n.loadEventEnd ? Math.round(n.loadEventEnd) : null; };

  // k: "item" (a piece opened in the side panel), "link" (a link that leaves the site), "tour", "contact"
  window.kwTrack = (k, v) => { if (opens.length < 60) opens.push({t: secs(), k, v: String(v).slice(0, 160)}); };
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    const u = a.href || "";
    if (/^mailto:/.test(u)) return window.kwTrack("link", "email");
    if (/^https?:/.test(u) && new URL(u).host !== location.host) window.kwTrack("link", u.replace(/^https?:\/\/(www\.)?/, "").split("?")[0]);
  }, true);
  addEventListener("scroll", () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    if (h > 0) maxScroll = Math.max(maxScroll, Math.min(100, Math.round(scrollY / h * 100)));
  }, {passive: true});
  const end = () => {
    if (!id || sent >= 4) return;
    const last = lookingAt();
    const sig = opens.length + ":" + maxScroll + ":" + probs.length + ":" + last;
    if (sent && sig === lastSig) return;
    lastSig = sig; sent++;
    post({id, end: true, secs: secs(), scroll: maxScroll, opens, probs, last, loadMs: loadMs()}, true);
  };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") end(); });
  addEventListener("pagehide", end);
})();
