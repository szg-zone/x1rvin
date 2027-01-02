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
