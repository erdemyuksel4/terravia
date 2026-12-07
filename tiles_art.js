// Terravia yuksek cozunurluklu prosedurel arazi kare dokulari (704x1024 kenar, 1024x1024 kose) + Pusula Adasi logosu.
// Her kare kendi ulke iklimine ozgu arazi dokusunu bir kez uretir ve onbellekte tutar; sahiplikte yalniz isim seridi boyanir.

function makeRng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2(x, y, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vnoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, y, seed, oct = 3) {
  let val = 0, amp = 0.55, freq = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    val += vnoise(x * freq, y * freq, seed + o * 19) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return val / norm;
}

function rr(x, a, b, w, h, r) {
  x.beginPath();
  x.roundRect(a, b, w, h, r);
  x.closePath();
}

function fitText(x, txt, maxW, start, font, minS = 28) {
  let s = start;
  while (s > minS) {
    x.font = `700 ${s}px ${font}`;
    if (x.measureText(txt).width <= maxW) return s;
    s -= 3;
  }
  x.font = `700 ${minS}px ${font}`;
  return minS;
}

function splitTitle(txt) {
  const u = txt.toUpperCase();
  if (u.length <= 10 || !u.includes(' ')) return [u];
  const parts = u.split(' ');
  if (parts.length === 2) return parts;
  return [parts[0], parts.slice(1).join(' ')];
}

function drawCrispText(x, txt, cx, cy, strokeW = 9, fill = '#ffffff', stroke = '#1c120c') {
  x.save();
  x.lineJoin = 'round';
  x.miterLimit = 2;
  x.shadowColor = 'rgba(18,11,6,.52)';
  x.shadowBlur = 4;
  x.shadowOffsetY = 3;
  x.lineWidth = strokeW;
  x.strokeStyle = stroke;
  x.strokeText(txt, cx, cy);
  x.shadowColor = 'transparent';
  x.fillStyle = fill;
  x.fillText(txt, cx, cy);
  x.restore();
}

/* ---- Piksel seviyesinde hizli prosedurel taban doku boyayici (tile basina 1 kez calisir) ---- */
function paintNoiseBase(x, W, H, seed, fn) {
  const step = 4; // 4px hucre (704x1024 -> 176x256 ornek, yumusak bilineer upscaling + ustune keskin vektor detay)
  const sw = Math.ceil(W / step), sh = Math.ceil(H / step);
  const off = document.createElement('canvas');
  off.width = sw; off.height = sh;
  const ox = off.getContext('2d');
  const img = ox.createImageData(sw, sh);
  const d = img.data;
  const rgb = [0, 0, 0];
  for (let py = 0; py < sh; py++) {
    const ny = py / sh;
    for (let px = 0; px < sw; px++) {
      const nx = px / sw;
      fn(nx, ny, seed, rgb);
      const idx = (py * sw + px) * 4;
      d[idx] = Math.max(0, Math.min(255, rgb[0] | 0));
      d[idx + 1] = Math.max(0, Math.min(255, rgb[1] | 0));
      d[idx + 2] = Math.max(0, Math.min(255, rgb[2] | 0));
      d[idx + 3] = 255;
    }
  }
  ox.putImageData(img, 0, 0);
  x.save();
  x.imageSmoothingEnabled = true;
  x.drawImage(off, 0, 0, W, H);
  x.restore();
}

function drawSpeckles(x, W, H, rng, count, y0, colors, rMin, rMax, alpha = 0.35) {
  x.save();
  x.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    x.fillStyle = colors[(rng() * colors.length) | 0];
    const rx = rng() * W, ry = y0 + rng() * (H - y0);
    const rad = rMin + rng() * (rMax - rMin);
    x.beginPath();
    x.ellipse(rx, ry, rad * (0.8 + rng() * 0.5), rad * (0.6 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
}

function drawGrassBlades(x, W, H, rng, count, y0, colors) {
  x.save();
  x.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const bx = 24 + rng() * (W - 48);
    const by = y0 + rng() * (H - y0 - 24);
    const h = 10 + rng() * 14;
    const lean = (rng() - 0.5) * 10;
    x.strokeStyle = colors[(rng() * colors.length) | 0];
    x.lineWidth = 2 + rng() * 2;
    x.beginPath();
    x.moveTo(bx, by);
    x.quadraticCurveTo(bx + lean * 0.5, by - h * 0.5, bx + lean, by - h);
    x.stroke();
  }
  x.restore();
}

function drawFlagstones(x, W, H, rng, y0, { rows = 7, cols = 4, palette, grout = '#4b4034', moss = null, bevel = true }) {
  const padX = 24, padBot = 24;
  const usableW = W - padX * 2, usableH = H - y0 - padBot;
  const rh = usableH / rows;
  x.save();
  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * (usableW / cols) * 0.45;
    const count = cols + 1;
    const cw = usableW / cols;
    for (let c = -1; c < count; c++) {
      const sx = padX + c * cw + stagger + (rng() - 0.5) * 8;
      const sy = y0 + r * rh + (rng() - 0.5) * 5;
      const sw = cw - 9 + (rng() - 0.5) * 6;
      const sh = rh - 9 + (rng() - 0.5) * 5;
      if (sx + sw < 14 || sx > W - 14) continue;
      const col = palette[(rng() * palette.length) | 0];
      x.fillStyle = grout;
      rr(x, sx - 2, sy - 2, sw + 4, sh + 5, 11); x.fill();
      x.fillStyle = col;
      rr(x, sx, sy, sw, sh, 9); x.fill();
      if (bevel) {
        x.strokeStyle = 'rgba(255,250,235,.26)';
        x.lineWidth = 2.5;
        x.beginPath();
        x.moveTo(sx + 8, sy + 2); x.lineTo(sx + sw - 8, sy + 2);
        x.stroke();
        x.strokeStyle = 'rgba(30,20,12,.22)';
        x.beginPath();
        x.moveTo(sx + 8, sy + sh - 2); x.lineTo(sx + sw - 8, sy + sh - 2);
        x.stroke();
      }
      if (moss && rng() < 0.28) {
        x.fillStyle = moss;
        x.beginPath();
        x.ellipse(sx + rng() * sw, sy + sh + 1, 8 + rng() * 14, 3 + rng() * 4, 0, 0, Math.PI * 2);
        x.fill();
      }
    }
  }
  x.restore();
}

/* ---- Ulke iklimine ozgu arazi ureticileri ---- */
function drawBiomeTerrain(x, W, H, def, seed) {
  const rng = makeRng(seed);
  const g = def.group;
  const y0 = 266; // isim seridi altindan baslar

  if (def.type === 'SpecialCity') {
    // TATIL YERI: ust/orta kumsal + alt deniz + dalga kopugu + kosede kucuk semsiye/palmiye golgesi
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5.2, ny * 6.5, s, 3);
      const n2 = fbm(nx * 14, ny * 14, s + 41, 2);
      const shore = 0.62 + Math.sin(nx * 5.2 + seed) * 0.055 + (n1 - 0.5) * 0.08;
      if (ny < shore - 0.05) {
        // Sicak altin kumsal
        const k = 0.88 + n1 * 0.16 + (n2 - 0.5) * 0.08;
        out[0] = 238 * k; out[1] = 211 * k; out[2] = 152 * k;
      } else if (ny < shore) {
        // Islak kum gecisi
        const t = (ny - (shore - 0.05)) / 0.05;
        const k = 0.92 + n2 * 0.1;
        out[0] = (232 * (1 - t) + 194 * t) * k;
        out[1] = (204 * (1 - t) + 168 * t) * k;
        out[2] = (146 * (1 - t) + 118 * t) * k;
      } else {
        // Turkuaz - derin deniz suyu
        const depth = Math.min(1, (ny - shore) / 0.36);
        const caust = Math.pow(fbm(nx * 11, ny * 12, s + 77, 2), 1.6) * 28;
        out[0] = 56 * (1 - depth) + 22 * depth + caust * 0.6;
        out[1] = 194 * (1 - depth) + 132 * depth + caust;
        out[2] = 204 * (1 - depth) + 178 * depth + caust * 0.8;
      }
    });
    // Kopuklu dalga seritleri
    x.save();
    const shoreY = nx => (0.62 + Math.sin(nx * 5.2 + seed) * 0.055) * H;
    for (let w = 0; w < 3; w++) {
      x.beginPath();
      for (let px = 0; px <= W; px += 14) {
        const py = shoreY(px / W) + w * 46 + Math.sin(px * 0.03 + w * 2.1 + seed) * 7;
        if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.strokeStyle = w === 0 ? 'rgba(255,254,248,.88)' : `rgba(235,252,255,${0.55 - w * 0.16})`;
      x.lineWidth = w === 0 ? 15 : 8;
      x.lineCap = 'round';
      x.stroke();
    }
    // Kum ustu ince cakil ve kucuk deniz yildizi
    drawSpeckles(x, W, Math.round(H * 0.60), rng, 110, y0 + 14, ['#d4b274', '#f7e5be', '#bfa065'], 2, 5.5, 0.45);
    // Sol alt kum kosesinde minyatur plaj semsiyesi (yaziyi ve orta piyon alanini kapatmaz)
    const ux = 108, uy = Math.round(H * 0.50);
    x.fillStyle = 'rgba(52,36,18,.24)';
    x.beginPath(); x.ellipse(ux + 12, uy + 14, 54, 48, 0.2, 0, Math.PI * 2); x.fill();
    const uCols = ['#e5484d', '#fffaf0', '#f59e0b', '#fffaf0', '#e5484d', '#fffaf0', '#f59e0b', '#fffaf0'];
    for (let k = 0; k < 8; k++) {
      const a0 = k * Math.PI / 4, a1 = (k + 1) * Math.PI / 4;
      x.fillStyle = uCols[k];
      x.beginPath(); x.moveTo(ux, uy); x.arc(ux, uy, 52, a0, a1); x.closePath(); x.fill();
      x.strokeStyle = '#2b1d14'; x.lineWidth = 2.6; x.stroke();
    }
    x.fillStyle = '#eab43a'; x.beginPath(); x.arc(ux, uy, 8, 0, Math.PI * 2); x.fill(); x.stroke();
    // Sag kosede zarif palmiye yapragi detayi
    const px0 = W - 26, py0 = Math.round(H * 0.44);
    for (const ang of [2.5, 2.95, 3.4, 3.85]) {
      x.save(); x.translate(px0, py0); x.rotate(ang);
      x.fillStyle = 'rgba(34,92,48,.35)';
      x.beginPath(); x.moveTo(0, 6); x.quadraticCurveTo(48, -14, 96, 8); x.quadraticCurveTo(48, 22, 0, 6); x.fill();
      x.fillStyle = '#3a8c4a';
      x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(46, -20, 92, 0); x.quadraticCurveTo(46, 14, 0, 0); x.fill();
      x.strokeStyle = '#1f4f2a'; x.lineWidth = 2; x.stroke();
      x.restore();
    }
    x.restore();
    return;
  }

  if (g === 'Egypt') {
    // MISIR: ruzgar dalgali altin col kumu + asinmis kumtasi bloklari
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 4.5, ny * 6.0, s, 3);
      const dune = Math.sin(ny * 26 + nx * 6 + n1 * 4.5) * 0.5 + 0.5;
      const grain = hash2(nx * 90, ny * 90, s + 5) * 0.07;
      const k = 0.82 + dune * 0.17 + (n1 - 0.5) * 0.14 + grain;
      out[0] = 232 * k; out[1] = 192 * k; out[2] = 122 * k;
    });
    drawFlagstones(x, W, H, rng, y0 + 54, {
      rows: 5, cols: 3,
      palette: ['#dfc188', '#d4b072', '#e5cb98', '#caa264'],
      grout: 'rgba(138,98,48,.52)',
      bevel: true,
    });
    // Kumun taslarin kenarina uflemesi
    drawSpeckles(x, W, H, rng, 180, y0, ['#f0d7a2', '#c89e5a', '#e2c284'], 2, 7, 0.36);
  } else if (g === 'England') {
    // INGILTERE: nemli koyu zumrut cimen + islak koyu arduvaz tas patika
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5.5, ny * 7.5, s, 3);
      const n2 = fbm(nx * 16, ny * 18, s + 23, 2);
      const damp = smoothstep(0.35, 0.72, n1);
      out[0] = 68 + damp * 22 + n2 * 16;
      out[1] = 126 + damp * 26 + n2 * 22;
      out[2] = 64 + damp * 14 + n2 * 12;
    });
    drawGrassBlades(x, W, H, rng, 280, y0 + 18, ['rgba(42,88,40,.55)', 'rgba(98,156,74,.45)', 'rgba(60,112,52,.5)']);
    // Ortada islak koyu arduvaz taslari
    x.save();
    for (let k = 0; k < 6; k++) {
      const sx = W * 0.5 + Math.sin(k * 1.15 + seed) * 95;
      const sy = y0 + 70 + k * 116;
      x.fillStyle = 'rgba(22,36,24,.35)';
      rr(x, sx - 68, sy - 34, 136, 72, 22); x.fill();
      x.fillStyle = k % 2 ? '#59646d' : '#65717a';
      rr(x, sx - 64, sy - 38, 128, 68, 20); x.fill();
      x.strokeStyle = 'rgba(200,220,235,.22)'; x.lineWidth = 2.5; x.stroke();
    }
    x.restore();
    drawSpeckles(x, W, H, rng, 90, y0 + 10, ['#98cc76', '#386e34', '#d8e8c8'], 2, 4.5, 0.35);
  } else if (g === 'Japan') {
    // JAPONYA: bakimli zen cimeni + yuvarlak granit adim taslari + ince tirmiklanmis cakil kenar + sakura yapraklari
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 7, s, 3);
      const n2 = fbm(nx * 15, ny * 15, s + 31, 2);
      const edge = Math.min(nx, 1 - nx);
      if (edge < 0.13) {
        const rake = Math.sin(ny * 120) * 6;
        out[0] = 205 + rake + n2 * 10; out[1] = 198 + rake + n2 * 10; out[2] = 184 + rake + n2 * 10;
      } else {
        out[0] = 94 + n1 * 24 + n2 * 12;
        out[1] = 152 + n1 * 28 + n2 * 16;
        out[2] = 80 + n1 * 16 + n2 * 10;
      }
    });
    drawGrassBlades(x, W, H, rng, 200, y0 + 18, ['rgba(58,108,52,.45)', 'rgba(130,180,96,.42)']);
    // Granit adim taslari
    x.save();
    for (let k = 0; k < 5; k++) {
      const sx = W * 0.5 + Math.cos(k * 1.2 + seed) * 85;
      const sy = y0 + 95 + k * 135;
      x.fillStyle = 'rgba(30,45,25,.28)';
      x.beginPath(); x.ellipse(sx + 4, sy + 6, 74, 42, (k % 2 ? 0.12 : -0.12), 0, Math.PI * 2); x.fill();
      x.fillStyle = k % 2 ? '#b8b4aa' : '#c6c1b6';
      x.beginPath(); x.ellipse(sx, sy, 72, 40, (k % 2 ? 0.12 : -0.12), 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.stroke();
    }
    // Dagilmis sakura yapraklari
    drawSpeckles(x, W, H, rng, 55, y0 + 18, ['#f7b8cc', '#fad2df', '#ee8fae'], 3, 6.5, 0.72);
    x.restore();
  } else if (g === 'Italy') {
    // ITALYA: sicak terrakota & traverten arnavut kaldirimi piazza + Akdeniz otlari
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 6, ny * 8, s, 3);
      out[0] = 158 + n1 * 34; out[1] = 114 + n1 * 26; out[2] = 84 + n1 * 20;
    });
    drawFlagstones(x, W, H, rng, y0 + 18, {
      rows: 9, cols: 5,
      palette: ['#d4845e', '#c97552', '#de9c72', '#d7b58a', '#c99c70', '#ba6947'],
      grout: '#6b5340',
      moss: 'rgba(104,132,68,.55)',
      bevel: true,
    });
    drawSpeckles(x, W, H, rng, 90, y0 + 14, ['#f0d1ad', '#8c5339'], 2, 4.5, 0.28);
  } else if (g === 'China') {
    // CIN: oymali sicak granit avlu taslari + hafif yosunlu derzler + sicak kizil bordur hatti
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 6, s, 3);
      out[0] = 166 + n1 * 28; out[1] = 152 + n1 * 26; out[2] = 128 + n1 * 22;
    });
    drawFlagstones(x, W, H, rng, y0 + 20, {
      rows: 7, cols: 4,
      palette: ['#c8bc9f', '#bdb092', '#d2c7ac', '#b3a588', '#c4b394'],
      grout: '#5c5243',
      moss: 'rgba(92,126,64,.48)',
      bevel: true,
    });
    // Ince geleneksel avlu kenar cercevesi
    x.save();
    x.strokeStyle = 'rgba(168,52,40,.35)';
    x.lineWidth = 6;
    rr(x, 30, y0 + 24, W - 60, H - y0 - 48, 12); x.stroke();
    x.restore();
  } else if (g === 'France') {
    // FRANSA: Paris kirectasi & mavi-gri kayrak parke meydani + bakimli cim kenar
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5.5, ny * 7, s, 3);
      out[0] = 176 + n1 * 24; out[1] = 172 + n1 * 22; out[2] = 164 + n1 * 22;
    });
    drawFlagstones(x, W, H, rng, y0 + 20, {
      rows: 8, cols: 5,
      palette: ['#cfc8bc', '#c2bcb2', '#b4bac2', '#dad4c8', '#a8b0bc'],
      grout: '#5f636b',
      bevel: true,
    });
    // Yanlarda ince yesil park borduru
    x.save();
    x.fillStyle = 'rgba(84,132,74,.55)';
    x.fillRect(14, y0 + 18, 22, H - y0 - 36);
    x.fillRect(W - 36, y0 + 18, 22, H - y0 - 36);
    x.restore();
  } else if (g === 'Turkey') {
    // TURKIYE: gunesli Anadolu traverteni + sicak toprak/kuru altin otlar + ince turkuaz cini seridi
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 7, s, 3);
      const n2 = fbm(nx * 14, ny * 14, s + 55, 2);
      out[0] = 198 + n1 * 28 + n2 * 10;
      out[1] = 168 + n1 * 24 + n2 * 10;
      out[2] = 122 + n1 * 20 + n2 * 8;
    });
    drawFlagstones(x, W, H, rng, y0 + 24, {
      rows: 7, cols: 4,
      palette: ['#dfc9a0', '#d4b88a', '#cfa476', '#e6d3ad', '#c89b6e'],
      grout: '#7a6246',
      moss: 'rgba(138,148,74,.45)',
      bevel: true,
    });
    x.save();
    x.strokeStyle = 'rgba(23,163,152,.52)';
    x.lineWidth = 7;
    x.setLineDash([22, 10]);
    rr(x, 30, y0 + 24, W - 60, H - y0 - 48, 12); x.stroke();
    x.restore();
  } else if (g === 'USA') {
    // ABD: net sehir betonu kaldirim plakalari + alt/dis kenarda koyu asfalt cadde seridi
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 6, ny * 8, s, 3);
      const n2 = hash2(nx * 120, ny * 120, s + 13) * 14;
      if (ny > 0.84) {
        // Koyu asfalt yol kenari
        out[0] = 62 + n1 * 18 + n2; out[1] = 66 + n1 * 18 + n2; out[2] = 74 + n1 * 20 + n2;
      } else {
        // Beton kaldirim
        out[0] = 178 + n1 * 22 + n2 * 0.7;
        out[1] = 180 + n1 * 22 + n2 * 0.7;
        out[2] = 182 + n1 * 22 + n2 * 0.7;
      }
    });
    // Beton genlesme derzleri
    x.save();
    const roadY = Math.round(H * 0.84);
    x.strokeStyle = 'rgba(65,70,78,.45)';
    x.lineWidth = 4;
    for (let gx = 1; gx < 3; gx++) {
      const px = Math.round(W * gx / 3);
      x.beginPath(); x.moveTo(px, y0 + 10); x.lineTo(px, roadY - 8); x.stroke();
    }
    for (let gy = y0 + 135; gy < roadY - 20; gy += 140) {
      x.beginPath(); x.moveTo(18, gy); x.lineTo(W - 18, gy); x.stroke();
    }
    // Kaldirim bordur tasi + asfalt serit cizgisi
    x.fillStyle = '#aeb4bc';
    x.fillRect(14, roadY - 14, W - 28, 16);
    x.strokeStyle = '#3d424a'; x.lineWidth = 3;
    x.strokeRect(14, roadY - 14, W - 28, 16);
    x.fillStyle = '#f2c94c';
    for (let lx = 50; lx < W - 60; lx += 130) x.fillRect(lx, roadY + 62, 74, 14);
    x.restore();
    drawSpeckles(x, W, roadY - 16, rng, 150, y0 + 10, ['#9fa4ac', '#dde1e6'], 1.5, 3.5, 0.35);
  }
}

function smoothstep(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function drawSpecialSideBase(x, W, H, def, seed, taxRate) {
  const rng = makeRng(seed);
  if (def.type === 'Chance') {
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 7, s, 3);
      out[0] = 228 + n1 * 20; out[1] = 204 + n1 * 18; out[2] = 162 + n1 * 18;
    });
    // Ince altin-kizil mozaik zemin
    x.save();
    const cx = W / 2, cy = 620;
    for (let k = 0; k < 16; k++) {
      const a0 = k * Math.PI / 8, a1 = a0 + Math.PI / 16;
      x.fillStyle = 'rgba(201,74,42,.12)';
      x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, 460, a0, a1); x.closePath(); x.fill();
    }
    // Ust baslik seridi
    x.fillStyle = '#c94a2a'; x.fillRect(0, 0, W, 198);
    x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 0, W, 38);
    x.fillStyle = '#231812'; x.fillRect(0, 198, W, 12);
    fitText(x, 'ŞANS KARTI', W - 44, 82, 'TourFont', 44);
    drawCrispText(x, 'ŞANS KARTI', W / 2, 132, 9, '#fffaf0', '#231812');

    // Merkez soru isareti madalyonu
    x.fillStyle = 'rgba(35,24,18,.22)';
    x.beginPath(); x.arc(cx + 8, cy + 12, 196, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#eab43a';
    x.beginPath(); x.arc(cx, cy, 196, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#231812'; x.lineWidth = 14; x.stroke();
    x.fillStyle = '#fff5d9';
    x.beginPath(); x.arc(cx, cy, 162, 0, Math.PI * 2); x.fill();
    x.lineWidth = 8; x.stroke();
    x.font = '700 250px TourFont';
    x.textBaseline = 'middle';
    drawCrispText(x, '?', cx, cy + 16, 12, '#c93628', '#231812');
    x.textBaseline = 'alphabetic';
    x.restore();
  } else if (def.type === 'TaxOffice') {
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 7, s, 3);
      out[0] = 204 + n1 * 22; out[1] = 196 + n1 * 22; out[2] = 178 + n1 * 20;
    });
    drawFlagstones(x, W, H, rng, 212, {
      rows: 6, cols: 3,
      palette: ['#d6ccb8', '#ccc2ae', '#dfd6c4'],
      grout: '#7b7160',
      bevel: true,
    });
    x.save();
    // Ust baslik seridi
    x.fillStyle = '#6f624d'; x.fillRect(0, 0, W, 198);
    x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(0, 0, W, 38);
    x.fillStyle = '#231812'; x.fillRect(0, 198, W, 12);
    fitText(x, 'VERGİ DAİRESİ', W - 44, 72, 'TourFont', 42);
    drawCrispText(x, 'VERGİ DAİRESİ', W / 2, 130, 9, '#fffaf0', '#231812');

    // Klasik tapinak / bina ikonu
    const cx = W / 2;
    x.fillStyle = '#e7dec9'; x.strokeStyle = '#231812'; x.lineWidth = 11; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(cx - 154, 384); x.lineTo(cx, 276); x.lineTo(cx + 154, 384); x.closePath(); x.fill(); x.stroke();
    x.fillRect(cx - 146, 384, 292, 32); x.strokeRect(cx - 146, 384, 292, 32);
    for (const ox of [-96, 0, 96]) {
      x.fillRect(cx + ox - 20, 416, 40, 142); x.strokeRect(cx + ox - 20, 416, 40, 142);
    }
    x.fillRect(cx - 160, 558, 320, 32); x.strokeRect(cx - 160, 558, 320, 32);

    // Koyu hap icinde %10 + SERVET VERGISI
    x.fillStyle = 'rgba(28,20,14,.88)';
    rr(x, 66, 652, W - 132, 260, 26); x.fill();
    x.strokeStyle = '#eab43a'; x.lineWidth = 8; x.stroke();
    x.font = '700 156px TourFont';
    drawCrispText(x, `%${Math.round(taxRate * 100)}`, cx, 816, 10, '#ffd859', '#1b120c');
    x.fillStyle = '#fff5d9';
    x.font = '700 46px TourFont';
    x.fillText('SERVET VERGİSİ', cx, 882);
    x.restore();
  }
}

function drawCornerBase(x, W, H, def, seed, startBonus) {
  const rng = makeRng(seed);
  if (def.type === 'Start') {
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 5, s, 3);
      out[0] = 114 + n1 * 28; out[1] = 172 + n1 * 30; out[2] = 118 + n1 * 22;
    });
    drawFlagstones(x, W, H, rng, 175, {
      rows: 6, cols: 5,
      palette: ['#d8cca9', '#cfc19b', '#e2d7b8', '#c3b58e'],
      grout: '#6e634c',
      moss: 'rgba(84,138,76,.45)',
      bevel: true,
    });
    // Dis yesil-pirinc cerceve
    x.save();
    x.strokeStyle = '#2d7a4f'; x.lineWidth = 42;
    x.strokeRect(21, 21, W - 42, H - 42);
    x.strokeStyle = '#eab43a'; x.lineWidth = 10;
    x.strokeRect(46, 46, W - 92, H - 92);

    // Ust bant: BASLANGIC + 200K TL (piyonlar altta dururken hic kapanmaz!)
    x.fillStyle = '#2d7a4f'; x.fillRect(0, 0, W, 196);
    x.fillStyle = '#231812'; x.fillRect(0, 196, W, 12);
    fitText(x, 'BAŞLANGIÇ', W - 90, 92, 'TourFont', 52);
    drawCrispText(x, 'BAŞLANGIÇ', W / 2, 102, 10, '#fffaf0', '#1c120c');
    x.font = '700 62px TourFont';
    drawCrispText(x, `+${startBonus}K ₺`, W / 2, 174, 8, '#ffd859', '#1c120c');

    // Sol tarafta belirgin YUKARI yon oku (taslar yukari gider!)
    x.fillStyle = '#d6452a'; x.strokeStyle = '#231812'; x.lineWidth = 14; x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(164, 248); x.lineTo(244, 368); x.lineTo(196, 368);
    x.lineTo(196, 680); x.lineTo(132, 680); x.lineTo(132, 368); x.lineTo(84, 368);
    x.closePath(); x.fill(); x.stroke();
    x.restore();
  } else if (def.type === 'IslandPrison') {
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 5, s, 3);
      const dist = Math.hypot(nx - 0.5, ny - 0.52);
      const sandR = 0.34 + (n1 - 0.5) * 0.08;
      if (dist < sandR) {
        const k = 0.9 + n1 * 0.16;
        out[0] = 232 * k; out[1] = 204 * k; out[2] = 144 * k;
      } else {
        const d = Math.min(1, (dist - sandR) / 0.25);
        out[0] = 66 * (1 - d) + 34 * d;
        out[1] = 184 * (1 - d) + 132 * d;
        out[2] = 198 * (1 - d) + 168 * d;
      }
    });
    x.save();
    x.strokeStyle = 'rgba(255,254,248,.8)'; x.lineWidth = 12;
    x.beginPath(); x.arc(W / 2, H * 0.44, W * 0.34, 0, Math.PI * 2); x.stroke();
    // Alt-on bant: kose modeli arkada dururken KAYIP ADA yazisi %100 okunur
    x.fillStyle = '#1f7a6d'; x.fillRect(0, H - 168, W, 168);
    x.fillStyle = '#231812'; x.fillRect(0, H - 180, W, 12);
    fitText(x, 'KAYIP ADA', W - 90, 94, 'TourFont', 50);
    drawCrispText(x, 'KAYIP ADA', W / 2, H - 56, 10, '#fffaf0', '#1c120c');
    x.restore();
  } else if (def.type === 'WorldChampionship') {
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 5, ny * 5, s, 3);
      out[0] = 234 + n1 * 18; out[1] = 194 + n1 * 20; out[2] = 104 + n1 * 20;
    });
    drawFlagstones(x, W, H, rng, 34, {
      rows: 6, cols: 5,
      palette: ['#eed285', '#e4c26c', '#f3dc9a', '#dbb558'],
      grout: '#8c6b2e',
      bevel: true,
    });
    x.save();
    x.fillStyle = '#c98a18'; x.fillRect(0, H - 168, W, 168);
    x.fillStyle = '#231812'; x.fillRect(0, H - 180, W, 12);
    fitText(x, 'DÜNYA FESTİVALİ', W - 70, 78, 'TourFont', 44);
    drawCrispText(x, 'DÜNYA FESTİVALİ', W / 2, H - 58, 10, '#fffaf0', '#1c120c');
    x.restore();
  } else if (def.type === 'Airport') {
    // Koyu asfalt pist + beyaz pist cizgileri (saat yonunde sola -x kalkis icin yatay pist)
    paintNoiseBase(x, W, H, seed, (nx, ny, s, out) => {
      const n1 = fbm(nx * 8, ny * 8, s, 3);
      const grain = hash2(nx * 140, ny * 140, s + 9) * 16;
      out[0] = 66 + n1 * 18 + grain;
      out[1] = 74 + n1 * 18 + grain;
      out[2] = 86 + n1 * 20 + grain;
    });
    x.save();
    // Pist kenar cizgileri ve esik (piano keys)
    const ry = 590, rh = 270;
    x.fillStyle = '#3b424d';
    x.fillRect(42, ry - rh / 2, W - 84, rh);
    x.strokeStyle = '#f5f2e6'; x.lineWidth = 10;
    x.beginPath();
    x.moveTo(56, ry - rh / 2 + 16); x.lineTo(W - 56, ry - rh / 2 + 16);
    x.moveTo(56, ry + rh / 2 - 16); x.lineTo(W - 56, ry + rh / 2 - 16);
    x.stroke();
    // Pist esik cizgileri (sol ve sag uc)
    x.fillStyle = '#f8f5eb';
    for (let k = -3; k <= 3; k++) {
      x.fillRect(72, ry + k * 30 - 9, 72, 18);
      x.fillRect(W - 144, ry + k * 30 - 9, 72, 18);
    }
    // Orta kesikli beyaz pist cizgisi
    for (let cx = 205; cx < W - 230; cx += 110) x.fillRect(cx, ry - 9, 62, 18);
    // Sari taksi yolu kenar cizgisi
    x.strokeStyle = '#eab43a'; x.lineWidth = 9;
    x.setLineDash([28, 18]);
    x.beginPath(); x.moveTo(80, 412); x.lineTo(W - 80, 412); x.stroke();
    x.setLineDash([]);

    // Alt-on bant: terminal arkada dururken HAVALIMANI yazisi %100 okunur
    x.fillStyle = '#35509e'; x.fillRect(0, H - 164, W, 164);
    x.fillStyle = '#231812'; x.fillRect(0, H - 176, W, 12);
    fitText(x, 'HAVALİMANI', W - 90, 90, 'TourFont', 50);
    drawCrispText(x, 'HAVALİMANI', W / 2, H - 54, 10, '#fffaf0', '#1c120c');
    x.restore();
  }
}

/* ---- Mimari kabartma & derz kenari ---- */
function drawTileBevel(x, W, H, corner) {
  x.save();
  // Hafif ic golge / derinlik
  const topG = x.createLinearGradient(0, 0, 0, 30);
  topG.addColorStop(0, 'rgba(255,255,255,.22)');
  topG.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = topG; x.fillRect(0, 0, W, 30);

  const botG = x.createLinearGradient(0, H - 38, 0, H);
  botG.addColorStop(0, 'rgba(0,0,0,0)');
  botG.addColorStop(1, 'rgba(20,14,8,.28)');
  x.fillStyle = botG; x.fillRect(0, H - 38, W, 38);

  // Ince ic kabartma hatti
  x.strokeStyle = 'rgba(255,250,238,.36)';
  x.lineWidth = 6;
  x.strokeRect(14, 14, W - 28, H - 28);

  // Dis derz konturu
  x.strokeStyle = '#231812';
  x.lineWidth = corner ? 18 : 16;
  x.strokeRect(0, 0, W, H);
  x.restore();
}

/* ---- Onbellekli arazi tabani + anlik isim seridi / kira cizimi ---- */
const baseCache = new Map();

export function drawHighResTile(t, { E, P, GROUPS, TEAMS, START_BONUS, TAX_RATE, formatK, calcRent, isMonopoly, purchasable, isCorner }) {
  const def = t.def, i = t.i, corner = isCorner(i);
  const W = corner ? 1024 : 704, H = 1024;
  const c = t.texCanvas;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';

  // Taban arazi dokusunu tile basina 1 kez uretip onbellekle (performans <1ms)
  const cacheKey = `${i}|${def.name}|${def.type}`;
  let base = baseCache.get(cacheKey);
  if (!base) {
    base = document.createElement('canvas');
    base.width = W; base.height = H;
    const bx = base.getContext('2d');
    bx.textAlign = 'center'; bx.textBaseline = 'alphabetic';
    const seed = i * 97 + 17;
    if (purchasable(def)) drawBiomeTerrain(bx, W, H, def, seed);
    else if (corner) drawCornerBase(bx, W, H, def, seed, START_BONUS);
    else drawSpecialSideBase(bx, W, H, def, seed, TAX_RATE);
    baseCache.set(cacheKey, base);
  }
  x.drawImage(base, 0, 0);

  if (purchasable(def)) {
    const g = GROUPS[def.group];
    const st = E?.board?.tiles?.[i];
    const owner = st && st.owner ? P[st.owner - 1] : null;
    const isCity = def.type === 'City';

    // EN TEPEDE (ic kenar tarafinda) isim seridi + fiyat/kira
    const bandH = 278;
    // Seridin altina yumusak derinlik golgesi
    const sh = x.createLinearGradient(0, bandH, 0, bandH + 28);
    sh.addColorStop(0, 'rgba(20,12,6,.42)');
    sh.addColorStop(1, 'rgba(20,12,6,0)');
    x.fillStyle = sh;
    x.fillRect(0, bandH, W, 28);

    if (!owner) {
      // Sahipsiz: ulke renkli isim seridi, altinda arazi %100 gorunur!
      x.fillStyle = g.c;
      x.fillRect(0, 0, W, bandH);
      // Ust saten parlama
      const sheen = x.createLinearGradient(0, 0, 0, 68);
      sheen.addColorStop(0, 'rgba(255,255,255,.26)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = sheen;
      x.fillRect(0, 0, W, 68);
      // Serit alt siniri
      x.fillStyle = '#231812';
      x.fillRect(0, bandH - 10, W, 10);

      // Jilet gibi keskin sehir/tatil adi
      const lines = splitTitle(def.name);
      if (lines.length === 1) {
        fitText(x, lines[0], W - 56, 94, 'TourFont', 44);
        drawCrispText(x, lines[0], W / 2, 130, 10, '#ffffff', '#1b110a');
      } else {
        const sz = Math.min(fitText(x, lines[0], W - 56, 70, 'TourFont', 38), fitText(x, lines[1], W - 56, 70, 'TourFont', 38));
        x.font = `700 ${sz}px TourFont`;
        drawCrispText(x, lines[0], W / 2, 88, 9, '#ffffff', '#1b110a');
        drawCrispText(x, lines[1], W / 2, 152, 9, '#ffffff', '#1b110a');
      }

      // Fiyat hapi (isim seridinin alt bolumunde)
      const pillY = 176, pillH = 78;
      x.fillStyle = 'rgba(22,15,10,.88)';
      rr(x, 84, pillY, W - 168, pillH, 20); x.fill();
      x.strokeStyle = 'rgba(255,244,210,.55)'; x.lineWidth = 4.5; x.stroke();
      const priceTxt = `${def.land}K ₺`;
      fitText(x, priceTxt, W - 200, 64, 'TourFont', 36);
      x.textBaseline = 'middle';
      drawCrispText(x, priceTxt, W / 2, pillY + pillH / 2 + 3, 6, '#ffd859', '#140c06');
      x.textBaseline = 'alphabetic';
    } else {
      // SATIN ALINCA: YALNIZ ISIM SERIDI OYUNCUNUN RENGI OLUR; ARAZI %100 GORUNUR KALIR!
      x.fillStyle = owner.color;
      x.fillRect(0, 0, W, bandH);
      // En ustte ince ulke rengi bandi (ulke grubu her zaman belli olur)
      x.fillStyle = g.c;
      x.fillRect(0, 0, W, 36);
      x.fillStyle = '#231812';
      x.fillRect(0, 36, W, 7);
      x.fillRect(0, bandH - 10, W, 10);

      // 2v2 takim rozeti (sag ustte)
      if (E.teamMode && owner.team && TEAMS[owner.team]) {
        x.save();
        x.fillStyle = '#231812'; x.beginPath(); x.arc(W - 58, 72, 34, 0, Math.PI * 2); x.fill();
        x.fillStyle = TEAMS[owner.team].color; x.beginPath(); x.arc(W - 58, 72, 26, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#ffffff'; x.font = '700 38px TourFont'; x.textBaseline = 'middle';
        x.fillText(owner.team, W - 58, 74);
        x.restore();
      }

      // Sehir adi (net beyaz + keskin koyu kontur)
      const lines = splitTitle(def.name);
      const maxNmW = E.teamMode ? W - 150 : W - 56;
      if (lines.length === 1) {
        fitText(x, lines[0], maxNmW, 88, 'TourFont', 42);
        drawCrispText(x, lines[0], W / 2, 136, 10, '#ffffff', '#180f09');
      } else {
        const sz = Math.min(fitText(x, lines[0], maxNmW, 62, 'TourFont', 34), fitText(x, lines[1], maxNmW, 62, 'TourFont', 34));
        x.font = `700 ${sz}px TourFont`;
        drawCrispText(x, lines[0], W / 2, 102, 8, '#ffffff', '#180f09');
        drawCrispText(x, lines[1], W / 2, 158, 8, '#ffffff', '#180f09');
      }

      // Guncel kira hapi (isim seridinin alt kisminda net okunur)
      const rent = calcRent(E.board, st);
      const mono = isCity && st.level === 0 && isMonopoly(E.board, def.group);
      const hasBonus = (st.bonusMult || 1) > 1;
      const pillY = 176, pillH = 78;
      x.fillStyle = 'rgba(20,13,9,.90)';
      rr(x, 54, pillY, W - 108, pillH, 20); x.fill();
      x.strokeStyle = (st.festival > 1 || hasBonus) ? '#ffd859' : 'rgba(255,248,225,.52)';
      x.lineWidth = 5; x.stroke();

      const rentTxt = formatK(rent);
      fitText(x, rentTxt, W - 150, 64, 'TourFont', 36);
      x.textBaseline = 'middle';
      drawCrispText(x, rentTxt, W / 2, pillY + pillH / 2 + 3, 6, (st.festival > 1 || hasBonus) ? '#ffd859' : '#fffaf0', '#120b06');
      x.textBaseline = 'alphabetic';

      // Tekel / Festival / Kira 2x rozeti (seridin hemen alt kenarina oturur)
      if (st.festival > 1 || mono || hasBonus) {
        const tag = hasBonus ? (st.festival > 1 ? `⚡2× F${st.festival}×` : '⚡ 2× KART') : (st.festival > 1 ? `★ FEST ${st.festival}×` : '★ TEKEL 2×');
        const tagY = bandH + 10;
        x.fillStyle = hasBonus ? '#d8b4fe' : (st.festival > 1 ? '#f5c542' : '#fff5cc');
        rr(x, 126, tagY, W - 252, 58, 16); x.fill();
        x.strokeStyle = '#231812'; x.lineWidth = 6; x.stroke();
        x.fillStyle = '#231812';
        fitText(x, tag, W - 280, 38, 'TourFont', 24);
        x.textBaseline = 'middle';
        x.fillText(tag, W / 2, tagY + 31);
        x.textBaseline = 'alphabetic';
      }
    }
  }

  drawTileBevel(x, W, H, corner);
}

/* ---- Secilen Logo (Taslak 1: Pusula Adasi) — tahta ortasindaki zar meydani icin ---- */
export function drawTerraviaPlaza(canvas) {
  const S = 1024;
  canvas.width = S; canvas.height = S;
  const x = canvas.getContext('2d');
  const rng = makeRng(31);

  // Sicak tas meydan zemini
  paintNoiseBase(x, S, S, 31, (nx, ny, s, out) => {
    const n1 = fbm(nx * 6, ny * 6, s, 3);
    const rad = Math.hypot(nx - 0.5, ny - 0.5);
    const v = 1 - Math.max(0, rad - 0.34) * 0.45;
    out[0] = (220 + n1 * 22) * v;
    out[1] = (204 + n1 * 20) * v;
    out[2] = (172 + n1 * 18) * v;
  });
  drawSpeckles(x, S, S, rng, 320, 0, ['#b9a47e', '#e7dbc0', '#9e8b69'], 3, 10, 0.25);

  const cx = S / 2, cy = S / 2;
  // Pirinc dis cember ve pusula dereceleri
  x.save();
  x.strokeStyle = '#6f583c'; x.lineWidth = 10;
  x.beginPath(); x.arc(cx, cy, 466, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = '#eab43a'; x.lineWidth = 14;
  x.beginPath(); x.arc(cx, cy, 444, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = '#2b1d14'; x.lineWidth = 6;
  x.beginPath(); x.arc(cx, cy, 424, 0, Math.PI * 2); x.stroke();

  // Pusula dereceleri
  for (let k = 0; k < 32; k++) {
    const a = k * Math.PI / 16;
    const major = k % 4 === 0;
    const r0 = major ? 424 : 434, r1 = 452;
    x.strokeStyle = major ? '#2b1d14' : 'rgba(43,29,20,.45)';
    x.lineWidth = major ? 7 : 3;
    x.beginPath();
    x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    x.stroke();
  }

  // Merkezde Pusula Adasi amblemi (ust yari)
  const gx = cx, gy = cy - 92, gr = 178;
  // 8 pusula ucu
  const drawSpike = (ang, len, wid, fill) => {
    x.save(); x.translate(gx, gy); x.rotate(ang);
    x.fillStyle = fill; x.strokeStyle = '#2b1d14'; x.lineWidth = 10; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(0, -gr - len); x.lineTo(wid, -gr + 8); x.lineTo(-wid, -gr + 8); x.closePath();
    x.fill(); x.stroke(); x.restore();
  };
  drawSpike(0, 66, 32, '#d6452a');
  drawSpike(Math.PI, 62, 30, '#eab43a');
  drawSpike(Math.PI / 2, 62, 30, '#eab43a');
  drawSpike(-Math.PI / 2, 62, 30, '#eab43a');
  for (const a of [Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 4, -3 * Math.PI / 4]) drawSpike(a, 40, 20, '#fff4d2');

  // Pirinc halka + okyanus
  x.fillStyle = '#eab43a'; x.strokeStyle = '#2b1d14'; x.lineWidth = 14;
  x.beginPath(); x.arc(gx, gy, gr, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#3fa7c4'; x.lineWidth = 10;
  x.beginPath(); x.arc(gx, gy, gr - 28, 0, Math.PI * 2); x.fill(); x.stroke();

  // Enlem/boylam cizgileri
  x.save();
  x.beginPath(); x.arc(gx, gy, gr - 32, 0, Math.PI * 2); x.clip();
  x.strokeStyle = 'rgba(255,250,235,.32)'; x.lineWidth = 6;
  x.beginPath(); x.ellipse(gx, gy, 76, gr - 28, 0, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(gx - 150, gy - 38); x.quadraticCurveTo(gx, gy - 68, gx + 150, gy - 38); x.stroke();
  x.beginPath(); x.moveTo(gx - 150, gy + 48); x.quadraticCurveTo(gx, gy + 80, gx + 150, gy + 48); x.stroke();

  // Kumsal + yesil ada
  x.fillStyle = '#f3d693'; x.strokeStyle = '#2b1d14'; x.lineWidth = 10;
  x.beginPath(); x.ellipse(gx, gy + 48, 114, 72, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#6ab05a'; x.lineWidth = 8;
  x.beginPath(); x.ellipse(gx, gy + 44, 92, 54, 0, 0, Math.PI * 2); x.fill(); x.stroke();

  // Minyatur kasaba evi
  x.fillStyle = '#fff6e0'; x.strokeStyle = '#2b1d14'; x.lineWidth = 9;
  x.fillRect(gx - 34, gy - 8, 68, 52); x.strokeRect(gx - 34, gy - 8, 68, 52);
  x.fillStyle = '#d6452a';
  x.beginPath(); x.moveTo(gx - 48, gy - 2); x.lineTo(gx, gy - 46); x.lineTo(gx + 48, gy - 2); x.closePath();
  x.fill(); x.stroke();
  x.fillStyle = '#8b5a2b'; x.lineWidth = 6;
  x.fillRect(gx - 10, gy + 16, 20, 28); x.strokeRect(gx - 10, gy + 16, 20, 28);

  // Kesikli rota cizgisi
  x.strokeStyle = '#fff4d2'; x.lineWidth = 10; x.setLineDash([18, 14]); x.lineCap = 'round';
  x.beginPath(); x.moveTo(gx - 110, gy - 54); x.quadraticCurveTo(gx - 12, gy - 118, gx + 88, gy - 68); x.stroke();
  x.setLineDash([]);
  x.restore();

  // Konum pini
  const px = gx + 92, py = gy - 82;
  x.fillStyle = '#d6452a'; x.strokeStyle = '#2b1d14'; x.lineWidth = 9; x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(px, py + 44);
  x.bezierCurveTo(px - 36, py + 12, px - 36, py - 34, px, py - 34);
  x.bezierCurveTo(px + 36, py - 34, px + 36, py + 12, px, py + 44);
  x.closePath(); x.fill(); x.stroke();
  x.fillStyle = '#fff4d2'; x.lineWidth = 6;
  x.beginPath(); x.arc(px, py - 4, 13, 0, Math.PI * 2); x.fill(); x.stroke();

  // Alt bolumde iki renkli "Terra" + "via" marka yazisi
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.font = '700 132px TourFont';
  const w1 = x.measureText('TERRA').width;
  const w2 = x.measureText('VIA').width;
  const x0 = cx - (w1 + w2) / 2;
  const ty = cy + 258;
  drawCrispText(x, 'TERRA', x0, ty, 12, '#2b1d14', '#f6edd6');
  drawCrispText(x, 'VIA', x0 + w1, ty, 12, '#d6452a', '#2b1d14');

  x.textAlign = 'center';
  x.fillStyle = '#6f5b46';
  x.font = '700 34px TourFont';
  x.fillText('DÜNYA TURU · MASA OYUNU', cx, cy + 318);
  x.restore();
}
