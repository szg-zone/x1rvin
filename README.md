# x1rvin

Personal portfolio of **Sharvin Tejasvi** — a creative technologist and multidisciplinary designer based in Jaipur, India. Built as a zero-build static site spanning video, photography, graphic design, illustration, 3D/motion, branding, campaigns, code, and interactive experiments.

**Live site:** https://szg-zone.github.io/x1rvin/

## Pages

All pages live in `public/` and link together from the main index:

| Page | Description |
| --- | --- |
| `index.html` | Main landing page, horizontal film marquee, scroll acts, and work index |
| `selected-work.html` | Curated die-cut sticker wall |
| `work.html` | Filterable full work archive |
| `graphic-design.html` | Interactive `<model-viewer>` hero, mixed pixel/3D scenes, and WebGL2 liquid-glass `FlexCarousel` |
| `illustration-sketchbook.html` | 4-act theatre stage with hand-drawn curtains and infinite-loop gallery of original drawings (`@sharvin.tejasvi`) |
| `media-photography.html` | Color-grading vectorscope wheel archive with lightbox RGB/luminance histogram (`@sharvin.clicks`) |
| `creative-experiments.html` | Endless CSS 3D perspective **Drift Wall** with hover Z-lift, pointer parallax, touch-drag surge, and inspector modal |
| `branding.html` | Branding showcase |
| `campaigns.html` | Campaigns showcase |
| `coding-work.html` | Code & Web / Shader Lab showcase |
| `motion-3d.html` | Motion & 3D showcase |
| `404.html` | Branded not-found fallback page |

## Project Structure

```text
.
├── .github/workflows/pages.yml   # GitHub Pages deployment workflow
├── assets-src/                   # Source Blender files (.blend) and Python build scripts
├── public/                       # Static site deployed to GitHub Pages
│   ├── *.html                    # Portfolio pages and 404 fallback
│   ├── assets/                   # Media, WebP sequences, GLB/3D assets, and fonts
│   ├── thumbs/                   # Grid and archive thumbnails
│   ├── vendor/                   # Vendored JS/CSS (GSAP, Three.js, Driver.js, etc.)
│   ├── data.js                   # Shared portfolio dataset
│   ├── drift-wall.{css,js}       # Drift Wall engine for creative-experiments.html
│   ├── flex-carousel.{css,js}    # Liquid-glass carousel for graphic-design.html
│   ├── scrollcraft.{css,js}      # Scroll choreography utilities
│   ├── style.css, page.js, v.js, guide.js
│   ├── favicon.svg
│   ├── robots.txt
│   ├── sitemap.xml
│   └── .nojekyll
└── server.cjs                    # Local Node.js static preview server
```

## Local Development

No bundler or package install is required — just Node.js.

```bash
node server.cjs
```

Open `http://127.0.0.1:4173` in your browser. `server.cjs` serves `public/` with `cache-control: no-store`, MIME types for `.html`, `.css`, `.js`, `.json`, `.xml`, `.txt`, `.webp`, `.svg`, `.woff2`, `.mp4`, `.glb`, and `.gltf`, path-traversal protection, and a `404.html` fallback.

## Drift Wall Controls (`creative-experiments.html`)

- **Hover / Focus** — Lifts a tile forward in 3D Z-space and restores full color
- **Scroll / Swipe** — Temporarily surges column drift speed
- **Space** — Pause or resume vertical drift
- **R / M / A** — Reverse drift · Toggle Mono/Color · Cycle wall angle (`lab` / `tilt` / `flat`)
- **Click / Enter** — Open plate inspector (`←` / `→` to navigate, `Esc` to close)

## Deployment

Pushes to `main` (or manual `workflow_dispatch` runs) trigger `.github/workflows/pages.yml`, which uploads `./public` and deploys it directly to GitHub Pages at https://szg-zone.github.io/x1rvin/.

## Notes

- No cookies, analytics, or tracking scripts are used.
- `reference/` is excluded from git via `.gitignore`.
- Static assets are self-hosted inside `public/` so pages render without relying on expiring external CDN links.
