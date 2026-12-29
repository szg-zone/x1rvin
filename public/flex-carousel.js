/* Pure WebGL2 port of FlexCarousel (exact GLSL ES 3.00 shaders, liquid-glass twist dispersion, physics & captions). */
(() => {
  const BEND_PRESETS = {
    liquid: {
      lensWidth: 0.74, lensHeight: 1.18, tilt: 62, roundness: 1,
      bend: 0.34, reach: 0.38, curl: 'twist', dispersion: 0.45,
      liquid: 0, followCursor: false
    },
    ribbon: {
      lensWidth: 0.8, lensHeight: 0.8, tilt: 0, roundness: 1,
      bend: 0.34, reach: 0.34, curl: 'twist', dispersion: 0.4,
      liquid: 0, followCursor: false
    },
    vortex: {
      lensWidth: 0.7, lensHeight: 0.95, tilt: 30, roundness: 1,
      bend: 0.46, reach: 0.3, curl: 'twist', dispersion: 0.5,
      liquid: 0, followCursor: false
    },
    arch: {
      lensWidth: 0.8, lensHeight: 0.8, tilt: 0, roundness: 1,
      bend: 0.3, reach: 0.36, curl: 'rise', dispersion: 0.4,
      liquid: 0, followCursor: false
    }
  };

  const FIT_ASPECT = { portrait: 0.75, square: 1, landscape: 4 / 3 };
  const TAPS = 12;
  const PIXEL_BUDGET = 4.5e6;
  const INTRO_DURATION = { rise: 2.1, bloom: 1.6, spin: 2.2, deal: 1.5, fade: 0.35 };

  const wrap = (value, size) => ((((value + size / 2) % size) + size) % size) - size / 2;
  const clamp01 = v => Math.min(Math.max(v, 0), 1);
  const easeOut = v => 1 - Math.pow(1 - clamp01(v), 3);
  const easeOutQuint = v => 1 - Math.pow(1 - clamp01(v), 5);
  const easeInOut = v => {
    const t = clamp01(v);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  const cardVertex = `#version 300 es
in vec3 position;
in vec2 uv;
uniform vec4 uRect;
uniform vec2 uResolution;
out vec2 vUv;
out vec2 vLocal;
void main() {
  vUv = uv;
  vLocal = vec2(position.x, -position.y) * uRect.zw;
  vec2 px = uRect.xy + vLocal;
  gl_Position = vec4(px.x / uResolution.x * 2.0 - 1.0, 1.0 - px.y / uResolution.y * 2.0, 0.0, 1.0);
}`;

  const cardFragment = `#version 300 es
precision highp float;
uniform sampler2D tMap;
uniform vec2 uSize;
uniform vec2 uImage;
uniform float uRadius;
uniform float uAlpha;
uniform float uReady;
uniform float uShift;
uniform float uDpr;
uniform vec3 uPlaceholder;
in vec2 vUv;
in vec2 vLocal;
out vec4 fragColor;

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float sd = roundedBox(vLocal, uSize * 0.5, min(uRadius, min(uSize.x, uSize.y) * 0.5));
  float mask = clamp(0.5 - sd * uDpr, 0.0, 1.0);
  vec2 local = vLocal / uSize + 0.5;
  float cardAspect = uSize.x / uSize.y;
  float imageAspect = uImage.x / max(uImage.y, 1.0);
  vec2 scale = imageAspect > cardAspect ? vec2(cardAspect / imageAspect, 1.0) : vec2(1.0, imageAspect / cardAspect);
  scale /= 1.08;
  vec2 uv = vec2(local.x, 1.0 - local.y);
  uv = (uv - 0.5) * scale + 0.5;
  uv.x += uShift * (1.0 - scale.x) * 0.5;
  vec3 image = texture(tMap, uv).rgb;
  vec3 color = mix(uPlaceholder, image, uReady);
  float alpha = mask * uAlpha;
  fragColor = vec4(color * alpha, alpha);
}`;

  const lensVertex = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`;

  const lensFragment = `#version 300 es
precision highp float;
uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uDpr;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uAngle;
uniform float uExponent;
uniform float uInner;
uniform float uOuter;
uniform float uFlow;
uniform float uCurl;
uniform float uDispersion;
uniform float uStrength;
uniform float uSceneAlpha;
out vec4 fragColor;

void main() {
  vec2 frag = gl_FragCoord.xy / uDpr;
  vec2 uv = frag / uResolution;
  vec2 rel = frag - vec2(uCenter.x, uResolution.y - uCenter.y);
  float ca = cos(uAngle);
  float sa = sin(uAngle);
  vec2 local = vec2(ca * rel.x + sa * rel.y, -sa * rel.x + ca * rel.y);
  vec2 k = max(abs(local) / uHalf, vec2(1e-5));
  float nd = pow(pow(k.x, uExponent) + pow(k.y, uExponent), 1.0 / uExponent);
  vec2 grad = pow(k, vec2(uExponent - 1.0)) * sign(local) / uHalf * pow(nd, 1.0 - uExponent);
  float glen = max(length(grad), 1e-6);
  float edge = (nd - 1.0) / glen;
  vec2 outward = grad / glen;
  vec2 normal = vec2(ca * outward.x - sa * outward.y, sa * outward.x + ca * outward.y);
  vec2 along = vec2(-normal.y, normal.x);

  float t = clamp((edge + uInner) / (uInner + uOuter), 0.0, 1.0);
  float ramp = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float slope = 16.0 * t * t * (1.0 - t) * (1.0 - t);
  float reachX = rel.x / (uResolution.x * 0.5);
  float side = smoothstep(0.02, 0.3, abs(reachX)) * (uCurl == 0.0 ? sign(reachX) : uCurl);
  float lift = ramp * side * uFlow * uStrength;
  vec2 swirl = along * along.y * side * slope * uFlow * uStrength * 0.35;
  vec2 drift = vec2(0.0, -lift) - swirl;
  vec2 shifted = uv + drift / uResolution;

  vec2 texels = uResolution * uDpr;
  vec2 gx = dFdx(shifted);
  vec2 gy = dFdy(shifted);
  gx *= min(1.0, 3.0 / max(length(gx * texels), 1e-4));
  gy *= min(1.0, 3.0 / max(length(gy * texels), 1e-4));

  vec4 color = textureGrad(tScene, shifted, gx, gy);
  vec2 spread = vec2(0.0, side * slope * uFlow * uStrength) / uResolution * uDispersion;
  float spreadPx = length(spread * texels);
  if (color.a > 0.002 && spreadPx > 0.25) {
    vec3 base = color.rgb / color.a;
    vec3 sumColor = vec3(0.0);
    vec3 sumWeight = vec3(0.0);
    for (int i = 0; i < ${TAPS}; i++) {
      float s = (float(i) + 0.5) / float(${TAPS});
      vec4 c = textureGrad(tScene, shifted + spread * (s - 0.5), gx, gy);
      vec3 w = max(1.0 - abs(vec3(s) - vec3(0.15, 0.5, 0.85)) * 2.6, 0.0) * c.a;
      sumColor += c.rgb * (w / max(c.a, 0.002));
      sumWeight += w;
    }
    vec3 split = mix(base, sumColor / max(sumWeight, vec3(1e-4)), clamp(sumWeight * 2.0, 0.0, 1.0));
    color.rgb = mix(color.rgb, clamp(split, 0.0, 1.0) * color.a, smoothstep(0.25, 1.5, spreadPx));
  }

  fragColor = color * uSceneAlpha;
}`;

  const compileShader = (gl, type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('FlexCarousel shader error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const linkProgram = (gl, vs, fs, uniformNames) => {
    const v = compileShader(gl, gl.VERTEX_SHADER, vs);
    const f = compileShader(gl, gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const p = gl.createProgram();
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error('FlexCarousel link error:', gl.getProgramInfoLog(p));
      gl.deleteProgram(p);
      return null;
    }
    const uniforms = {};
    uniformNames.forEach(name => { uniforms[name] = gl.getUniformLocation(p, name); });
    return { program: p, uniforms };
  };

  const createDigitsEl = () => {
    const wrapEl = document.createElement('span');
    wrapEl.className = 'flex-carousel__digits';
    const reels = [];
    for (let i = 0; i < 2; i++) {
      const d = document.createElement('span');
      d.className = 'flex-carousel__digit';
      const r = document.createElement('span');
      r.className = 'flex-carousel__reel';
      for (let n = 0; n < 10; n++) {
        const sp = document.createElement('span');
        sp.textContent = String(n);
        r.appendChild(sp);
      }
      d.appendChild(r);
      wrapEl.appendChild(d);
      reels.push(r);
    }
    return {
      el: wrapEl,
      setValue(val) {
        const str = String(val).padStart(2, '0');
        reels[0].style.transform = `translateY(${-Number(str[0]) * 10}%)`;
        reels[1].style.transform = `translateY(${-Number(str[1]) * 10}%)`;
      }
    };
  };

  window.mountFlexCarousel = (container, opts = {}) => {
    const list = opts.items && opts.items.length ? opts.items : [];
    if (!container || !list.length) return null;

    const base = BEND_PRESETS[opts.preset || 'liquid'] || BEND_PRESETS.liquid;
    const pick = (v, k) => (v === undefined || v === null ? base[k] : v);
    const s = {
      intro: opts.intro ?? 'rise',
      cardHeight: opts.cardHeight ?? 0.5,
      gap: opts.gap ?? 12,
      radius: opts.radius ?? 0,
      fit: opts.fit ?? 'natural',
      lensWidth: pick(opts.lensWidth, 'lensWidth'),
      lensHeight: pick(opts.lensHeight, 'lensHeight'),
      tilt: pick(opts.tilt, 'tilt'),
      roundness: pick(opts.roundness, 'roundness'),
      bend: pick(opts.bend, 'bend'),
      reach: pick(opts.reach, 'reach'),
      curl: pick(opts.curl, 'curl'),
      dispersion: pick(opts.dispersion, 'dispersion'),
      liquid: pick(opts.liquid, 'liquid'),
      followCursor: pick(opts.followCursor, 'followCursor'),
      squeeze: opts.squeeze ?? 0.2,
      focusOnClick: opts.focusOnClick ?? true,
      autoplay: opts.autoplay ?? false,
      interval: opts.interval ?? 4,
      captions: opts.captions ?? true,
      captureWheel: opts.captureWheel ?? true,
      onChange: opts.onChange,
      onSelect: opts.onSelect
    };

    container.classList.add('flex-carousel');
    container.style.setProperty('--flex-carousel-half', `${Math.min(Math.max(s.cardHeight, 0.05), 1) * 50}%`);
    container.setAttribute('role', 'region');
    container.setAttribute('aria-roledescription', 'carousel');
    container.setAttribute('aria-label', 'Graphic design image carousel');
    container.setAttribute('tabindex', '0');

    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('aria-hidden', 'true');
    container.innerHTML = '';
    container.appendChild(canvas);

    const gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false
    });
    if (!gl) {
      container.innerHTML = `<div style="display:flex;gap:12px;overflow-x:auto;padding:24px;height:100%;align-items:center;">${
        list.map(it => `<img src="${it.src}" alt="${it.alt || it.title || ''}" style="height:70%;object-fit:cover;">`).join('')
      }</div>`;
      return null;
    }

    gl.clearColor(0, 0, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    const cardProg = linkProgram(gl, cardVertex, cardFragment, [
      'tMap', 'uRect', 'uResolution', 'uSize', 'uImage', 'uRadius', 'uAlpha', 'uReady', 'uShift', 'uDpr', 'uPlaceholder'
    ]);
    const lensProg = linkProgram(gl, lensVertex, lensFragment, [
      'tScene', 'uResolution', 'uDpr', 'uCenter', 'uHalf', 'uAngle', 'uExponent',
      'uInner', 'uOuter', 'uFlow', 'uCurl', 'uDispersion', 'uStrength', 'uSceneAlpha'
    ]);
    if (!cardProg || !lensProg) return null;

    // Card quad VAO (OGL Plane default -0.5..0.5)
    const cardVao = gl.createVertexArray();
    gl.bindVertexArray(cardVao);
    const cardPosBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cardPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -0.5, -0.5, 0,  0.5, -0.5, 0,  -0.5, 0.5, 0,
      -0.5,  0.5, 0,  0.5, -0.5, 0,   0.5, 0.5, 0
    ]), gl.STATIC_DRAW);
    const cPosLoc = gl.getAttribLocation(cardProg.program, 'position');
    gl.enableVertexAttribArray(cPosLoc);
    gl.vertexAttribPointer(cPosLoc, 3, gl.FLOAT, false, 0, 0);

    const cardUvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cardUvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      0, 0,  1, 0,  0, 1,
      0, 1,  1, 0,  1, 1
    ]), gl.STATIC_DRAW);
    const cUvLoc = gl.getAttribLocation(cardProg.program, 'uv');
    gl.enableVertexAttribArray(cUvLoc);
    gl.vertexAttribPointer(cUvLoc, 2, gl.FLOAT, false, 0, 0);

    // Fullscreen Triangle VAO
    const lensVao = gl.createVertexArray();
    gl.bindVertexArray(lensVao);
    const triBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const lPosLoc = gl.getAttribLocation(lensProg.program, 'position');
    gl.enableVertexAttribArray(lPosLoc);
    gl.vertexAttribPointer(lPosLoc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // RenderTarget FBO
    const fbo = gl.createFramebuffer();
    const fboTex = gl.createTexture();
    let fboW = 2, fboH = 2;
    const resizeTarget = (tw, th) => {
      fboW = Math.max(2, tw); fboH = Math.max(2, th);
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fboW, fboH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    resizeTarget(2, 2);

    // Captions DOM + aria-live
    let captionEl = null, titleEl = null, countEl = null, digitsObj = null;
    if (s.captions) {
      captionEl = document.createElement('div');
      captionEl.className = 'flex-carousel__caption';
      captionEl.setAttribute('aria-hidden', 'true');
      captionEl.style.display = 'none';
      titleEl = document.createElement('span');
      titleEl.className = 'flex-carousel__title';
      countEl = document.createElement('span');
      countEl.className = 'flex-carousel__count';
      digitsObj = createDigitsEl();
      const slash = document.createElement('span');
      slash.className = 'flex-carousel__slash';
      slash.textContent = '/';
      const total = document.createElement('span');
      total.textContent = String(list.length).padStart(2, '0');
      countEl.append(digitsObj.el, slash, total);
      captionEl.append(titleEl, countEl);
      container.appendChild(captionEl);
    }
    const liveEl = document.createElement('div');
    liveEl.className = 'flex-carousel__live';
    liveEl.setAttribute('aria-live', 'polite');
    liveEl.setAttribute('aria-atomic', 'true');
    container.appendChild(liveEl);

    const updateCaption = idx => {
      const cur = list[idx] || list[0];
      if (!cur) return;
      if (s.captions && titleEl && digitsObj) {
        // Re-trigger title entrance animation
        const nextTitle = document.createElement('span');
        nextTitle.className = 'flex-carousel__title';
        nextTitle.textContent = cur.title || cur.alt || '';
        if (cur.subtitle) {
          const sub = document.createElement('span');
          sub.className = 'flex-carousel__subtitle';
          sub.textContent = cur.subtitle;
          nextTitle.appendChild(sub);
        }
        titleEl.replaceWith(nextTitle);
        titleEl = nextTitle;
        digitsObj.setValue(idx + 1);
      }
      liveEl.textContent = `${cur.title || cur.alt || 'Image'}, ${idx + 1} of ${list.length}`;
    };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
    const maxAniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;

    let slots = [];
    let width = 1, height = 1, dpr = 1;
    let pos = 0, vel = 0, goal = 0, mode = 'spring', wheelAt = 0;
    let raf = 0, last = performance.now();
    let visible = true, alive = true, dirty = true;
    let activeIndex = -1, interactedAt = -Infinity, autoplayAt = performance.now();
    let hasFocus = false, deform = 0, deformVel = 0, layout = null, resnap = true;
    let hover = '', lift = 1, energy = 0, lastPos = 0, revealed = false;
    const lens = { x: 0, y: 0, vx: 0, vy: 0, ready: false };
    const pointer = { x: 0, y: 0, over: false, down: false, id: -1, startX: 0, startY: 0, startPos: 0, dragging: false, touch: false, samples: [] };
    const introState = { kind: 'none', t: 0, running: false, done: false, readyAt: performance.now() };
    const focus = { index: -1, pending: -1, t: 0, v: 0, target: 0 };
    let instances = [];

    const makeTexture = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([30, 24, 48, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };

    slots = list.map((item, index) => {
      const texture = makeTexture();
      const slot = { item, index, texture, aspect: 0.8, loaded: false, failed: false, ready: 0, color: [0.16, 0.12, 0.24], image: [1, 1] };
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (!alive) return;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        if (anisoExt && maxAniso) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
        slot.image = [img.naturalWidth || 1, img.naturalHeight || 1];
        slot.aspect = slot.image[0] / slot.image[1];
        try {
          const pr = document.createElement('canvas'); pr.width = 8; pr.height = 8;
          const pctx = pr.getContext('2d', { willReadFrequently: true });
          if (pctx) {
            pctx.drawImage(img, 0, 0, 8, 8);
            const d = pctx.getImageData(0, 0, 8, 8).data;
            const avg = [0, 0, 0];
            for (let i = 0; i < d.length; i += 4) { avg[0] += d[i]; avg[1] += d[i + 1]; avg[2] += d[i + 2]; }
            slot.color = avg.map(v => v / 64 / 255);
          }
        } catch {}
        slot.loaded = true;
        dirty = true;
        start();
      };
      img.onerror = () => { slot.failed = true; dirty = true; start(); };
      img.src = item.src;
      slot.dispose = () => { img.onload = null; img.onerror = null; gl.deleteTexture(texture); };
      return slot;
    });

    const metrics = () => {
      const cardH = Math.max(24, s.cardHeight * height);
      const fixed = FIT_ASPECT[s.fit];
      const widths = slots.map(slot => (fixed || slot.aspect) * cardH);
      const centers = [];
      let cursor = 0;
      for (let i = 0; i < widths.length; i++) {
        centers.push(cursor + widths[i] / 2);
        cursor += widths[i] + s.gap;
      }
      return { cardH, widths, centers, gap: s.gap, loop: Math.max(cursor, 1) };
    };
    const nearest = (m, at) => {
      let best = 0, bestDist = Infinity;
      for (let i = 0; i < m.centers.length; i++) {
        const dist = Math.abs(wrap(m.centers[i] - at, m.loop));
        if (dist < bestDist) { bestDist = dist; best = i; }
      }
      return best;
    };
    const snapPoint = (m, at) => { const i = nearest(m, at); return at + wrap(m.centers[i] - at, m.loop); };
    const remap = (from, to, at) => {
      const i = nearest(from, at);
      const off = wrap(at - from.centers[i], from.loop);
      const cycles = Math.round((at - off - from.centers[i]) / from.loop);
      return cycles * to.loop + to.centers[i] + off * (to.widths[i] / from.widths[i]);
    };
    const step = (m, delta) => {
      let at = snapPoint(m, goal), idx = nearest(m, at), n = m.centers.length;
      for (let k = 0; k < Math.abs(delta); k++) {
        const next = (idx + (delta > 0 ? 1 : n - 1)) % n;
        at += delta > 0 ? m.widths[idx] / 2 + m.gap + m.widths[next] / 2 : -(m.widths[next] / 2 + m.gap + m.widths[idx] / 2);
        idx = next;
      }
      goal = at; mode = 'spring'; dirty = true; start();
    };
    const goTo = (m, idx) => {
      const i = ((idx % m.centers.length) + m.centers.length) % m.centers.length;
      goal = goal + wrap(m.centers[i] - goal, m.loop); mode = 'spring'; dirty = true; start();
    };
    const openFocus = idx => {
      focus.index = idx; focus.pending = -1; focus.target = 1;
      if (countEl) countEl.setAttribute('data-hidden', '');
      dirty = true; start();
    };
    const closeFocus = () => {
      focus.pending = -1;
      if (focus.target === 0) return false;
      focus.target = 0;
      if (countEl) countEl.removeAttribute('data-hidden');
      dirty = true; start(); return true;
    };
    const skipIntro = () => { if (introState.running) introState.t = 1; };
    const introEffects = () => {
      const t = introState.running ? introState.t : introState.done ? 1 : 0;
      const e = { sceneAlpha: 1, strength: 1, card: null };
      if (!introState.done && !introState.running) { e.sceneAlpha = 0; e.strength = 0; return e; }
      if (t >= 1) return e;
      const kind = introState.kind;
      if (kind === 'rise') {
        e.strength = easeInOut((t - 0.3) / 0.65);
        e.card = rel => {
          const delay = Math.min(Math.abs(rel) / (width * 0.6), 1) * 0.34;
          const local = clamp01((t - delay) / 0.6);
          return { alpha: clamp01(local * 4), x: 0, y: (1 - easeOutQuint(local)) * height * 0.62, scale: 0.5 + 0.5 * easeInOut((local - 0.18) / 0.82) };
        };
      } else if (kind === 'bloom') {
        e.strength = easeInOut((t - 0.2) / 0.8);
        e.card = rel => {
          const delay = Math.min(Math.abs(rel) / (width * 0.6), 1) * 0.25;
          const local = easeOut((t - delay) / 0.55);
          return { alpha: local, x: 0, y: 0, scale: 0.92 + 0.08 * local };
        };
      } else if (kind === 'spin') {
        e.sceneAlpha = easeOut(t / 0.25); e.strength = easeOut((t - 0.55) / 0.45);
      } else if (kind === 'deal') {
        e.strength = easeOut((t - 0.45) / 0.5);
        e.card = rel => {
          const spread = Math.min(Math.abs(rel) / (width * 0.6), 1) * 0.3;
          const local = easeOut((t - 0.12 - spread) / 0.5);
          return { alpha: easeOut((t - spread) / 0.12), x: -rel * (1 - local), y: 0, scale: 1 };
        };
      } else { e.sceneAlpha = easeOut(t); e.strength = easeOut(t); }
      return e;
    };
    const beginIntro = m => {
      const kind = reducedMotion && s.intro !== 'none' ? 'fade' : s.intro;
      introState.kind = INTRO_DURATION[kind] ? kind : 'none';
      introState.running = introState.kind !== 'none';
      introState.done = !introState.running;
      introState.t = 0;
      if (introState.done) { revealed = true; if (captionEl) captionEl.style.display = 'flex'; }
      if (introState.kind === 'spin') { const d = m.loop * 1.6 + width; pos = goal + d; vel = -d * 3; mode = 'spring'; }
    };

    let resizePending = true;
    const applyResize = () => {
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXEL_BUDGET / (width * height)));
      canvas.width = Math.max(2, Math.round(width * dpr));
      canvas.height = Math.max(2, Math.round(height * dpr));
      resizeTarget(canvas.width, canvas.height);
      dirty = true;
    };

    const frame = now => {
      raf = 0;
      if (resizePending) { resizePending = false; applyResize(); }
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const m = metrics(), n = slots.length;
      let animating = false;

      if (resnap) { goal = snapPoint(m, goal); pos = goal; vel = 0; resnap = false; }
      else if (layout && layout.loop !== m.loop) {
        pos = remap(layout, m, pos); goal = remap(layout, m, goal);
        pointer.startPos = pos + (pointer.x - pointer.startX); animating = true;
      }
      layout = m;

      if (!introState.running && !introState.done) {
        const allSettled = slots.every(sl => sl.loaded || sl.failed);
        if (allSettled || now - introState.readyAt > 3000) { goal = snapPoint(m, goal); pos = goal; beginIntro(m); }
      }
      if (introState.running) {
        introState.t = Math.min(1, introState.t + dt / (INTRO_DURATION[introState.kind] || 1));
        if (introState.t >= 1) {
          introState.running = false; introState.done = true; revealed = true;
          if (captionEl) captionEl.style.display = 'flex';
        }
        animating = true;
      }

      if (mode === 'wheel' && now - wheelAt > 150) { goal = snapPoint(m, goal); mode = 'spring'; }
      if (!pointer.dragging) {
        const spinning = introState.running && introState.kind === 'spin';
        const stiff = spinning ? 9 : mode === 'wheel' ? 80 : 55;
        const damp = 2 * Math.sqrt(stiff);
        const sub = Math.ceil(dt / (1 / 240)), h = dt / sub;
        for (let i = 0; i < sub; i++) {
          const acc = stiff * (goal - pos) - damp * vel;
          vel += acc * h; pos += vel * h;
        }
        if (Math.abs(goal - pos) < 0.05 && Math.abs(vel) < 0.5) { pos = goal; vel = 0; }
        else animating = true;
      } else animating = true;

      if (Math.abs(pos) > m.loop * 8) {
        const sh = Math.round(pos / m.loop) * m.loop;
        pos -= sh; goal -= sh; pointer.startPos -= sh;
      }

      const cur = nearest(m, pos);
      if (cur !== activeIndex) { activeIndex = cur; updateCaption(cur); s.onChange?.(cur, list[cur]); }

      if (focus.pending >= 0 && mode === 'spring' && Math.abs(goal - pos) < 1.5 && Math.abs(vel) < 30) {
        if (cur === focus.pending) openFocus(cur); else focus.pending = -1;
      }

      const travel = Math.abs(pos - lastPos) / dt; lastPos = pos;
      const eTarget = reducedMotion ? 0 : Math.min(travel / 2600, 1);
      energy += (eTarget - energy) * (1 - Math.exp(-dt / (eTarget > energy ? 0.07 : 0.35)));
      if (energy > 0.001) animating = true;

      const liquidAmt = reducedMotion ? 0 : s.liquid;
      const push = Math.max(-1, Math.min(1, vel / 2200));
      const dStiff = 120, dDamp = 2 * Math.sqrt(dStiff) * 0.32;
      deformVel += (dStiff * (push - deform) - dDamp * deformVel) * dt;
      deform += deformVel * dt;
      if (Math.abs(deform) > 0.0005 || Math.abs(deformVel) > 0.005) animating = true;

      const fStiff = 64;
      focus.v += (fStiff * (focus.target - focus.t) - 2 * Math.sqrt(fStiff) * focus.v) * dt;
      focus.t += focus.v * dt;
      if (Math.abs(focus.target - focus.t) < 0.0005 && Math.abs(focus.v) < 0.001) { focus.t = focus.target; focus.v = 0; }
      else animating = true;
      const fAmt = clamp01(focus.t), fEase = easeInOut(fAmt);
      const fW = focus.index >= 0 && focus.index < n ? m.widths[focus.index] : m.cardH;
      const fScale = Math.max(1, Math.min(1.3, (height * 0.84) / m.cardH, (width * 0.92) / fW));
      const nextLift = 1 + (fScale - 1) * fEase;
      if (Math.abs(nextLift - lift) > 0.0005) { lift = nextLift; container.style.setProperty('--flex-carousel-lift', lift.toFixed(4)); }

      const effects = introEffects();
      const homeX = width / 2, homeY = height / 2;
      const follow = s.followCursor && pointer.over && !pointer.dragging && !pointer.touch && focus.target === 0;
      const aimX = follow ? pointer.x : homeX, aimY = follow ? pointer.y : homeY;
      if (!lens.ready) { lens.x = homeX; lens.y = homeY; lens.ready = true; }
      const lK = 110, lC = 2 * Math.sqrt(lK) * 0.8;
      lens.vx += (lK * (aimX - lens.x) - lC * lens.vx) * dt;
      lens.vy += (lK * (aimY - lens.y) - lC * lens.vy) * dt;
      lens.x += lens.vx * dt; lens.y += lens.vy * dt;
      if (Math.abs(aimX - lens.x) + Math.abs(aimY - lens.y) > 0.2 || Math.abs(lens.vx) + Math.abs(lens.vy) > 0.5) animating = true;

      const cardH = m.cardH;
      let halfW = (s.lensWidth * width) / 2, halfH = (s.lensHeight * width) / 2;
      const squash = Math.abs(deform) * liquidAmt;
      halfW *= 1 + squash * 0.16; halfH *= 1 - squash * 0.08;
      const lensX = lens.x - deform * 14 * liquidAmt;

      for (let i = 0; i < n; i++) {
        if (slots[i].loaded && slots[i].ready < 1) { slots[i].ready = Math.min(1, slots[i].ready + dt / 0.45); animating = true; }
      }

      if (dirty || animating || pointer.dragging) {
        dirty = false;
        instances = [];
        const shrink = 1 - clamp01(s.squeeze) * energy;
        const draws = [];
        for (let i = 0; i < n; i++) {
          const w = m.widths[i], baseRel = wrap(m.centers[i] - pos, m.loop);
          for (let k = -3; k <= 3; k++) {
            const rel = baseRel + k * m.loop;
            if (Math.abs(rel) - w / 2 > width + 40) continue;
            const fx = effects.card ? effects.card(rel) : null;
            let x = homeX + rel + (fx ? fx.x : 0), sc = shrink * (fx ? fx.scale : 1), al = fx ? fx.alpha : 1;
            if (fAmt > 0) {
              if (i === focus.index && Math.abs(rel) < w) sc *= 1 + (fScale - 1) * fEase;
              else {
                const ord = Math.min(Math.abs(rel) / width, 1) * 0.25;
                const part = easeInOut(fAmt * 1.25 - ord);
                x += Math.sign(rel) * part * width * 0.7; al *= 1 - part;
              }
            }
            const cw = w * sc;
            if (al <= 0.001 || x + cw / 2 < -40 || x - cw / 2 > width + 40) continue;
            draws.push({ i, rel, x, y: homeY + (fx ? fx.y : 0), cw, ch: cardH * sc, alpha: al });
          }
        }
        draws.sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel));

        // Pass 1: Render cards into offscreen FBO
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.viewport(0, 0, fboW, fboH);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(cardProg.program);
        gl.bindVertexArray(cardVao);
        gl.uniform2f(cardProg.uniforms.uResolution, width, height);
        gl.uniform1f(cardProg.uniforms.uDpr, dpr);
        gl.uniform1f(cardProg.uniforms.uRadius, s.radius);
        gl.uniform1i(cardProg.uniforms.tMap, 0);

        for (const draw of draws) {
          const slot = slots[draw.i];
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, slot.texture);
          gl.uniform4f(cardProg.uniforms.uRect, draw.x, draw.y, draw.cw + 2, draw.ch + 2);
          gl.uniform2f(cardProg.uniforms.uSize, draw.cw, draw.ch);
          gl.uniform2f(cardProg.uniforms.uImage, slot.image[0], slot.image[1]);
          gl.uniform1f(cardProg.uniforms.uAlpha, draw.alpha);
          gl.uniform1f(cardProg.uniforms.uReady, slot.ready);
          gl.uniform1f(cardProg.uniforms.uShift, reducedMotion ? 0 : Math.max(-1, Math.min(1, draw.rel / (width * 0.75))));
          gl.uniform3f(cardProg.uniforms.uPlaceholder, slot.color[0], slot.color[1], slot.color[2]);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
          instances.push({ index: draw.i, x0: draw.x - draw.cw / 2, x1: draw.x + draw.cw / 2, y0: draw.y - draw.ch / 2, y1: draw.y + draw.ch / 2 });
        }

        // Generate mipmaps for smooth textureGrad sampling inside liquid lens
        gl.bindTexture(gl.TEXTURE_2D, fboTex);
        gl.generateMipmap(gl.TEXTURE_2D);

        // Pass 2: Render liquid-glass dispersion lens to screen
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.BLEND);
        gl.useProgram(lensProg.program);
        gl.bindVertexArray(lensVao);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, fboTex);
        gl.uniform1i(lensProg.uniforms.tScene, 0);
        gl.uniform2f(lensProg.uniforms.uResolution, width, height);
        gl.uniform1f(lensProg.uniforms.uDpr, dpr);
        gl.uniform2f(lensProg.uniforms.uCenter, lensX, lens.y);
        gl.uniform2f(lensProg.uniforms.uHalf, Math.max(halfW, 1), Math.max(halfH, 1));
        gl.uniform1f(lensProg.uniforms.uAngle, (s.tilt * Math.PI) / 180);
        gl.uniform1f(lensProg.uniforms.uExponent, 2 + Math.pow(1 - clamp01(s.roundness), 1.5) * 10);
        const spanW = Math.max(halfW, 1), spanH = Math.max(halfH, 1);
        const inner = Math.max(4, s.reach * (spanW + spanH) * 0.5);
        gl.uniform1f(lensProg.uniforms.uInner, inner);
        gl.uniform1f(lensProg.uniforms.uOuter, inner * 1.6);
        gl.uniform1f(lensProg.uniforms.uFlow, s.bend * (spanW + spanH) * 0.45);
        gl.uniform1f(lensProg.uniforms.uCurl, s.curl === 'rise' ? 1 : s.curl === 'fall' ? -1 : 0);
        gl.uniform1f(lensProg.uniforms.uDispersion, s.dispersion * 0.12 * (1 + Math.abs(deform) * liquidAmt * 1.2));
        gl.uniform1f(lensProg.uniforms.uStrength, effects.strength * (1 - fEase));
        gl.uniform1f(lensProg.uniforms.uSceneAlpha, effects.sceneAlpha);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      let nextHover = '';
      if (pointer.over && !pointer.dragging && introState.done && s.focusOnClick) {
        const hit = instances.find(ins => pointer.x >= ins.x0 && pointer.x <= ins.x1 && pointer.y >= ins.y0 && pointer.y <= ins.y1);
        if (focus.target > 0) nextHover = 'close';
        else if (hit) nextHover = 'open';
      }
      if (nextHover !== hover) { hover = nextHover; hover ? container.setAttribute('data-hover', hover) : container.removeAttribute('data-hover'); }

      if (visible && (animating || !introState.done || dirty || pointer.down)) raf = requestAnimationFrame(frame);
    };

    const start = () => { if (!raf && visible && alive) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const localPoint = e => { const r = container.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

    container.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button > 0) return;
      skipIntro();
      const [x, y] = localPoint(e);
      pointer.down = true; pointer.id = e.pointerId; pointer.touch = e.pointerType === 'touch';
      pointer.startX = x; pointer.startY = y; pointer.x = x; pointer.y = y;
      pointer.startPos = pos; pointer.dragging = false; pointer.samples = [{ x, t: performance.now() }];
      interactedAt = performance.now();
      if (Math.abs(vel) > 40) { goal = pos; vel = 0; }
      dirty = true; start();
    });
    container.addEventListener('pointermove', e => {
      const [x, y] = localPoint(e);
      pointer.x = x; pointer.y = y; pointer.over = true;
      if (pointer.down && e.pointerId === pointer.id) {
        const dx = x - pointer.startX, dy = y - pointer.startY, slop = pointer.touch ? 10 : 5;
        if (!pointer.dragging) {
          if (pointer.touch && Math.abs(dy) > slop && Math.abs(dy) > Math.abs(dx)) { pointer.down = false; return; }
          if (Math.abs(dx) > slop) {
            pointer.dragging = true; pointer.startX = x; pointer.startPos = pos; closeFocus();
            try { container.setPointerCapture(e.pointerId); } catch {}
            container.setAttribute('data-dragging', '');
          }
        }
        if (pointer.dragging) {
          pos = pointer.startPos - (x - pointer.startX); goal = pos; vel = 0;
          const now = performance.now(); pointer.samples.push({ x, t: now });
          while (pointer.samples.length > 2 && now - pointer.samples[0].t > 100) pointer.samples.shift();
        }
      }
      dirty = true; start();
    });
    container.addEventListener('pointerup', e => {
      if (!pointer.down || e.pointerId !== pointer.id) return;
      pointer.down = false; container.removeAttribute('data-dragging');
      const m = metrics(); interactedAt = performance.now();
      if (pointer.dragging) {
        pointer.dragging = false;
        const now = performance.now(), f = pointer.samples[0], ls = pointer.samples[pointer.samples.length - 1];
        let v = 0;
        if (f && ls && ls.t > f.t && now - ls.t < 70) v = -((ls.x - f.x) / (ls.t - f.t)) * 1000;
        vel = v;
        const landing = snapPoint(m, pos + v * 0.32); goal = landing;
        if (Math.abs(v) > 400 && Math.abs(landing - pos) < 1) step(m, v > 0 ? 1 : -1);
        mode = 'spring'; start(); return;
      }
      if (closeFocus()) return;
      const [x, y] = localPoint(e);
      const hit = instances.find(ins => x >= ins.x0 && x <= ins.x1 && y >= ins.y0 && y <= ins.y1);
      if (!hit) return;
      if (hit.index === activeIndex && Math.abs(goal - pos) < 2) {
        s.onSelect?.(hit.index, list[hit.index]);
        if (s.focusOnClick) openFocus(hit.index);
      } else {
        const rel = (hit.x0 + hit.x1) / 2 - width / 2;
        goal = snapPoint(m, pos + rel); mode = 'spring';
        if (s.focusOnClick) focus.pending = hit.index;
        start();
      }
    });
    container.addEventListener('pointerleave', () => { pointer.over = false; dirty = true; start(); });
    container.addEventListener('pointercancel', () => {
      pointer.down = false; pointer.dragging = false; container.removeAttribute('data-dragging');
      goal = snapPoint(metrics(), pos); mode = 'spring'; start();
    });
    container.addEventListener('wheel', e => {
      if (e.ctrlKey) return;
      let dx = e.deltaX, dy = e.deltaY;
      if (e.shiftKey && Math.abs(dx) < Math.abs(dy)) { dx = dy; dy = 0; }
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
      const horizontal = Math.abs(dx) > Math.abs(dy);
      if (!horizontal && !s.captureWheel) return;
      e.preventDefault(); skipIntro(); interactedAt = performance.now();
      if (closeFocus()) return;
      goal += Math.max(-120, Math.min(120, (horizontal ? dx : dy) * unit)) * 1.25;
      mode = 'wheel'; wheelAt = performance.now(); start();
    }, { passive: false });
    container.addEventListener('keydown', e => {
      const m = metrics();
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); skipIntro(); closeFocus(); interactedAt = performance.now(); step(m, 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); skipIntro(); closeFocus(); interactedAt = performance.now(); step(m, -1); }
      else if (e.key === 'Home') { e.preventDefault(); closeFocus(); goTo(m, 0); }
      else if (e.key === 'End') { e.preventDefault(); closeFocus(); goTo(m, slots.length - 1); }
      else if (e.key === 'Escape') { if (closeFocus()) e.preventDefault(); }
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); if (closeFocus() || activeIndex < 0) return;
        s.onSelect?.(activeIndex, list[activeIndex]); if (s.focusOnClick) openFocus(activeIndex);
      }
    });
    container.addEventListener('focus', () => { hasFocus = true; });
    container.addEventListener('blur', () => { hasFocus = false; });

    const ro = new ResizeObserver(() => { resizePending = true; start(); });
    ro.observe(container);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); });
    io.observe(container);

    start();
    return {
      step: d => step(metrics(), d),
      destroy: () => {
        alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
        slots.forEach(sl => sl.dispose());
      }
    };
  };
})();
