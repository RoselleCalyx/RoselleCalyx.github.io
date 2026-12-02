/* =====================================================================
   Saturn & Cassini — the home page story.

   Everything is placed in the coordinates of the painting (1672 × 941)
   via window.HOME_FRAME, so the live layers line up with the painted
   foreground (assets/home-landscape.webp) on every screen.

   Layers, back to front:
     #sky (sky.js)  stars, Milky Way, shooting stars
     #saturn        horizon glow, ray-traced Saturn, moons
     .hero-land     original painting
     #fx            inner rings and ice, then the visible outer ring above them
     #rings         Cassini and ablation, with planet-depth and contour masks
   The traveller, cat, plants and near ridge cut the animated layers to their
   traced contours; painted clouds and distant scenery do not hide the craft.

   Scrolling through .story moves Cassini toward Saturn; it enters the
   atmosphere, breaks apart and becomes light — 15 September 2017.
   ===================================================================== */
(function () {
  const story = document.querySelector(".story");
  const hero = document.getElementById("hero");
  const cvS = document.getElementById("saturn"), cS = cvS && cvS.getContext("2d");
  const cvF = document.getElementById("fx"), cF = cvF && cvF.getContext("2d");
  const cvR = document.getElementById("rings"), cR = cvR ? cvR.getContext("2d") : cF;   // spacecraft, wake and foreground occlusion
  if (!story || !cS || !cF) return;
  const land = document.getElementById("heroLand");
  const living=window.HomeLife?.create(land);
  const ui = document.getElementById("heroUI");
  const cosmos = document.getElementById("heroCosmos");
  const paintedSky = document.createElement("canvas"), paintedContext = paintedSky.getContext("2d");
  paintedSky.className = "hero-painted-sky";
  if (cosmos) cosmos.appendChild(paintedSky);
  const veil = document.getElementById("heroVeil");
  const dim = document.getElementById("heroDim");
  const finale = document.getElementById("finale");
  const logEl = document.getElementById("missionLog");
  const finaleCount = document.getElementById("finaleCount");
  const cvFall=document.getElementById('starFall'),cFall=cvFall?.getContext('2d');
  const bio = document.getElementById('about');
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lowPower = (navigator.hardwareConcurrency || 4) <= 4 || matchMedia("(pointer: coarse)").matches;

  /* ---------- the painting's geometry ---------- */
  const LAND_Y0 = 180;                                  // the foreground image starts at this row
  const SAT = { x: 573, y: 318, R: 262 };              // Saturn in painting pixels
  const TILT = 0.31;                                     // on-screen tilt of the ring plane
  const B = 0.33;                                        // ring opening angle (~19°)
  const MOONS = [{ r: 30 }, { r: 15 }]; // Titan and Enceladus; CassiniFlight places both on their orbits
  const SUN = { x: 960, y: 602 };                        // the glow on the horizon

  const LOG = [
    [.12, "2004–2017 · Saturn", "Thirteen years. A world beyond imagining."],
    [.27, "2017 · The Grand Finale", "Twenty-two orbits between a planet and its rings."],
    [.49, "11 September · A final kiss goodbye", "Titan bends the path toward Saturn, one last time."],
    [.62, "15 September 2017 · The final approach", "The antenna stays pointed home. The instruments keep listening."],
    [.738, "Into the atmosphere · 120,000 km/h", "For a few more moments, the data keeps coming."],
    [.77, "The final signal", "A small light becomes part of a giant world."],
    [.85, "", ""]
  ];

  /* ---------- math ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const h1 = (i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  const n1 = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };

  /* ---------- Saturn colour tables (soft cream and peach, as painted) ---------- */
  const BANDS = [
    [-90, 128, 128, 132], [-60, 176, 156, 132], [-40, 206, 178, 146], [-24, 226, 198, 164],
    [-12, 240, 216, 184], [-3, 248, 230, 202], [5, 242, 220, 186], [11, 212, 172, 132],
    [16, 230, 198, 160], [22, 204, 164, 124], [29, 230, 202, 166], [37, 202, 168, 130],
    [46, 222, 196, 162], [56, 186, 166, 140], [66, 158, 150, 140], [78, 128, 132, 140], [90, 112, 118, 128]
  ];
  const bandLUT = new Float32Array(721 * 3);
  for (let i = 0; i <= 720; i++) {
    const lat = -90 + i / 4;
    let k = 0;
    while (k < BANDS.length - 2 && BANDS[k + 1][0] < lat) k++;
    const a = BANDS[k], b = BANDS[k + 1], t = smooth(0, 1, (lat - a[0]) / (b[0] - a[0]));
    for (let c = 0; c < 3; c++) bandLUT[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * t;
  }
  const RMIN = 1.05, RMAX = 2.36, RN = 4096;
  const ringO = new Float32Array(RN), ringC = new Float32Array(RN * 3);
  for (let i = 0; i < RN; i++) {
    const r = RMIN + ((RMAX - RMIN) * i) / (RN - 1);
    let o = 0, col = [0, 0, 0];
    // Irregular density waves at several scales, rather than evenly spaced stripes.
    const fine = 0.67 + 0.24 * n1(r * 143) + 0.09 * n1(r * 673);
    if (r > 1.11 && r < 1.239) { o = 0.04; col = [130, 116, 102]; }
    else if (r >= 1.239 && r < 1.527) { const t = (r - 1.239) / 0.288; o = (0.12 + 0.14 * t) * (0.55 + 0.45 * n1(r * 70)); col = [168, 146, 124]; }
    else if (r >= 1.527 && r < 1.951) {
      const t = (r - 1.527) / 0.424;
      o = 0.7 + 0.24 * Math.sin(t * Math.PI) + 0.06 * (n1(r * 95) - 0.5);
      const br = 0.88 + 0.12 * n1(r * 55);
      col = [231 * br, 217 * br, 198 * br];
    } else if (r >= 1.951 && r < 2.027) { o = 0.06 + 0.05 * n1(r * 200); col = [96, 84, 74]; }
    else if (r >= 2.027 && r < 2.269) {
      const t = (r - 2.027) / 0.242;
      o = 0.62 - 0.12 * t;
      if (Math.abs(r - 2.214) < 0.0045) o *= 0.12;
      if (Math.abs(r - 2.265) < 0.0016) o *= 0.3;
      col = [211, 201, 185];
    } else if (Math.abs(r - 2.324) < 0.0035) { o = 0.38; col = [236, 220, 196]; }
    const edgeFade = smooth(1.11, 1.125, r) * (1 - smooth(2.266, 2.269, r));
    const density = o * fine * (r < 2.27 ? edgeFade : 1);
    // Slant through the ring plane determines transmission; dense and dusty
    // regions retain different optical depths instead of a uniform flat wash.
    ringO[i] = clamp(1 - Math.exp(-density * 0.65 / Math.sin(B)), 0, 1);
    ringC[i * 3] = col[0]; ringC[i * 3 + 1] = col[1]; ringC[i * 3 + 2] = col[2];
  }
  (function () {
    const tmp = ringO.slice();
    for (let i = 2; i < RN - 2; i++) ringO[i] = (tmp[i - 2] + 2 * tmp[i - 1] + 3 * tmp[i] + 2 * tmp[i + 1] + tmp[i + 2]) / 9;
  })();
  const ringIdx = (r) => (((r - RMIN) / (RMAX - RMIN)) * (RN - 1)) | 0;

  // yield between chunks (MessageChannel is not throttled like setTimeout)
  const mc = new MessageChannel(), queue = [];
  mc.port1.onmessage = () => { const f = queue.shift(); if (f) f(); };
  const yieldThen = (f) => { queue.push(f); mc.port2.postMessage(0); };

  /* ---------- ray-trace Saturn once per size ---------- */
  let buildToken = 0;
  function renderSaturn(Rp, done) {
    const token = ++buildToken;
    const sB = Math.sin(B), cB = Math.cos(B);
    let Lx = 0.74, Ly = 0.08, Lz = 0.67;                 // sunlight from the right, as in the painting
    const ll = Math.hypot(Lx, Ly, Lz); Lx /= ll; Ly /= ll; Lz /= ll;
    const Ln = Ly * cB + Lz * sB;
    const w = Math.ceil(2 * RMAX * Rp + 6), h = Math.ceil(2 * Math.max(1, RMAX * sB) * Rp + 8);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const c2 = cv.getContext("2d");
    const img = c2.createImageData(w, h), D = img.data;
    const outer = c2.createImageData(w, h), OD = outer.data;
    const inner = c2.createImageData(w, h), ID = inner.data;     // B and C rings, inside the Cassini division
    const CASSINI_DIV = 1.951;
    const ox = w / 2, oy = h / 2, edge = 1 + 3 / Rp;
    const rc = [0, 0, 0];
    function ring(x, y) {
      const zr = (-y * cB) / sB;
      const rr = Math.sqrt(x * x + y * y + zr * zr);
      if (rr <= RMIN || rr >= RMAX) return 0;
      const i = ringIdx(rr), o = ringO[i];
      if (o < 0.003) return 0;
      const azimuth = Math.atan2(zr, x);
      const grain = 0.97 + 0.06 * h1(Math.floor(x * Rp) * 17 + Math.floor(y * Rp) * 131);
      const scatter = 0.045 * Math.cos(azimuth - Math.atan2(Lz, Lx));
      let lit = (0.56 + 0.66 * Ln + 0.14 * Math.max(0, x / rr) + scatter) * grain;
      const bq = x * Lx + y * Ly + zr * Lz, disc = bq * bq - (rr * rr - 1);
      if (disc > 0 && -bq - Math.sqrt(disc) > 0) lit *= 1 - 0.93 * Math.min(1, disc * 30);
      rc[0] = ringC[i * 3] * lit; rc[1] = ringC[i * 3 + 1] * lit; rc[2] = ringC[i * 3 + 2] * lit;
      return o;
    }
    let row = 0;
    function chunk() {
      if (token !== buildToken) return;
      const t0 = performance.now();
      for (; row < h && performance.now() - t0 < 24; row++) {
        const py = row;
        for (let px = 0; px < w; px++) {
          const x = (px + 0.5 - ox) / Rp;
          let ar = 0, ag = 0, ab = 0, aa = 0;
          let ro = 0, rr0 = 0, rg0 = 0, rb0 = 0;
          for (let s = 0; s < 2; s++) {
            const o = ring(x, (oy - py - 0.25 - 0.5 * s) / Rp);
            ro += o * 0.5; rr0 += rc[0] * o * 0.5; rg0 += rc[1] * o * 0.5; rb0 += rc[2] * o * 0.5;
          }
          const y = (oy - py - 0.5) / Rp;
          const zr = (-y * cB) / sB;
          if (ro > 0) { rr0 /= ro; rg0 /= ro; rb0 /= ro; }
          const d2 = x * x + y * y;
          let front = true;
          if (d2 < edge) {
            const dist = Math.sqrt(d2);
            const cov = clamp((1 - dist) * Rp + 0.5, 0, 1);
            let nx = x, ny = y, nz = 0;
            if (dist >= 1) { nx /= dist; ny /= dist; } else nz = Math.sqrt(1 - d2);
            front = zr > nz;
            if (ro > 0 && !front) { ar = rr0 * ro; ag = rg0 * ro; ab = rb0 * ro; aa = ro; }
            if (cov > 0) {
              const sinLat = ny * cB + nz * sB;
              const lat = Math.asin(clamp(sinLat, -1, 1)) * 57.29578;
              const lon = Math.atan2(ny * sB - nz * cB, nx);
              const latW = lat + 0.6 * Math.sin(lon * 5 + lat * 0.23) * smooth(8, 30, Math.abs(lat)) * (1 - smooth(55, 75, Math.abs(lat)));
              const li = Math.round((clamp(latW, -90, 90) + 90) * 4) * 3;
              let br = bandLUT[li], bg = bandLUT[li + 1], bb = bandLUT[li + 2];
              const m = 1 + 0.08 * (n1(latW * 2.1) - 0.5) + 0.07 * (n1(latW * 9.3 + Math.sin(lon * 3) * 0.6) - 0.5);
              br *= m; bg *= m; bb *= m;
              const dl = nx * Lx + ny * Ly + nz * Lz;
              let sh = Math.pow(Math.max(0, dl), 0.7) * 1.08 * smooth(-0.12, 0.2, dl);
              sh *= 0.62 + 0.38 * Math.pow(nz, 0.3);
              const ts = -sinLat / Ln;
              if (ts > 0) {
                const qx = nx + ts * Lx, qy = ny + ts * Ly, qz = nz + ts * Lz;
                const rq = Math.sqrt(qx * qx + qy * qy + qz * qz);
                if (rq > RMIN && rq < RMAX) sh *= 1 - 0.78 * ringO[ringIdx(rq)];
              }
              // the night side keeps a faint cold ringshine, like the painting's grey-blue limb
              let pr = br * sh + 26 * (1 - sh), pg = bg * sh + 30 * (1 - sh), pb = bb * sh + 42 * (1 - sh);
              const rim = Math.pow(1 - nz, 2.5) * Math.max(0, dl + 0.2);
              pr += 60 * rim; pg += 40 * rim; pb += 22 * rim;
              ar = pr * cov + ar * (1 - cov); ag = pg * cov + ag * (1 - cov); ab = pb * cov + ab * (1 - cov);
              aa = cov + aa * (1 - cov);
            }
          }
          const seen = ro > 0 && (front || d2 >= edge);
          const isInner = seen && Math.sqrt(x * x + y * y + zr * zr) < CASSINI_DIV;
          const k = (py * w + px) * 4;
          if (isInner) { ID[k] = rr0; ID[k + 1] = rg0; ID[k + 2] = rb0; ID[k + 3] = ro * 255; }   // drawn above every other layer
          if(seen&&!isInner){OD[k]=rr0;OD[k+1]=rg0;OD[k+2]=rb0;OD[k+3]=ro*255;}
          if (aa > 0) {
            D[k] = ar / aa; D[k + 1] = ag / aa; D[k + 2] = ab / aa; D[k + 3] = aa * 255;

          }
        }
      }
      if (row < h) yieldThen(chunk);
      else {
        c2.putImageData(img, 0, 0);
        const rings = document.createElement("canvas"); rings.width = w; rings.height = h;
        rings.getContext("2d").putImageData(outer, 0, 0);
        const inn = document.createElement("canvas"); inn.width = w; inn.height = h;
        inn.getContext("2d").putImageData(inner, 0, 0);
        cv.outerRings = rings; cv.innerRings = inn; done(cv);
      }
    }
    chunk();
  }


  // Cache a lit sphere with surface relief; no texture work runs during animation.
  // Cassini global maps, NASA/JPL-Caltech/SSI: Titan's surface at 938 nm
  // (PIA19658) and Enceladus in colour (PIA18435). Sampled once per layout.
  const MOON_MAPS = {};
  for (const name of ["titan", "enceladus"]) {
    const img = new Image();
    img.fetchPriority = "low";
    img.decoding = "async";
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, c.width, c.height).data;
      let mean = 0; for (let i = 0; i < data.length; i += 4) mean += data[i] + data[i + 1] + data[i + 2];
      MOON_MAPS[name] = { w: c.width, h: c.height, data, mean: mean / (data.length / 4 * 3 * 255) };
      moonCache.clear();
    };
    img.src = `assets/planets/${name}.webp`;
  }
  // Equatorial view of a sphere; returns the map colour (0–1) at a disc pixel.
  function mapAt(map, nx, ny, nz, lon0) {
    const lat = Math.asin(clamp(-ny, -1, 1)), lon = lon0 + Math.atan2(nx, nz);
    const u = ((lon / (Math.PI * 2)) % 1 + 1) % 1, v = .5 - lat / Math.PI;
    const k = (Math.min(map.h - 1, Math.floor(v * map.h)) * map.w + Math.floor(u * map.w)) * 4;
    return [map.data[k] / 255, map.data[k + 1] / 255, map.data[k + 2] / 255];
  }
  const sunlit = (nx, ny, nz) => .08 + .92 * Math.pow(Math.max(0, nx * -.66 + ny * .35 + nz * .66), .7);
  // Titan: a thick orange haze over the mapped surface. The dark dune seas show
  // faintly, as in Cassini's near-infrared views; a blue haze layer rims it.
  function titanSprite(r, face) {
    const size = Math.ceil(r * 2.4 + 6), cv = document.createElement("canvas");
    cv.width = cv.height = size;
    const c = cv.getContext("2d"), im = c.createImageData(size, size), mid = size / 2, map = MOON_MAPS.titan;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const nx = (x + .5 - mid) / r, ny = (y + .5 - mid) / r, dd = nx * nx + ny * ny, d = Math.sqrt(dd), k = (y * size + x) * 4;
      if (d < 1) {
        const nz = Math.sqrt(1 - dd), light = sunlit(nx, ny, nz);
        const ground = map ? mapAt(map, nx, ny, nz, face)[0] : .5;
        // Surface contrast fades toward the limb, where the haze path is longest.
        const contrast = .42 * nz, tone = (1 + contrast * (ground - .55)) * (1 - .3 * Math.pow(d, 5));
        im.data[k] = clamp(238 * tone * light, 0, 255); im.data[k + 1] = clamp(158 * tone * light, 0, 255); im.data[k + 2] = clamp(70 * tone * light, 0, 255);
        im.data[k + 3] = clamp((1 - d) * r, 0, 1) * 255;
      } else if (d < 1.18) {
        const a = (1 - (d - 1) / .18) ** 2 * Math.max(0, .25 + .75 * (nx * -.66 + ny * .35) / d);
        im.data[k] = 120; im.data[k + 1] = 170; im.data[k + 2] = 230; im.data[k + 3] = a * 150;
      }
    }
    c.putImageData(im, 0, 0); return cv;
  }
  // Enceladus: the brightest ice in the system, with its south-polar plume.
  function enceladusSprite(r, face) {
    const size = Math.ceil(r * 4.6 + 6), cv = document.createElement("canvas");
    cv.width = cv.height = size;
    const c = cv.getContext("2d"), im = c.createImageData(size, size), mid = size / 2, map = MOON_MAPS.enceladus;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const nx = (x + .5 - mid) / r, ny = (y + .5 - mid) / r, dd = nx * nx + ny * ny, d = Math.sqrt(dd), k = (y * size + x) * 4;
      if (d < 1) {
        // Albedo near 1: lift the night side a little and keep the day side white.
        // The map supplies relative detail around its mean; the albedo stays near white.
        const nz = Math.sqrt(1 - dd), light = .16 + .84 * sunlit(nx, ny, nz), ice = map ? mapAt(map, nx, ny, nz, face) : [1, 1, 1];
        const tone = v => .95 * Math.pow(v / (map ? map.mean : 1), .85);
        im.data[k] = clamp(250 * tone(ice[0]) * light, 0, 255); im.data[k + 1] = clamp(253 * tone(ice[1]) * light, 0, 255); im.data[k + 2] = clamp(258 * tone(ice[2]) * light, 0, 255);
        im.data[k + 3] = clamp((1 - d) * r, 0, 1) * 255;
      } else if (ny > .55 && d < 2.25) {
        // The plume: a fan of ice below the south pole, brightest at the vents.
        const a = Math.max(0, 1 - Math.abs(nx) / (.22 + .5 * (ny - .55))) * Math.pow(1 - (d - 1) / 1.25, 1.6);
        im.data[k] = 200; im.data[k + 1] = 232; im.data[k + 2] = 255; im.data[k + 3] = a * 165;
      }
    }
    c.putImageData(im, 0, 0); return cv;
  }
  // Tidally locked moons show a face that turns with their orbit. Sprites are
  // re-rendered only when that face moves by 2 degrees or the layout changes.
  const moonCache = new Map();
  function moonSprite(i, face) {
    const r = MOONS[i].r * F.S * dpr, step = Math.round(face / (Math.PI / 90)), key = i + "|" + step + "|" + r.toFixed(2);
    let entry = moonCache.get(i);
    if (!entry || entry.key !== key) {
      entry = { key, cv: (i === 0 ? titanSprite : enceladusSprite)(r, step * Math.PI / 90) };
      moonCache.set(i, entry);
    }
    return entry.cv;
  }

  // The painted clouds give way wherever they rise into Saturn's rings: everything
  // above the near arc of the outer edge (the A ring, 2.27 Saturn radii) fades
  // out. A 48 px strip just under the ring edge keeps a little cloud for a soft
  // join; beyond the ring tips the clouds are untouched.
  const A = 2.269 * SAT.R, SIN_B = Math.sin(B), Bm = A * SIN_B;
  const A2 = 2.42 * SAT.R, ct = Math.cos(TILT), st = Math.sin(TILT);
  function ringCut(px, py) {
    const dx = px - SAT.x, dy = py - SAT.y, u = dx * ct + dy * st, v = -dx * st + dy * ct;
    const q = Math.min(1, Math.abs(u) / A), edge = Bm * Math.sqrt(Math.max(0, 1 - q * q));
    const keep = smooth(edge - 40, edge + 8, v);                 // 0 inside the ring band, 1 below it
    const reach = 1 - smooth(0.97 * A, 1.03 * A, Math.abs(u));   // no cut beyond the ring tips
    // Above the traveller, one smooth arc concentric with the rings (2.42 Saturn
    // radii, just outside the A ring) passes just over her head and rises to the
    // left with the ring band, trimming the cumulus tops along the same curve.
    // It hands back to the ring-edge cut toward the bright horizon on the right.
    const q2 = Math.min(1, Math.abs(u) / A2), arc = A2 * SIN_B * Math.sqrt(Math.max(0, 1 - q2 * q2));
    const arcKeep = 1 - (1 - smooth(arc - 30, arc + 12, v)) * (1 - smooth(760, 880, px));
    return Math.min(1 - (1 - keep) * reach, arcKeep);
  }

  // Feather the original cutout in canvas while keeping the traveller and cat opaque.
  const landscape = new Image();
  landscape.fetchPriority = "high";
  landscape.decoding = "async";
  landscape.onload = async () => {
    try { await landscape.decode(); } catch { /* The loaded image can still be drawn. */ }
    land.width = landscape.naturalWidth; land.height = landscape.naturalHeight;
    const c = land.getContext("2d"); c.drawImage(landscape, 0, 0);
    const W = land.width, H = land.height, radius = 6;
    const im = c.getImageData(0, 0, W, H), d = im.data;
    // Protect only the traveller, her hair and the cat, never a broad ellipse,
    // so the clouds right above her head can be cut. Inside the traced contours
    // protection is total (no fade on her head); within 6 px outside them,
    // hair-dark or skin-toned pixels are protected too, so the real hair edge
    // stays crisp even where the hand-traced line runs a pixel inside it.
    const subjects = window.HomeOcclusion?.createMask();
    const sm = subjects?.width === W && subjects.height === H
      ? subjects.getContext("2d").getImageData(0, 0, W, H).data : null;
    const rows = sm && new Uint8Array(W * H);
    if (sm) {
      // Dilate the contour horizontally, using a moving count for the 13-pixel window.
      for (let y = 0; y < H; y++) {
        const row = y * W;
        let hits = 0;
        for (let x = 0; x < Math.min(W, radius); x++) hits += sm[(row + x) * 4 + 3] > 16;
        for (let x = 0; x < W; x++) {
          if (x + radius < W) hits += sm[(row + x + radius) * 4 + 3] > 16;
          if (x > radius) hits -= sm[(row + x - radius - 1) * 4 + 3] > 16;
          rows[row + x] = hits > 0;
        }
      }
    }
    for (let x = 0; x < W; x++) {
      let edge = -1, near = 0;
      if (rows) for (let y = 0; y < Math.min(H, radius); y++) near += rows[y * W + x];
      for (let y = 0; y < H; y++) {
        if (rows) {
          if (y + radius < H) near += rows[(y + radius) * W + x];
          if (y > radius) near -= rows[(y - radius - 1) * W + x];
        }
        const k = (y * W + x) * 4;
        if (edge < 0 && d[k + 3] > 48) edge = y;
        if (edge < 0) { d[k + 3] = 0; continue; }
        if (d[k + 3] === 0 || (sm && sm[k + 3] > 16)) continue;
        if (near) {
          const r = d[k], g = d[k + 1], b = d[k + 2], lum = .2126 * r + .7152 * g + .0722 * b;
          if (lum < 22 || (lum < 130 && r - b > 55)) continue;
        }
        const protection = sm ? 0 : 1 - smooth(.65, 1, Math.hypot((x - 580) / 220, (y + LAND_Y0 - 650) / 240));
        const edgeFade = smooth(0, 100, y - edge);
        const feather = edgeFade + protection * (1 - edgeFade);
        // The traveller and cat stay whole even where their heads near the ring edge.
        const cut = ringCut(x, y + LAND_Y0);
        d[k + 3] *= feather * (cut + protection * (1 - cut));
      }
    }
    c.putImageData(im, 0, 0);
    living?.prepare();
    window.CassiniArt?.prepareModel?.();
  };
  landscape.onerror = () => window.CassiniArt?.prepareModel?.();
  landscape.src = "assets/home-landscape.webp";
  function skyStyle() {
    document.body.dataset.homeSky = window.Sky ? Sky.style : "realist";
  }
  addEventListener("skystyle", skyStyle); skyStyle();

  /* ---------- layout ---------- */
  let vw = 0, vh = 0, dpr = 1, F = null, planet = null, planetAt = 0, Rpx = 0;
  let layoutDirty = false;
  let camera = null;
  const P = (x, y) => {
    if (!camera) return [(F.left+x*F.S)*dpr,(F.top+y*F.S)*dpr];
    return [(camera.x+(x-SAT.x)*F.S*camera.zoom)*dpr,
      (camera.y+(y-SAT.y)*F.S*camera.zoom)*dpr];
  };
  function layout() {
    // Only width/orientation changes resize phone art; toolbar motion changes its visible crop.
    window.HOME_ART_SIZE?.();
    const r = cvS.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    // Four full-screen layers: 1.5x keeps edges crisp at a third less fill than 2x.
    const nextDpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.5);
    if (F && r.width === vw && r.height === vh && nextDpr === dpr) {
      living?.layout(); // The painting also tracks DPR above the effects canvas's cap.
      return;
    }
    vw = r.width; vh = r.height;
    dpr = nextDpr;
    cvS.width = cvF.width = Math.round(vw * dpr);
    cvS.height = cvF.height = Math.round(vh * dpr);
    if (cvR) { cvR.width = cvS.width; cvR.height = cvS.height; }
    if(cvFall){cvFall.width=cvS.width;cvFall.height=cvS.height;}
    F = window.HOME_FRAME(vw, vh);
    if (land) {
      land.style.width = F.IW * F.S + "px";
      land.style.height = (F.IH-LAND_Y0)*F.S+'px';
      land.style.left = F.left + "px";
      land.style.top = F.top + LAND_Y0 * F.S + "px";
    }
    living?.layout();
    const want = Math.min(Math.round(SAT.R * F.S * dpr), lowPower ? 320 : 480);
    if (!planet || Math.abs(want - Rpx) / Rpx > 0.08) {
      const first = !planet;
      const full = () => renderSaturn(want, (cv) => { planet = cv; Rpx = want; });
      if (first) {
        // a quick low-resolution pass so Saturn appears at once, then the full render
        renderSaturn(Math.max(60, Math.round(want / 4)), (cv) => { planet = cv; Rpx = Math.max(60, Math.round(want / 4)); planetAt = performance.now(); full(); });
      } else full();
    }
    moonCache.clear();
    placeVeil();
  }
  function placeVeil() {
    if (!veil) return;                                      // deep space wrapped around the planet and its rings
    const R = SAT.R * F.S, w = R * 4.8, h = R * 2.8;
    veil.style.width = w + "px"; veil.style.height = h + "px";
    veil.style.transform = `translate(${F.left + SAT.x * F.S - w / 2}px, ${F.top + SAT.y * F.S - h / 2}px) rotate(${TILT}rad)`;
  }
  // Titan (0) and Enceladus (1) follow their compressed orbits; nearer means
  // slightly larger. Far-side moons are drawn before Saturn, so it hides them.
  function drawMoon(c, i, pose) {
    const sprite = moonSprite(i, pose.face);
    const [x, y] = P(pose.x, pose.y), k = camera.zoom / (1 + Math.max(-.4, pose.z / SAT.R) * .12);
    const w = sprite.width * k, h = sprite.height * k;
    c.drawImage(sprite, x - w / 2, y - h / 2, w, h);
  }

  /* ---------- Cassini, drawn as in the painting: boom forward, dish behind ---------- */
  function drawCassini(c, x, y, s, ang, orientation, light) {
    if (window.CassiniArt) CassiniArt.draw(c, x, y, s, ang, orientation, light);
  }

  const FIRE = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,240,1)"); gr.addColorStop(0.25, "rgba(255,206,120,.8)");
    gr.addColorStop(0.6, "rgba(255,120,40,.25)"); gr.addColorStop(1, "rgba(255,70,10,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
  })();
  function spr(c, x, y, size, a) {
    c.globalAlpha = clamp(a, 0, 1);
    c.drawImage(FIRE, x - size / 2, y - size / 2, size, size);
  }

  /* ---------- atmospheric emission, aligned with velocity rather than dish ---------- */
  // Follow the actual recent descent rather than swinging a rigid exhaust
  // cone around the hull. Every emitting parcel originates after entry.
  function wakePoint(t,path,width,motionTime) {
    const at=t*(path.length-1),i=Math.min(path.length-2,Math.floor(at)),mix=at-i;
    const a=path[i],b=path[i+1],angle=Math.atan2(b.y-a.y,b.x-a.x);
    const nx=-Math.sin(angle),ny=Math.cos(angle);
    const ripple=Math.sin(t*13-motionTime*1.7)*width*.12*t*Math.sin(Math.PI*t);
    return {x:a.x+(b.x-a.x)*mix+nx*ripple,y:a.y+(b.y-a.y)*mix+ny*ripple,nx,ny,angle};
  }
  function drawJet(c,path,width,heat,motionTime,opacity) {
    const N=lowPower?26:44;
    for(let i=0;i<N;i++){
      const t=(i+.5)/N,q=wakePoint(t,path,width,motionTime);
      const fade=Math.pow(1-t,1.05),spread=width*(.4+1.5*Math.sqrt(t))*Math.pow(1-t,.72);
      const before=wakePoint(Math.max(0,t-1/N),path,width,motionTime);
      const after=wakePoint(Math.min(1,t+1/N),path,width,motionTime);
      const along=Math.max(width*.3,Math.hypot(after.x-before.x,after.y-before.y)*.85);
      c.save();c.translate(q.x,q.y);c.rotate(q.angle);
      c.globalAlpha=opacity*fade*(.48+.34*heat);
      c.drawImage(FIRE,-along,-spread*1.8,along*2,spread*3.6);
      c.globalAlpha=opacity*fade*.48;
      c.drawImage(FIRE,-along,-spread*.32,along*2,spread*.64);c.restore();
    }
  }

  // Shared orbit coordinates drive the hull, wake, occlusion and final remnant.
  const flight = progress => CassiniFlight.sample(progress, vw < 760);
  const FINAL_ENTRY = .785;
  const burnFlight = progress => flight(Math.min(progress, FINAL_ENTRY));

  function drawEntryFire(c,x,y,S,f,e,progress,motionTime) {
    const heat=e.plume,width=(3+23*heat)*S,end=Math.min(progress,FINAL_ENTRY);
    const history=Math.min(end-.737,.048),path=[];
    const back=f.motionAngle+Math.PI,bx=Math.cos(back),by=Math.sin(back);
    for(let i=0;i<=48;i++){
      const q=burnFlight(end-history*i/48),[px,py]=P(q.x,q.y),dx=px-x,dy=py-y;
      const point={x:dx*bx+dy*by,y:-dx*by+dy*bx};
      path.push(point);
    }
    c.save();c.translate(x,y);c.rotate(back);
    c.globalCompositeOperation='lighter';
    if(heat>0){
      drawJet(c,path,width,heat,motionTime,heat*e.fade);
      const ribbons=lowPower?3:5;
      for(let i=0;i<ribbons;i++){
        const side=(i/(ribbons-1)-.5)*2,phase=motionTime*1.7+i*1.8;
        const tail=path[path.length-1],g=c.createLinearGradient(0,0,tail.x,tail.y);
        g.addColorStop(0,'rgba(255,253,232,.46)');g.addColorStop(.1,'rgba(255,227,177,.36)');
        g.addColorStop(.36,'rgba(250,161,83,.36)');g.addColorStop(.75,'rgba(218,88,45,.1)');g.addColorStop(1,'rgba(218,88,45,0)');
        c.globalAlpha=heat*e.fade*.48;c.strokeStyle=g;c.lineWidth=(.45+heat*.65)*S;c.lineCap='round';c.beginPath();
        for(let j=0;j<=32;j++){
          const t=j/32,q=wakePoint(t,path,width,motionTime);
          const spread=(side+Math.sin(t*19-phase)*.23*t)*width*Math.sin(Math.PI*t)*(.3+t);
          j?c.lineTo(q.x+q.nx*spread,q.y+q.ny*spread):c.moveTo(q.x+q.nx*spread,q.y+q.ny*spread);
        }
        c.stroke();
      }
      for(let i=0;i<(lowPower?24:48);i++){
        const t=(h1(i+9)+motionTime*.13)%1,q=wakePoint(t,path,width,motionTime);
        const side=(h1(i+80)-.5)*width*2.6*Math.sin(Math.PI*t);
        spr(c,q.x+q.nx*side,q.y+q.ny*side,(2+h1(i+56)*7)*S,Math.pow(1-t,1.4)*heat*e.fade*.7);
      }
    }
    // A restrained bow shock cups the leading face, then opens into the wake.
    // It is incandescent atmospheric gas, not an engine plume or an explosion.
    const shock=(5+9*heat)*S;
    c.globalAlpha=e.sheath*e.fade*(.22+.4*heat);
    c.strokeStyle='rgba(255,239,207,.9)';c.lineWidth=(.65+heat)*S;c.beginPath();
    c.ellipse(-2*S,0,shock*.55,shock,-Math.PI/2,-Math.PI,0);c.stroke();
    spr(c,-3*S,0,(32+36*heat)*S,e.sheath*e.fade*(.22+.23*heat));
    spr(c,0,0,(7+7*heat)*S,e.sheath*e.fade*.9);
    c.restore();
  }

  function drawFinalLight(c,x,y,S,strength,scale=1) {
    const r=110*S*scale;
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha=strength;
    const halo=c.createRadialGradient(x,y,0,x,y,r);
    halo.addColorStop(0,'rgba(255,244,213,.88)');halo.addColorStop(.09,'rgba(255,225,165,.75)');
    halo.addColorStop(.27,'rgba(255,162,71,.35)');halo.addColorStop(.58,'rgba(201,72,41,.12)');halo.addColorStop(1,'rgba(170,68,42,0)');
    c.fillStyle=halo;c.fillRect(x-r,y-r,r*2,r*2);
    // Soft diffraction through the burning vapour, with an incandescent core.
    c.save();c.translate(x,y);c.scale(1,.055);c.fillStyle=halo;c.translate(-x,-y);c.fillRect(x-r*1.5,y-r,r*3,r*2);c.restore();
    spr(c,x,y,60*S*scale,strength*.8);spr(c,x,y,18*S*scale,strength);
    c.restore();
  }

  // Deterministic geometry preserves the same entry and breakup when scrolling back.
  function drawArrival(c, progress, S, motionTime) {
    const f=burnFlight(progress),[x,y]=P(f.x,f.y),s=f.scale*S;
    const e=CassiniFlight.entryEffects(progress);
    if(e.sheath>0&&e.fade>0)drawEntryFire(c,x,y,S*.72,f,e,progress,motionTime);
    if(e.hull>0){c.save();c.globalAlpha=e.hull;drawCassini(c,x,y,s,f.angle,f.orientation,CassiniFlight.illumination(f,progress));c.restore();}
    // Ablation follows the velocity; fragments lag in the wake under drag.
    const breakup=e.breakup,fade=e.embers;
    if(breakup>0&&fade>0){
      c.save();c.globalCompositeOperation='lighter';
      const back=f.motionAngle+Math.PI;
      for(let i=0;i<(lowPower?16:36);i++){
        const age=breakup*(.2+.8*h1(i+210)),angle=back+(h1(i+140)-.5)*.16;
        const distance=(12+h1(i+170)*155)*age*S;
        const px=x+Math.cos(angle)*distance,py=y+Math.sin(angle)*distance;
        c.strokeStyle=`rgba(255,207,143,${fade*(1-age)*.5})`;
        c.lineWidth=(.3+h1(i+88)*.65)*S;c.beginPath();c.moveTo(px,py);
        c.lineTo(px+Math.cos(back)*9*S*age,py+Math.sin(back)*9*S*age);c.stroke();
        spr(c,px,py,(1.5+h1(i+310)*4)*S,fade*(1-age)*.35);
      }
      c.restore();
    }
    c.globalAlpha=1;c.globalCompositeOperation='source-over';
  }

  // Grand Finale beat (p .27–.49): which of the 22 orbits is being flown.
  function grandFinale(progress) {
    const alpha = smooth(.22, .31, progress) * (1 - smooth(.44, .53, progress));
    return { alpha, orbit: clamp(Math.floor((progress - .27) / .22 * 22), 0, 21) };
  }
  function drawOrbit(c, progress, behind) {
    const alpha=smooth(.09,.22,progress)*(1-smooth(.60,.72,progress));
    if(alpha<=0)return;
    c.save();c.lineWidth=.75*dpr;c.lineCap='round';
    for(let petal=0;petal<5;petal++){
      c.strokeStyle=`rgba(222,199,148,${alpha*(petal===0?.29:.065)})`;
      c.beginPath();let drawing=false;
      for(let i=0;i<=240;i++){
        const q=CassiniFlight.orbit(Math.PI*2*i/240,1.085+petal*.025);
        const side=q.z<0;
        if(side!==behind){drawing=false;continue;}
        const [x,y]=P(q.x+(q.x-SAT.x)*petal*.014,q.y);
        drawing?c.lineTo(x,y):c.moveTo(x,y);drawing=true;
      }
      c.stroke();
    }
    // The 22 Grand Finale orbits dive between Saturn and its innermost ring.
    // Flown orbits stay as faint petals; the current one is a slightly brighter
    // gold, the same palette as the orbit trace, so nothing flashes in.
    const finale=grandFinale(progress);
    if(finale.alpha>0){
      for(let petal=0;petal<22;petal++){
        const current=petal===finale.orbit;
        c.lineWidth=(current?.9:.55)*dpr;
        c.strokeStyle=`rgba(232,208,156,${finale.alpha*(current?.26:petal<finale.orbit?.09:.03)})`;
        c.beginPath();let drawing=false;
        for(let i=0;i<=200;i++){
          const q=CassiniFlight.orbit(Math.PI*2*i/200,1.03,(petal-10.5)*.014);
          if((q.z<0)!==behind){drawing=false;continue;}
          const [x,y]=P(q.x,q.y);drawing?c.lineTo(x,y):c.moveTo(x,y);drawing=true;
        }
        c.stroke();
      }
    }
    // Short luminous arc records only the spacecraft's recent passage.
    c.lineWidth=1.15*dpr;
    for(let i=0;i<30;i++){
      const t=progress-i*.0009,q=flight(t),r=flight(t-.0009);
      if(q.behind!==behind)continue;
      c.strokeStyle=`rgba(245,223,175,${alpha*(1-i/30)*.48})`;
      c.beginPath();c.moveTo(...P(q.x,q.y));c.lineTo(...P(r.x,r.y));c.stroke();
    }
    c.restore();
  }

  function drawRingImage(c, S, image) {
    if (!planet || !image) return;
    const [px, py] = P(SAT.x, SAT.y), k = SAT.R * S / Rpx;
    c.save(); c.translate(px, py); c.rotate(TILT); c.scale(k, k);
    c.drawImage(image, -planet.width / 2, -planet.height / 2); c.restore();
  }
  function drawRingDust(c, S, motionTime) {
    const [px, py] = P(SAT.x, SAT.y);
    drawRingImage(c, S, planet && planet.innerRings);
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    for (let i = 0; i < (lowPower ? 100 : 240); i++) {
      const radius = SAT.R * (1.55 + h1(i + 50) * .75), a = h1(i + 110) * Math.PI + motionTime * .009 / (radius / SAT.R);
      const dx = Math.cos(a) * radius, dy = Math.sin(a) * radius * Math.sin(B);
      const x = px + (dx * ct - dy * st) * S, y = py + (dx * st + dy * ct) * S;
      if (Math.hypot(dx, dy) < SAT.R * 1.035) continue;
      c.fillStyle = "rgba(235,224,206," + (.10 + h1(i + 310) * .20) + ")";
      const size = (.2 + h1(i + 410) * .45) * S;
      c.beginPath(); c.ellipse(x, y, size, size * .58, TILT, 0, Math.PI * 2); c.fill();
    }
  }

  /* ---------- wheel intent ---------- */
  // Small trackpad bumps should not advance the opening story. Once a
  // gesture is deliberate, release its accumulated distance without a jump.
  const HOME_WHEEL_INTENT_PX = 80, HOME_WHEEL_IDLE_MS = 280;
  const homeWheel = { last: -Infinity, direction: 0, total: 0, scrolling: false };
  function resetHomeWheel() {
    homeWheel.last = -Infinity; homeWheel.direction = 0;
    homeWheel.total = 0; homeWheel.scrolling = false;
  }
  function hasNativeScrollTarget(target) {
    if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return true;
    for (let el = target; el && el !== story; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) return true;
    }
    return false;
  }
  story.addEventListener("wheel", (e) => {
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? (window.visualViewport?.height || innerHeight) : 1;
    const dy = e.deltaY * unit;
    // Reading below the sticky scene, browser gestures, and open overlays
    // retain their native scrolling behavior.
    if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey ||
        !Number.isFinite(dy) || !dy || Math.abs(e.deltaY) <= Math.abs(e.deltaX || 0) ||
        story.getBoundingClientRect().bottom <= innerHeight + 1 ||
        document.querySelector(".nav.open, .modal.open, .lightbox.open") ||
        document.body.style.position === "fixed" || document.documentElement.style.overflow === "hidden" ||
        hasNativeScrollTarget(e.target)) {
      resetHomeWheel(); return;
    }
    e.preventDefault();
    const now = Number.isFinite(e.timeStamp) && e.timeStamp > 0 ? e.timeStamp : performance.now();
    const direction = Math.sign(dy);
    if (now < homeWheel.last || now - homeWheel.last > HOME_WHEEL_IDLE_MS || direction !== homeWheel.direction) resetHomeWheel();
    homeWheel.last = now; homeWheel.direction = direction; homeWheel.total += dy;
    if (!homeWheel.scrolling && Math.abs(homeWheel.total) < HOME_WHEEL_INTENT_PX) return;
    const distance = homeWheel.scrolling ? dy : homeWheel.total;
    homeWheel.scrolling = true; homeWheel.total = 0;
    window.scrollBy({ top: distance, left: 0, behavior: "instant" });
  }, { passive: false });
  story.addEventListener("pointerleave", resetHomeWheel);
  document.addEventListener("pointerdown", resetHomeWheel, true);
  for (const event of ["blur", "resize", "pageshow", "hashchange", "popstate", "keydown"]) addEventListener(event, resetHomeWheel);

  /* ---------- scroll progress ---------- */
  let pTarget = 0, p = 0, fallTarget=0, fall=0;
  let descent = null;
  const pinned = parseFloat(new URLSearchParams(location.search).get("p"));   // ?p=0.7 freezes the story (for previews)
  const pinnedFall = parseFloat(new URLSearchParams(location.search).get("fall")); // ?fall=0.6 previews the transition
  // Layout coordinates stay stable while the reveal transform settles or fonts load.
  function documentTop(el) {
    let y = 0;
    for (let node = el; node; node = node.offsetParent) y += node.offsetTop;
    return y;
  }
  function descentAnchor() {
    // Hidden owner sections have no layout border; stop above the next visible section instead.
    return [bio, ...["education", "news", "explore", "site-footer"].map(id => document.getElementById(id))]
      .find(el => el && !el.hidden && el.getClientRects().length);
  }
  function descentGeometry() {
    const anchor = descentAnchor();
    if (!F || !anchor) return null;
    const f = burnFlight(FINAL_ENTRY), endCamera=CassiniFlight.view(FINAL_ENTRY,vw,vh,F);
    const sx=(endCamera.x+(f.x-SAT.x)*F.S*endCamera.zoom)*dpr;
    const sy=(endCamera.y+(f.y-SAT.y)*F.S*endCamera.zoom)*dpr;
    const clearance = 2;
    const start = documentTop(story) + story.offsetHeight - vh * 1.02;
    const border = documentTop(anchor);
    const endY = Math.min(vh * .8, Math.max(sy / dpr + vh * .18, vh * .52));
    return { sx, sy, start, border, clearance, endY: endY * dpr,
      distance: Math.max(vh * .25, border - start - endY - clearance) };
  }
  function readScroll() {
    const r = story.getBoundingClientRect();
    const total = story.offsetHeight - (vh || innerHeight);
    pTarget = total > 0 ? clamp(-r.top / total, 0, 1) : 0;
    descent = descentGeometry();
    fallTarget = descent ? clamp((scrollY - descent.start) / descent.distance, 0, 1) : 0;
    const headerStart = documentTop(story) + story.offsetHeight - hero.offsetHeight;
    const headerEnd = Math.max(headerStart + 1, descent ? descent.start + descent.distance : headerStart + innerHeight * .7);
    document.body.style.setProperty("--home-header", smooth(0, 1, clamp((scrollY - headerStart) / (headerEnd - headerStart), 0, 1)).toFixed(3));
    leaving(r);
  }
  let leaveLast = -1;
  function leaving(r) {
    const H = innerHeight, k = clamp((H - r.bottom) / (H * 0.7), 0, 1), e = k * k * (3 - 2 * k);
    if (Math.abs(e - leaveLast) < 0.002) return;
    leaveLast = e;
    hero.classList.toggle("leaving", e > 0);
    hero.style.setProperty("--leave", e.toFixed(3));
    hero.style.opacity = (1 - e * 0.85).toFixed(3);
    document.body.style.setProperty("--home-sky", (0.48 + e * 0.37).toFixed(3));
  }
  addEventListener("scroll", () => { readScroll(); scheduleFrame(); }, { passive: true });

  // One light, one anchor: the retained entry flare becomes the falling remnant.
  function handoffPose(q,calm) {
    const f=burnFlight(p),[sx,sy]=P(f.x,f.y),h=cvFall.height;
    const travel=calm?0:Math.pow(q,1.35);
    const endY = descent ? descent.endY : sy + h * .18;
    // Keep the burn point's horizontal position throughout the descent.
    return {x:sx,y:sy+(endY-sy)*travel,
      sx,sy,scale:Math.pow(1-smooth(0,1,q),2)*.96+.04};
  }
  // Fade only through the last few pixels of air above the real card edge.
  // Progress-based fades used to multiply together while the ember was far away.
  function handoffFade(gap) {
    return smooth(0,24,gap);
  }
  let handoffDrawn=false;
  function clearHandoff(){
    if(handoffDrawn)cFall.clearRect(0,0,cvFall.width,cvFall.height);
    handoffDrawn=false;
  }
  function drawHandoff(calm){
    if(!cFall)return;
    clearHandoff();
    const q=fall,ignition=smooth(.778,.825,p);
    const {x,y,scale}=handoffPose(q,calm),S=F.S*dpr;
    const ceiling = descent ? (descent.border-scrollY-descent.clearance)*dpr : cvFall.height;
    const gap=(ceiling-y)/dpr;
    // The current border also handles fast scrolling; no light can cross it.
    const a=ignition*(calm?1-smooth(.8,1,Math.max(q,fallTarget)):handoffFade(gap));
    cvFall.style.opacity=a.toFixed(3);cvFall.dataset.progress=q.toFixed(3);
    cvFall.dataset.gap=gap.toFixed(2);
    hero.style.setProperty('--fall',calm?'0':smooth(0,.8,q).toFixed(3));
    if(a<.002)return;
    if(ceiling<=0)return;
    handoffDrawn=true;
    // Every halo, filament, and ash mote stays above the real biography border.
    cFall.save();
    cFall.beginPath();cFall.rect(0,0,cvFall.width,ceiling);cFall.clip();
    const retained=1-smooth(.08,.74,q);
    drawFinalLight(cFall,x,y,S,retained,scale);
    if(q<=0){cFall.restore();return;}
    const cooling=smooth(.18,.96,q),heat=1-cooling;
    const length=(28+100*smooth(0,.4,q))*(1-.48*smooth(.48,1,q))*dpr;
    cFall.globalCompositeOperation='lighter';
    // A slender amber wake replaces the broad white flare without a sudden size change.
    for(let i=0;i<(lowPower?3:5);i++){
      const side=(i-2)*1.6*dpr;
      const trail=cFall.createLinearGradient(x,y-length,x,y);
      trail.addColorStop(0,'rgba(162,143,121,0)');
      trail.addColorStop(.5,`rgba(232,127,64,${heat*.13})`);
      trail.addColorStop(1,`rgba(255,221,165,${heat*.48})`);
      cFall.globalAlpha=1;cFall.strokeStyle=trail;cFall.lineWidth=(.65+scale*1.7)*dpr;
      cFall.beginPath();cFall.moveTo(x+side,y-length);
      cFall.bezierCurveTo(x+side*3,y-length*.7,x-side,y-length*.2,x,y);cFall.stroke();
    }
    const glow=(12+50*scale)*dpr;
    spr(cFall,x,y,glow,heat*.7);
    spr(cFall,x,y,glow*.18,heat);
    // The last warm point survives among the ash until it nears the frame.
    const lastEmber=smooth(.5,.72,q);
    spr(cFall,x,y,18*dpr,lastEmber*.3);
    spr(cFall,x,y,5.5*dpr,lastEmber*.7);
    // Seeded fragments cool continuously from pale gold through copper to soft grey.
    // Their geometry depends only on scroll, so pausing never shakes the remnant.
    for(let i=0;i<(lowPower?24:48);i++){
      const t=h1(i+312),spread=(5+42*cooling)*dpr*t;
      const xx=x+(h1(i+184)-.5)*spread,yy=y-t*length;
      const size=(.85+h1(i+4)*1.9)*dpr*(1-.35*cooling);
      const rgb=[255-44*cooling,210-7*cooling,133+58*cooling].map(Math.round);
      const opacity=(1-t)*(.7-.18*cooling)*smooth(0,.16,q);
      cFall.globalCompositeOperation='source-over';
      cFall.globalAlpha=1;cFall.fillStyle=`rgba(${rgb.join(',')},${opacity})`;
      cFall.save();cFall.translate(xx,yy);cFall.rotate(i*.8+q);
      cFall.fillRect(-size/2,-size/2,size,size*.65);cFall.restore();
    }
    cFall.restore();
  }

  let logIndex = -1;
  function updateLog() {
    if (!logEl) return;
    if (finaleCount) {
      const g = grandFinale(p);
      finaleCount.style.opacity = g.alpha.toFixed(3);
      if (g.alpha > 0) finaleCount.textContent = `GRAND FINALE · ORBIT ${String(g.orbit + 1).padStart(2, "0")} / 22`;
    }
    let i = -1;
    for (let k = 0; k < LOG.length; k++) if (p >= LOG[k][0]) i = k;
    if (i === logIndex) return;
    logIndex = i;
    logEl.classList.remove("on");
    if (i < 0 || !LOG[i][1]) { logEl.innerHTML = ""; return; }
    logEl.innerHTML = `<small>${LOG[i][1]}</small>${LOG[i][2]}`;
    void logEl.offsetWidth;                 // restart the fade
    logEl.classList.add("on");
  }

  // Staggered showers in the open sky; tails fade, heads flare briefly.
  function drawMeteors(c, t, S) {
    const configs = [[13, 10.8, .92, .05, .20, .24], [21, 16.3, .84, .22, .18, .21], [29, 25.5, .97, .40, .14, .17]];
    for (const [period, offset, sx, sy, dx, dy] of configs) {
      const phase=(t+offset)%period, life=1.65;
      if(phase>life)continue;
      const u=phase/life, alpha=Math.sin(Math.PI*u)*.88;
      const x=(sx-dx*u)*cvS.width,y=(sy+dy*u)*cvS.height;
      const len=(85+u*70)*S, angle=Math.atan2(dy*cvS.height,-dx*cvS.width);
      const tx=x-Math.cos(angle)*len,ty=y-Math.sin(angle)*len;
      const g=c.createLinearGradient(x,y,tx,ty);g.addColorStop(0,`rgba(255,243,210,${alpha})`);g.addColorStop(.24,`rgba(255,196,129,${alpha*.55})`);g.addColorStop(1,'rgba(179,207,255,0)');
      c.strokeStyle=g;c.lineWidth=1.15*dpr;c.beginPath();c.moveTo(x,y);c.lineTo(tx,ty);c.stroke();
      c.save();c.globalCompositeOperation='lighter';spr(c,x,y,10*dpr,alpha*.8);c.restore();
    }
  }

  /* ---------- frame ---------- */
  let visible = true, last = performance.now(), time = 0, pendingFrame = false;
  function scheduleFrame() {
    if (pendingFrame || document.hidden) return;
    pendingFrame = true;
    requestAnimationFrame(frame);
  }
  function frame(now) {
    pendingFrame = false;
    const real = Math.min(1, (now - last) / 1000), dt = Math.min(0.05, real);
    last = now;
    if (document.hidden) return;
    if (layoutDirty) { layoutDirty = false; layout(); readScroll(); }
    if (!F) return;
    if(!visible&&fallTarget>=1&&fall>=.9995){
      if(cFall){clearHandoff();cvFall.style.opacity='0';}
      return;
    }
    scheduleFrame();
    time += dt;
    const calm = reduce || (window.Sky && Sky.calm);
    if (pinned >= 0) pTarget = pinned;
    p += (pTarget - p) * (calm ? 1 : 1 - Math.exp(-real * 5));
    const target=pinned>=0?0:fallTarget;
    fall+=(target-fall)*(calm?1:1-Math.exp(-real*4));
    if(target===0||Math.abs(target-fall)<.0005)fall=target;
    camera=CassiniFlight.view(p,vw,vh,F);
    drawHandoff(calm);
    const glow=CassiniFlight.entryEffects(p);
    living?.render(time,calm,glow.plume*glow.fade,burnFlight(p));
    if (Math.abs(pTarget - p) < 0.0005) p = pTarget;
    const S = F.S * dpr * camera.zoom;

    // ---- back layer: horizon glow, Saturn, moons ----
    cS.clearRect(0, 0, cvS.width, cvS.height);

    // Sparse live stars sit above the photographic sky, behind Saturn and the landscape.
    cS.save();
    for (let i = 0; i < (lowPower ? 38 : 75); i++) {
      const x = h1(i + 580) * cvS.width, y = h1(i + 780) * cvS.height * .62;
      const twinkle = calm ? .5 : .5 + .5 * Math.sin(time * (.25 + h1(i + 840) * .4) + i);
      cS.fillStyle = "rgba(226,235,255," + (.12 + twinkle * .33) + ")";
      cS.beginPath(); cS.arc(x, y, (.4 + h1(i + 960) * .5) * dpr, 0, Math.PI * 2); cS.fill();
    }
    if (!calm) drawMeteors(cS, time, S);

    cS.restore();
    const [sx, sy] = P(SUN.x, SUN.y);
    const g = cS.createRadialGradient(sx, sy, 0, sx, sy, 760 * S);
    g.addColorStop(0, "rgba(255,196,120,.85)"); g.addColorStop(0.12, "rgba(255,150,80,.42)");
    g.addColorStop(0.4, "rgba(170,90,110,.12)"); g.addColorStop(1, "rgba(60,40,90,0)");
    cS.save(); cS.translate(sx, sy); cS.scale(1, 0.32); cS.translate(-sx, -sy);
    cS.fillStyle = g; cS.fillRect(sx - 760 * S, sy - 760 * S, 1520 * S, 1520 * S);
    cS.restore();
    drawOrbit(cS,p,true);
    const moonPoses = [CassiniFlight.titan(p), CassiniFlight.enceladus(p)];
    moonPoses.forEach((pose, i) => { if (pose.z < 0) drawMoon(cS, i, pose); });
    if (planet) {
      const [px, py] = P(SAT.x, SAT.y);
      const k = (SAT.R * S) / Rpx;
      cS.globalAlpha = smooth(0, 1600, now - planetAt);
      const hz = cS.createRadialGradient(px, py, SAT.R * S * 0.95, px, py, SAT.R * S * 1.5);
      hz.addColorStop(0, "rgba(255,210,160,.12)"); hz.addColorStop(1, "rgba(255,210,160,0)");
      cS.fillStyle = hz; cS.fillRect(px - SAT.R * S * 1.5, py - SAT.R * S * 1.5, SAT.R * S * 3, SAT.R * S * 3);
      cS.save(); cS.translate(px, py); cS.rotate(TILT); cS.scale(k, k);
      cS.drawImage(planet, -planet.width / 2, -planet.height / 2);
      cS.restore();
      cS.globalAlpha = 1;
    }
    moonPoses.forEach((pose, i) => { if (pose.z >= 0) drawMoon(cS, i, pose); });


    // Dust and the near orbit sit below the continuous outer band. All rings
    // retain the ray-traced planet occlusion; none are hidden by the cloud art.
    cF.clearRect(0,0,cvF.width,cvF.height);
    const motionTime=calm?0:time;
    if(cR!==cF)cR.clearRect(0,0,cvR.width,cvR.height);
    drawOrbit(cF,p,false);
    drawRingDust(cF,S,motionTime);
    drawRingImage(cF,S,planet&&planet.outerRings);
    // Draw the craft above the complete painting, then erase only the
    // ray-traced body/rings on the far passage and the traced near foreground.
    drawArrival(cR,p,S,motionTime);
    if(flight(p).behind&&planet){
      cR.save();cR.globalCompositeOperation='destination-out';
      drawRingImage(cR,S,planet);
      drawRingImage(cR,S,planet.innerRings);
      drawRingImage(cR,S,planet.outerRings);
      cR.restore();
    }
    HomeOcclusion.apply(cF,F,dpr);
    if(cR!==cF)HomeOcclusion.apply(cR,F,dpr);
    if (cosmos) {
      cosmos.style.transform = calm ? "none" : `translate3d(${Math.sin(time*.025)*.35}%, ${-p*1.5}%, 0)`;
      if (window.Sky?.style === "impressionist") {
        const width = Math.round(cosmos.clientWidth), height = Math.round(cosmos.clientHeight);
        if (paintedSky.width !== width || paintedSky.height !== height) { paintedSky.width = width; paintedSky.height = height; }
        Sky.drawBackdrop(paintedContext, width, height);
      }
    }

    // ---- the page around the story ----
    const uiA = 1 - smooth(0.02, 0.1, p);
    ui.style.opacity = uiA.toFixed(3);
    ui.style.visibility = uiA < 0.01 ? "hidden" : "";
    const dimA = smooth(0.84, 1, p) * 0.24;
    dim.style.opacity = dimA.toFixed(3);
    if (cvR) cvR.style.opacity = (1 - dimA).toFixed(3);              // the top layer dims with the rest at the end
    const fA = smooth(0.84, 0.92, p)*(1-smooth(.02,.32,fall));
    finale.style.opacity = fA.toFixed(3);
    finale.style.transform = `translate(-50%, ${-40 - fA * 10}%)`;
    updateLog();
  }

  const invalidateLayout = () => { layoutDirty = true; scheduleFrame(); };
  addEventListener("resize", invalidateLayout);
  addEventListener("orientationchange", invalidateLayout);
  window.visualViewport?.addEventListener("resize", invalidateLayout);
  if ("ResizeObserver" in window) new ResizeObserver(invalidateLayout).observe(cvS);
  document.addEventListener("visibilitychange", scheduleFrame);
  if ("IntersectionObserver" in window) new IntersectionObserver((e) => {
    visible = e[0].isIntersecting;
    scheduleFrame();
  }).observe(story);
  layout();
  readScroll();
  if(pinnedFall>=0 && descent){
    scrollTo({top:descent.start+descent.distance*clamp(pinnedFall,0,1),behavior:'instant'});
    readScroll();fall=fallTarget;
  }
  if('ResizeObserver' in window && bio){
    const observer=new ResizeObserver(() => { readScroll(); scheduleFrame(); });
    observer.observe(bio);observer.observe(document.querySelector('.home-sections'));
  }
  p = pinned >= 0 ? pinned : pTarget;
  scheduleFrame();
})();
