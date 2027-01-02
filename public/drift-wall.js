(() => {
  "use strict";

  const VERIFIED_ORDER = [
    "creative-C6RGxBroJ7Q",
    "creative-C5gN_f3Ic1X",
    "creative-C5TFXY8oQWS",
    "creative-C4vhYPzI90R",
    "creative-C4lN4PvItCU",
    "creative-CteFPLbJkn1",
    "creative-C5qoX3ro17z",
    "creative-C8E35KgIdot",
    "creative-C8PbwdkIpWc",
    "creative-C9YCibco3Xz",
    "creative-C9z1b4DoIrj",
    "creative-C_qlkgEIG26",
    "yearbook-2024",
    "yearbook-2025",
    "kayzee-moon",
    "grief",
  ];

  function buildItems() {
    const lookup = new Map();
    if (typeof S === "undefined" || !Array.isArray(S)) return [];
    for (const [sec, , rows] of S) {
      if (sec !== "creative" && sec !== "video") continue;
      for (const row of rows || []) {
        const key = row[5];
        if (!VERIFIED_ORDER.includes(key) || lookup.has(key)) continue;
        const [w, h] = (typeof THUMB_WH !== "undefined" && THUMB_WH[key]) || [880, 1100];
        lookup.set(key, {
          id: row[0],
          index: String(lookup.size + 1).padStart(2, "0"),
          title: row[1],
          desc: row[2] || "",
          marker: row[3] || (sec === "video" ? "Video" : "Creative"),
          url: row[4] || "#",
          thumb: key,
          src: `thumbs/${key}.jpg`,
          via: row[6] || "",
          w,
          h,
        });
      }
    }
    return VERIFIED_ORDER.map((k, i) => {
      const item = lookup.get(k);
      return item ? { ...item, index: String(i + 1).padStart(2, "0") } : null;
    }).filter(Boolean);
  }

  window.DriftWallData = { VERIFIED_ORDER, buildItems };
})();

(function initDriftWall() {
  "use strict";

  const ANGLES = {
    lab: { tilt: 16, turn: -14, roll: 0, persp: 1200 },
    tilt: { tilt: 28, turn: -24, roll: 4, persp: 980 },
    flat: { tilt: 0, turn: 0, roll: 0, persp: 1600 },
  };
  const SPEEDS = [38, 46, 32, 52, 41];

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, ch => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  function makeTile(item, idx, onOpen) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dw-tile";
    btn.dataset.idx = String(idx);
    btn.setAttribute("aria-label", `Open ${item.title} (${item.marker})`);
    btn.innerHTML =
      `<img src="${esc(item.src)}" alt="${esc(item.title)}" decoding="async">` +
      `<div class="dw-tile-cap"><span>${esc(item.title)}</span><span>${esc(item.index)}</span></div>`;
    btn.addEventListener("click", () => onOpen(idx, btn));
    return btn;
  }

  window.mountDriftWall = function mountDriftWall(items) {
    const wall = document.getElementById("dw-wall");
    const stage = document.getElementById("dw-stage");
    if (!wall || !stage || !items.length) return null;

    const colCount = 5;
    const cols = [];
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = {
      paused: reduced,
      dir: 1,
      mono: true,
      angle: "lab",
      boost: 0,
      px: 0,
      py: 0,
      tx: 0,
      ty: 0,
      raf: 0,
      lastTs: 0,
      hovered: false,
      modalIdx: -1,
      returnFocus: null,
    };

    wall.classList.toggle("is-mono", state.mono);

    const openModal = (idx, trigger) => {
      if (window.__dwOpenInspector) window.__dwOpenInspector(idx, trigger);
    };

    for (let c = 0; c < colCount; c++) {
      const col = document.createElement("div");
      col.className = "dw-col";
      const track = document.createElement("div");
      track.className = "dw-track";

      // Stagger items per column and duplicate once for seamless vertical loop across tall viewports
      const seq = [];
      const count = 8;
      for (let i = 0; i < count; i++) {
        seq.push((c * 3 + i * 2) % items.length);
      }
      for (const idx of [...seq, ...seq]) {
        track.appendChild(makeTile(items[idx], idx, openModal));
      }

      col.appendChild(track);
      wall.appendChild(col);
      cols.push({
        track,
        sign: c % 2 === 0 ? -1 : 1,
        speed: SPEEDS[c % SPEEDS.length],
        offset: c * 90,
        halfH: 0,
      });
    }

    const measure = () => {
      for (const col of cols) {
        col.halfH = Math.max(1, col.track.scrollHeight / 2);
        col.offset = ((col.offset % col.halfH) + col.halfH) % col.halfH;
      }
    };
    measure();
    window.addEventListener("resize", measure, { passive: true });

    const applyAngle = () => {
      const a = ANGLES[state.angle] || ANGLES.lab;
      const root = document.documentElement.style;
      root.setProperty("--dw-tilt", `${a.tilt}deg`);
      root.setProperty("--dw-turn", `${a.turn}deg`);
      root.setProperty("--dw-roll", `${a.roll}deg`);
      root.setProperty("--dw-persp", `${a.persp}px`);
    };
    applyAngle();

    const tick = ts => {
      if (!state.lastTs) state.lastTs = ts;
      const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
      state.lastTs = ts;

      state.px += (state.tx - state.px) * Math.min(1, dt * 5.2);
      state.py += (state.ty - state.py) * Math.min(1, dt * 5.2);
      wall.style.setProperty("--px-x", `${(state.px * 8).toFixed(2)}deg`);
      wall.style.setProperty("--px-y", `${(-state.py * 6).toFixed(2)}deg`);

      const moveMult = state.paused ? 0 : (state.hovered ? 0.25 : 1);
      state.boost *= Math.exp(-dt * 4.5);

      for (const col of cols) {
        const vel = col.sign * state.dir * (col.speed * moveMult + state.boost);
        col.offset = ((col.offset + vel * dt) % col.halfH + col.halfH) % col.halfH;
        col.track.style.transform = `translate3d(0, ${(-col.offset).toFixed(1)}px, 0)`;
      }

      state.raf = requestAnimationFrame(tick);
    };

    stage.addEventListener("pointerenter", () => { state.hovered = true; });
    stage.addEventListener("pointerleave", () => {
      state.hovered = false;
      state.tx = 0;
      state.ty = 0;
    });

    window.addEventListener("pointermove", e => {
      if (reduced) return;
      state.tx = (e.clientX / window.innerWidth) * 2 - 1;
      state.ty = (e.clientY / window.innerHeight) * 2 - 1;
      const coord = document.getElementById("dw-coords");
      if (coord) {
        coord.textContent = `${String(Math.round(e.clientX)).padStart(4, "0")} / ${String(Math.round(e.clientY)).padStart(4, "0")}`;
      }
    }, { passive: true });

    window.addEventListener("wheel", e => {
      if (document.querySelector(".dw-modal.open")) return;
      state.boost = Math.max(-280, Math.min(280, state.boost + e.deltaY * 0.45));
    }, { passive: true });

    let lastTouchY = null;
    stage.addEventListener("touchstart", e => {
      lastTouchY = e.touches[0]?.clientY ?? null;
    }, { passive: true });
    stage.addEventListener("touchmove", e => {
      if (lastTouchY === null || document.querySelector(".dw-modal.open")) return;
      const y = e.touches[0]?.clientY ?? lastTouchY;
      state.boost = Math.max(-240, Math.min(240, state.boost + (lastTouchY - y) * 1.4));
      lastTouchY = y;
    }, { passive: true });
    stage.addEventListener("touchend", () => { lastTouchY = null; }, { passive: true });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        cancelAnimationFrame(state.raf);
        state.raf = 0;
        state.lastTs = 0;
      } else if (!state.raf) {
        state.raf = requestAnimationFrame(tick);
      }
    });

    state.raf = requestAnimationFrame(tick);

    const api = {
      state,
      setPaused(v) { state.paused = !!v; },
      togglePause() { state.paused = !state.paused; return state.paused; },
      reverse() { state.dir *= -1; return state.dir; },
      toggleMono() {
        state.mono = !state.mono;
        wall.classList.toggle("is-mono", state.mono);
        return state.mono;
      },
      cycleAngle() {
        const order = ["lab", "tilt", "flat"];
        state.angle = order[(order.indexOf(state.angle) + 1) % order.length];
        applyAngle();
        return state.angle;
      },
      stats() {
        return {
          cols: cols.length,
          tiles: wall.querySelectorAll(".dw-tile").length,
          items: items.length,
          paused: state.paused,
          mono: state.mono,
          angle: state.angle,
        };
      },
    };
    window.__driftWall = api;
    return api;
  };
})();

(function bindDriftWallUI() {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    const items = window.DriftWallData ? window.DriftWallData.buildItems() : [];
    const api = window.mountDriftWall ? window.mountDriftWall(items) : null;
    if (!api) return;

    const countEl = document.getElementById("dw-count");
    const statusEl = document.getElementById("dw-status");
    const btnPause = document.getElementById("btn-pause");
    const btnReverse = document.getElementById("btn-reverse");
    const btnMono = document.getElementById("btn-mono");
    const btnAngle = document.getElementById("btn-angle");

    const syncUI = () => {
      if (countEl) countEl.textContent = `${items.length} plates`;
      if (statusEl) statusEl.textContent = api.state.paused ? "paused" : (api.state.dir > 0 ? "drift ↑↓" : "drift ↓↑");
      if (btnPause) {
        btnPause.textContent = api.state.paused ? "Play" : "Pause";
        btnPause.setAttribute("aria-pressed", String(api.state.paused));
      }
      if (btnMono) {
        btnMono.textContent = api.state.mono ? "Mono" : "Color";
        btnMono.setAttribute("aria-pressed", String(api.state.mono));
      }
      if (btnAngle) {
        btnAngle.textContent = `Angle: ${api.state.angle}`;
      }
    };
    syncUI();

    if (btnPause) btnPause.addEventListener("click", () => { api.togglePause(); syncUI(); });
    if (btnReverse) btnReverse.addEventListener("click", () => { api.reverse(); syncUI(); });
    if (btnMono) btnMono.addEventListener("click", () => { api.toggleMono(); syncUI(); });
    if (btnAngle) btnAngle.addEventListener("click", () => { api.cycleAngle(); syncUI(); });

    // Inspector modal
    const modal = document.getElementById("dw-inspector");
    const img = document.getElementById("dw-m-img");
    const kicker = document.getElementById("dw-m-kicker");
    const title = document.getElementById("dw-m-title");
    const desc = document.getElementById("dw-m-desc");
    const meta = document.getElementById("dw-m-meta");
    const orig = document.getElementById("dw-m-orig");
    const closeBtn = document.getElementById("dw-m-close");
    const prevBtn = document.getElementById("dw-m-prev");
    const nextBtn = document.getElementById("dw-m-next");

    const renderInspector = idx => {
      const it = items[idx];
      if (!it || !modal) return;
      api.state.modalIdx = idx;
      img.src = it.src;
      img.alt = it.title;
      kicker.textContent = `${it.index} / ${String(items.length).padStart(2, "0")} · ${it.marker}`;
      title.textContent = it.title;
      desc.textContent = it.desc;
      meta.textContent = [it.via, `${it.w}×${it.h}`].filter(Boolean).join(" · ");
      if (orig) {
        orig.href = it.url;
        orig.style.display = it.url && it.url !== "#" ? "inline-flex" : "none";
      }
    };

    const openInspector = (idx, trigger) => {
      if (!modal) return;
      api.state.returnFocus = trigger || document.activeElement;
      renderInspector(idx);
      modal.classList.add("open");
      if (closeBtn) closeBtn.focus();
    };
    window.__dwOpenInspector = openInspector;

    const closeInspector = () => {
      if (!modal) return;
      modal.classList.remove("open");
      api.state.modalIdx = -1;
      if (api.state.returnFocus && typeof api.state.returnFocus.focus === "function") {
        api.state.returnFocus.focus();
      }
    };

    if (closeBtn) closeBtn.addEventListener("click", closeInspector);
    if (prevBtn) prevBtn.addEventListener("click", () => renderInspector((api.state.modalIdx - 1 + items.length) % items.length));
    if (nextBtn) nextBtn.addEventListener("click", () => renderInspector((api.state.modalIdx + 1) % items.length));
    if (modal) modal.addEventListener("click", e => { if (e.target === modal) closeInspector(); });

    // Info modal
    const infoModal = document.getElementById("dw-info");
    const infoBtn = document.getElementById("info-btn");
    const infoClose = document.getElementById("dw-info-close");
    const closeInfo = () => {
      if (!infoModal) return;
      infoModal.classList.remove("open");
      if (infoBtn) infoBtn.focus();
    };
    if (infoBtn && infoModal) {
      infoBtn.addEventListener("click", () => {
        infoModal.classList.add("open");
        if (infoClose) infoClose.focus();
      });
    }
    if (infoClose) infoClose.addEventListener("click", closeInfo);
    if (infoModal) infoModal.addEventListener("click", e => { if (e.target === infoModal) closeInfo(); });

    document.addEventListener("keydown", e => {
      const inspOpen = modal && modal.classList.contains("open");
      const infoOpen = infoModal && infoModal.classList.contains("open");
      if (e.key === "Escape") {
        if (inspOpen) closeInspector();
        else if (infoOpen) closeInfo();
      } else if (inspOpen && e.key === "ArrowRight") {
        renderInspector((api.state.modalIdx + 1) % items.length);
      } else if (inspOpen && e.key === "ArrowLeft") {
        renderInspector((api.state.modalIdx - 1 + items.length) % items.length);
      } else if (!inspOpen && !infoOpen && e.target.tagName !== "BUTTON" && e.target.tagName !== "A") {
        if (e.code === "Space") {
          e.preventDefault();
          api.togglePause();
          syncUI();
        } else if (e.key === "r" || e.key === "R") {
          api.reverse();
          syncUI();
        } else if (e.key === "m" || e.key === "M") {
          api.toggleMono();
          syncUI();
        } else if (e.key === "a" || e.key === "A") {
          api.cycleAngle();
          syncUI();
        }
      }
    });
  });
})();
