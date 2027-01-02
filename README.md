# x1rvin — Sharvin Tejasvi Portfolio

Multidisciplinary portfolio by **Sharvin Tejasvi** (Jaipur, India) across graphic design, illustration, photography, motion & 3D, branding, campaigns, coding, and creative experiments.

## Live Deployments

- **Main Portfolio:** https://szg-zone.github.io/x1rvin/
- **Graphic Design:** https://szg-zone.github.io/x1rvin-graphic-design/
- **Illustrations & Sketchbook:** https://szg-zone.github.io/x1rvin-sketchbook/
- **Media & Photography:** https://szg-zone.github.io/x1rvin-media-photography/
- **Branding:** https://szg-zone.github.io/x1rvin-branding/
- **Campaigns:** https://szg-zone.github.io/x1rvin-campaigns/
- **Code & Web:** https://szg-zone.github.io/x1rvin-coding/
- **Creative Experiments:** https://szg-zone.github.io/x1rvin-experiments/
- **Motion & 3D:** https://szg-zone.github.io/x1rvin-motion-3d/

## Project Structure

- `public/` — Static site deployed to GitHub Pages via `.github/workflows/pages.yml`
  - `index.html` — Main landing page and index
  - `selected-work.html` — Interactive die-cut sticker wall
  - `work.html` — Filterable archive index
  - `graphic-design.html` — Interactive `<model-viewer>` hero (`Testingit.glb`), mixed pixel/3D scenes, and WebGL2 liquid-glass `FlexCarousel`
  - `illustration-sketchbook.html` — 4-act theatre stage featuring Sharvin's hand-drawn curtains and original drawings from `@sharvin.tejasvi`
  - `media-photography.html` — Color-grading vectorscope archive and lightbox histogram featuring photography from `@sharvin.clicks`
  - `branding.html`, `campaigns.html`, `coding-work.html`, `motion-3d.html` — Dedicated discipline showcases
  - `creative-experiments.html` — Endless 3D perspective Drift Wall (`drift-wall.css` + `drift-wall.js`) with hover Z-lift, pointer parallax, and keyboard shortcuts
- `assets-src/` — Source Blender scenes and build scripts
- `server.cjs` — Lightweight local Node.js static server for previewing GLB/WebP/HTML locally

## Local Preview

```bash
node server.cjs
```

Then open `http://127.0.0.1:4173`.
