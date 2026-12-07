// Yatirimcilar: PEAK tarzi tombul sevimli taraftar karakterler, 4 kenar iskelede para duzenleme/istifleme,
// ekip halinde para calma saldirisi, canli savunma duvari, domates atisi, devrilme ve para tasima.
import * as THREE from 'three';
import { dockToWorld } from './money_pile.js?v=1';

const GROUND_Y = -0.35;
const DECK_H = 0.14;
const DECK_Y = GROUND_Y + DECK_H;
const BOARD_EDGE = 9.55; // tahta cercevesinin dis siniri (±9.4 + pay)
const OUTER_RING = 12.65; // 4 iskele etrafini dolasan guvenli dis koridor halkasi

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const shortName = p => p.name.replace(/\s*\([^)]*\)$/, '');

/* ---- Turkce ek uyumu ---- */
const sonUnlu = ad => (ad.toLocaleLowerCase('tr').match(/[aeıioöuü]/g) || ['e']).pop();
const unluBit = ad => 'aeıioöuü'.includes(ad.slice(-1).toLocaleLowerCase('tr'));
export function belirtme(ad) {
  const v = sonUnlu(ad);
  const ek = 'aı'.includes(v) ? 'ı' : 'ei'.includes(v) ? 'i' : 'ou'.includes(v) ? 'u' : 'ü';
  return `${ad}'${unluBit(ad) ? 'y' : ''}${ek}`;
}
export function yonelme(ad) {
  const v = sonUnlu(ad);
  const ek = 'aıou'.includes(v) ? 'a' : 'e';
  return `${ad}'${unluBit(ad) ? 'y' : ''}${ek}`;
}
export function iyelik(ad) {
  const v = sonUnlu(ad);
  const ek = 'aı'.includes(v) ? 'ın' : 'ei'.includes(v) ? 'in' : 'ou'.includes(v) ? 'un' : 'ün';
  return `${ad}'${unluBit(ad) ? 'n' : ''}${ek}`;
}
export function ayrilma(ad) {
  const v = sonUnlu(ad);
  const sert = 'fstkçşhp'.includes(ad.slice(-1).toLocaleLowerCase('tr'));
  const ek = 'aıou'.includes(v) ? (sert ? 'tan' : 'dan') : (sert ? 'ten' : 'den');
  return `${ad}'${ek}`;
}

/* ---- Paylasimli geometriler (20 karakter + meyveler + efektler icin tek set) ---- */
function makeBeanGeo() {
  // PEAK tarzi govdeyle butun tombul fasulye/yumurta silueti (y=0.11..0.59)
  const pts = [
    [0.000, 0.110],
    [0.085, 0.114],
    [0.148, 0.145],
    [0.184, 0.205],
    [0.190, 0.268],
    [0.178, 0.340],
    [0.168, 0.415],
    [0.158, 0.482],
    [0.132, 0.538],
    [0.084, 0.576],
    [0.032, 0.592],
    [0.000, 0.596],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 18);
  g.computeVertexNormals();
  return g;
}

function makeGeoBank() {
  const bean = makeBeanGeo();
  const arm = new THREE.CapsuleGeometry(0.042, 0.085, 5, 10);
  arm.translate(0, -0.055, 0);
  const leg = new THREE.CapsuleGeometry(0.050, 0.062, 5, 10);
  leg.translate(0, -0.058, 0);
  const eyeWhite = new THREE.SphereGeometry(0.050, 12, 10);
  eyeWhite.scale(1.0, 1.08, 0.55);
  const pupil = new THREE.SphereGeometry(0.027, 10, 8);
  pupil.scale(1.0, 1.0, 0.58);
  const glint = new THREE.SphereGeometry(0.009, 6, 6);
  const lid = new THREE.SphereGeometry(0.053, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  lid.scale(1.02, 1.08, 0.60);
  const brow = new THREE.CapsuleGeometry(0.010, 0.048, 4, 6);
  brow.rotateZ(Math.PI / 2);
  const mouthArc = new THREE.TorusGeometry(0.030, 0.0085, 6, 12, Math.PI * 0.85);
  mouthArc.rotateZ(Math.PI * 0.075);
  const mouthOpen = new THREE.SphereGeometry(0.026, 10, 8);
  mouthOpen.scale(1.05, 1.25, 0.45);
  const hitCyl = new THREE.CylinderGeometry(0.48, 0.48, 1.05, 10);
  hitCyl.translate(0, 0.48, 0);
  const ring = new THREE.TorusGeometry(0.30, 0.032, 8, 24);
  ring.rotateX(Math.PI / 2);

  // Aksesuarlar
  const capDome = new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const capBrim = new THREE.CylinderGeometry(0.115, 0.125, 0.020, 12);
  capBrim.scale(1.0, 1.0, 1.25);
  const beanieDome = new THREE.SphereGeometry(0.146, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  beanieDome.scale(1.0, 1.18, 1.0);
  const beanieCuff = new THREE.TorusGeometry(0.140, 0.024, 8, 18);
  beanieCuff.rotateX(Math.PI / 2);
  const pom = new THREE.SphereGeometry(0.040, 10, 8);
  const bandana = new THREE.TorusGeometry(0.156, 0.020, 8, 20);
  bandana.rotateX(Math.PI / 2);
  const bandanaTail = new THREE.BoxGeometry(0.036, 0.095, 0.014);
  bandanaTail.translate(0, -0.045, 0);
  const packBody = new THREE.BoxGeometry(0.165, 0.195, 0.095);
  const packPocket = new THREE.BoxGeometry(0.125, 0.095, 0.045);
  const explorerBrim = new THREE.CylinderGeometry(0.225, 0.240, 0.022, 16);
  const explorerCrown = new THREE.CylinderGeometry(0.118, 0.136, 0.105, 14);

  // Meyveler + efektler
  const banana = new THREE.TorusGeometry(0.085, 0.024, 7, 12, Math.PI * 0.78);
  const apple = new THREE.SphereGeometry(0.072, 10, 8);
  apple.scale(1.0, 0.92, 1.0);
  const orange = new THREE.SphereGeometry(0.074, 10, 8);
  const stem = new THREE.CylinderGeometry(0.008, 0.010, 0.040, 5);
  const leaf = new THREE.SphereGeometry(0.022, 6, 5);
  leaf.scale(1.5, 0.4, 0.8);
  const melonRind = new THREE.CylinderGeometry(0.095, 0.095, 0.036, 10, 1, false, 0, Math.PI * 0.65);
  melonRind.rotateZ(Math.PI / 2);
  const melonFlesh = new THREE.CylinderGeometry(0.082, 0.082, 0.040, 10, 1, false, 0, Math.PI * 0.62);
  melonFlesh.rotateZ(Math.PI / 2);
  const splat = new THREE.CircleGeometry(0.14, 12);
  splat.rotateX(-Math.PI / 2);
  const dust = new THREE.IcosahedronGeometry(0.09, 1);
  const drop = new THREE.SphereGeometry(0.032, 6, 5);
  const confetti = new THREE.BoxGeometry(0.09, 0.016, 0.055);

  return {
    bean, arm, leg, eyeWhite, pupil, glint, lid, brow, mouthArc, mouthOpen, hitCyl, ring,
    capDome, capBrim, beanieDome, beanieCuff, pom, bandana, bandanaTail, packBody, packPocket, explorerBrim, explorerCrown,
    banana, apple, orange, stem, leaf, melonRind, melonFlesh, splat, dust, drop, confetti,
  };
}

/* ---- Emoji / ifade balonu dokulari ---- */
function makeBubbleTextures() {
  const bank = {};
  const specs = {
    angry:  { bg: '#ff6b57', sym: '💢', text: null },
    heart:  { bg: '#ff8db8', sym: '♥',  col: '#fff' },
    sleep:  { bg: '#90c2f0', sym: 'zZ', col: '#183052' },
    money:  { bg: '#f6d35b', sym: '₺',  col: '#422c06' },
    sad:    { bg: '#8eb8e5', sym: '💧', text: null },
    dizzy:  { bg: '#ffd257', sym: '★',  col: '#703800' },
    cheer:  { bg: '#73df9b', sym: '✦',  col: '#0e4722' },
    taunt:  { bg: '#ff964f', sym: '!',  col: '#3a1304' },
  };
  for (const [k, sp] of Object.entries(specs)) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    // Konusma balonu + kalin kontur
    x.fillStyle = '#2b1d14';
    x.beginPath(); x.arc(64, 58, 48, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(50, 96); x.lineTo(64, 120); x.lineTo(78, 96); x.closePath(); x.fill();
    x.fillStyle = sp.bg;
    x.beginPath(); x.arc(64, 58, 41, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(54, 93); x.lineTo(64, 111); x.lineTo(74, 93); x.closePath(); x.fill();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (k === 'angry') {
      // Kizgin kas+goz veya ofke isareti
      x.strokeStyle = '#3a1008'; x.lineWidth = 8; x.lineCap = 'round';
      x.beginPath(); x.moveTo(38, 44); x.lineTo(57, 54); x.moveTo(90, 44); x.lineTo(71, 54); x.stroke();
      x.fillStyle = '#3a1008';
      x.beginPath(); x.arc(48, 62, 6, 0, 7); x.arc(80, 62, 6, 0, 7); x.fill();
      x.beginPath(); x.moveTo(46, 80); x.quadraticCurveTo(64, 68, 82, 80); x.stroke();
    } else if (k === 'sad') {
      x.fillStyle = '#1b5fa8';
      x.beginPath(); x.moveTo(64, 30); x.quadraticCurveTo(88, 62, 64, 84); x.quadraticCurveTo(40, 62, 64, 30); x.fill();
      x.fillStyle = 'rgba(255,255,255,.55)';
      x.beginPath(); x.arc(57, 58, 6, 0, 7); x.fill();
    } else {
      x.fillStyle = sp.col || '#2b1d14';
      x.font = '800 50px Rubik, Inter, sans-serif';
      x.fillText(sp.sym, 64, 60);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    bank[k] = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  }
  return bank;
}

const FRUITS = ['tomato', 'tomato', 'tomato', 'apple', 'orange', 'banana'];
const FRUIT_COLORS = { tomato: '#e63229', banana: '#f5d242', apple: '#df3d38', orange: '#f58624', melon: '#e54b58' };
const MOOD_TR = {
  happy: 'Keyifli',
  calm: 'Sakin',
  angry: 'Sinirli',
  sad: 'Üzgün',
  fight: 'Kavgada',
  harass: 'Saldırıda',
  raid: 'Para çalıyor!',
  defend: 'Duvar kuruyor!',
  tidy: 'Para diziyor',
  defect: 'Taraf değiştiriyor',
  dazed: 'Sersemledi',
  sit: 'Dinleniyor',
};

export function createInvestors({
  world, scene, camera, renderer, players, trays, quad,
  getNetWorth, isSpectate, isBlocked, sfx, log, speed = 1,
  initialTeams = null, visible = true,
  moneySys = null,
  onCommand = null, getControlledSeat = null,
  canStartRaid = null, onRaidStart = null, onRaidDefend = null,
}) {
  let spd = speed;
  let enabled = !!visible;
  let disposed = false;
  const geo = makeGeoBank();
  const bubbles = makeBubbleTextures();
  const root = new THREE.Group();
  root.name = 'InvestorsRoot';
  root.visible = enabled;
  world.add(root);

  const fxRoot = new THREE.Group();
  fxRoot.name = 'InvestorsFX';
  fxRoot.visible = enabled;
  world.add(fxRoot);

  // Ortak sabit materyaller
  const matWhite = new THREE.MeshStandardMaterial({ color: '#fbfbf7', roughness: 0.35, metalness: 0.0 });
  const matDark = new THREE.MeshStandardMaterial({ color: '#1b1d26', roughness: 0.3, metalness: 0.05 });
  const matGlint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const matMouthIn = new THREE.MeshStandardMaterial({ color: '#421619', roughness: 0.8 });
  const matHit = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  const matPack = new THREE.MeshStandardMaterial({ color: '#c89b5b', roughness: 0.88 });
  const matPackPocket = new THREE.MeshStandardMaterial({ color: '#9c713c', roughness: 0.9 });
  const matExplorer = new THREE.MeshStandardMaterial({ color: '#bfa16f', roughness: 0.85 });
  const matPom = new THREE.MeshStandardMaterial({ color: '#f7f0dc', roughness: 0.9 });
  const matBandana = ['#f7f0dc', '#ff7b54', '#ffe156', '#72efdd', '#ff99c8'].map(
    c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 })
  );
  const matAccCap = ['#384359', '#d96b38', '#4d8b55', '#7e5a9b', '#e0a938'].map(
    c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.84 })
  );

  // Meyve / domates materyalleri
  const fMats = {
    tomato: new THREE.MeshStandardMaterial({ color: '#e63229', roughness: 0.32, metalness: 0.05 }),
    banana: new THREE.MeshStandardMaterial({ color: '#f5d242', roughness: 0.65 }),
    apple: new THREE.MeshStandardMaterial({ color: '#df3d38', roughness: 0.45 }),
    orange: new THREE.MeshStandardMaterial({ color: '#f58624', roughness: 0.65 }),
    stem: new THREE.MeshStandardMaterial({ color: '#2f8a3e', roughness: 0.75 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#399e49', roughness: 0.7 }),
    melonRind: new THREE.MeshStandardMaterial({ color: '#2b8a3e', roughness: 0.7 }),
    melonFlesh: new THREE.MeshStandardMaterial({ color: '#eb4b5a', roughness: 0.55 }),
  };

  // Oyuncu renk tonlari (yumusak PEAK mat paleti)
  const teamColors = players.map(p => {
    const c = new THREE.Color(p.color);
    const hsl = {};
    c.getHSL(hsl);
    return new THREE.Color().setHSL(hsl.h, Math.min(0.82, hsl.s * 0.92), clamp(hsl.l * 1.06, 0.46, 0.64));
  });

  // Ayni takimdaki oyuncular birbirinin yatirimcisina dusman olmaz
  const isAlly = (a, b) => a === b || !!(players[a]?.team && players[b]?.team && players[a].team === players[b].team);

  // 4x4 husumet matrisi (0..100)
  const tension = players.map((_, i) => players.map((_, j) => (isAlly(i, j) ? 0 : 10)));
  const peakWealth = players.map(p => getNetWorth(p));
  const recentLoss = players.map(() => ({ amt: 0, until: 0 }));
  const defectCd = players.map(() => 0);

  let lastSfxAt = 0;
  function playSfx(name, pitch = 1) {
    const now = performance.now();
    if (now - lastSfxAt < 650) return;
    lastSfxAt = now;
    sfx(name, pitch);
  }

  const timers = new Set();
  function later(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
    return id;
  }

  // Paylasimli efekt materyalleri (her parcacikta yeni materyal uretilmez)
  const fxDustMat = new THREE.MeshBasicMaterial({ color: '#f3ebd8', transparent: true, opacity: 0.65, depthWrite: false });
  const fxConfMats = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ff85c0', '#fff4d2'].map(
    c => new THREE.MeshBasicMaterial({ color: c })
  );
  const fxDropMats = {};
  const fxSplatMats = {};
  for (const [k, c] of Object.entries(FRUIT_COLORS)) {
    fxDropMats[k] = new THREE.MeshBasicMaterial({ color: c });
    fxSplatMats[k] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.72, depthWrite: false });
  }
  let shadowOn = true;

  /* ---- 4 kenar iskele & para yigini konumlari (her kenarda yerel u/v koordinati) ---- */
  const trayPos = pi => trays[pi]?.g?.position || new THREE.Vector3(0, GROUND_Y, 11.05);
  const deckMeta = pi => trays[pi]?.deck || { halfW: 2.5, halfD: 1.3, len: 5.0, dep: 2.6, topY: DECK_Y, ox: 0, oz: 1, rotY: 0, sideName: 'bottom' };
  function dockPt(pi, u, v, yOff = 0) {
    const tr = trays[pi];
    if (tr) return dockToWorld(tr, u, v, yOff);
    return new THREE.Vector3(u, DECK_Y + yOff, 11.05 + v);
  }
  function pileWorldPos(pi) {
    const p = dockPt(pi, 0, -0.58, 0);
    return { x: p.x, z: p.z };
  }
  function isOnDock(pi, x, z, margin = 0.05) {
    if (!trays[pi] || players[pi]?.bankrupt) return false;
    const tp = trayPos(pi), dm = deckMeta(pi);
    return Math.abs(x - tp.x) <= dm.halfW + margin && Math.abs(z - tp.z) <= dm.halfD + margin;
  }
  function surfaceYAt(x, z) {
    for (let i = 0; i < trays.length; i++) {
      if (isOnDock(i, x, z, 0.08)) return deckMeta(i).topY;
    }
    return GROUND_Y;
  }
  function randomHomePoint(pi, slotHint = -1) {
    const dm = deckMeta(pi);
    const halfL = dm.len * 0.5 - 0.36;
    const outV = dm.dep * 0.5 - 0.38;
    // Iskelenin dis seridi (v > 0.15) ve yan kanatlar (u ~ ±2.0): para yiginini (v=-0.58) kapatmaz
    const slots = [
      [-1.75, outV],
      [-0.95, outV],
      [ 0.00, outV],
      [ 0.95, outV],
      [ 1.75, outV],
      [-halfL,  0.12],
      [ halfL,  0.12],
      [-1.35,  0.34],
      [ 0.45,  0.34],
      [ 1.45,  0.34],
    ];
    if (slotHint >= 0) {
      const [u, v] = slots[slotHint % slots.length];
      return dockPt(pi, clamp(u + rand(-0.14, 0.14), -halfL, halfL), clamp(v + rand(-0.10, 0.10), -0.05, outV));
    }
    const [u, v] = slots[Math.floor(Math.random() * slots.length)];
    return dockPt(pi, clamp(u + rand(-0.22, 0.22), -halfL, halfL), clamp(v + rand(-0.14, 0.14), -0.05, outV));
  }

  function raidApproachPoint(targetPi, idx, total) {
    const dm = deckMeta(targetPi);
    const spread = total > 1 ? ((idx / (total - 1)) - 0.5) * 2.8 : 0;
    return dockPt(targetPi, spread, dm.dep * 0.5 + 0.35, -DECK_H);
  }

  function wallPoint(targetPi, idx, total) {
    const spread = total > 1 ? ((idx / (total - 1)) - 0.5) * 2.85 : 0;
    // Canli duvar: para yigininin (v=-0.58) hemen onunde, omuz omuza kavisli hat!
    const curve = 0.24 - Math.abs(spread) * 0.08;
    return dockPt(targetPi, spread, curve, 0);
  }

  // 4 kenar etrafinda guvenli en kisa dis koridor yolu (tahta ve para yiginlarinin disindan dolasir)
  const RING_CORNERS = [
    new THREE.Vector3(-OUTER_RING, GROUND_Y,  OUTER_RING), // 0: sol-alt
    new THREE.Vector3(-OUTER_RING, GROUND_Y, -OUTER_RING), // 1: sol-ust
    new THREE.Vector3( OUTER_RING, GROUND_Y, -OUTER_RING), // 2: sag-ust
    new THREE.Vector3( OUTER_RING, GROUND_Y,  OUTER_RING), // 3: sag-alt
  ];
  function sideIndexOfPos(p) {
    if (Math.abs(p.z) >= Math.abs(p.x)) return p.z >= 0 ? 0 : 2; // 0: bottom, 2: top
    return p.x < 0 ? 1 : 3; // 1: left, 3: right
  }
  function outerEntryOfPos(p) {
    const s = sideIndexOfPos(p);
    if (s === 0) return new THREE.Vector3(clamp(p.x, -OUTER_RING, OUTER_RING), GROUND_Y, OUTER_RING);
    if (s === 1) return new THREE.Vector3(-OUTER_RING, GROUND_Y, clamp(p.z, -OUTER_RING, OUTER_RING));
    if (s === 2) return new THREE.Vector3(clamp(p.x, -OUTER_RING, OUTER_RING), GROUND_Y, -OUTER_RING);
    return new THREE.Vector3(OUTER_RING, GROUND_Y, clamp(p.z, -OUTER_RING, OUTER_RING));
  }
  function buildPath(from, to) {
    const s0 = sideIndexOfPos(from), s1 = sideIndexOfPos(to);
    if (s0 === s1) return [to.clone()];
    const e0 = outerEntryOfPos(from), e1 = outerEntryOfPos(to);
    // Saat yonu (cw): bottom(0)->c0->left(1)->c1->top(2)->c2->right(3)->c3->bottom(0)
    const buildArc = dir => {
      const pts = [e0];
      let cur = s0;
      for (let step = 0; step < 4 && cur !== s1; step++) {
        const cornerIdx = dir > 0 ? cur : (cur + 3) % 4;
        pts.push(RING_CORNERS[cornerIdx].clone().add(new THREE.Vector3(rand(-0.22, 0.22), 0, rand(-0.22, 0.22))));
        cur = (cur + dir + 4) % 4;
      }
      pts.push(e1, to.clone());
      return pts;
    };
    const pathLen = pts => {
      let l = from.distanceTo(pts[0]);
      for (let i = 1; i < pts.length; i++) l += pts[i - 1].distanceTo(pts[i]);
      return l;
    };
    const cw = buildArc(1), ccw = buildArc(-1);
    return pathLen(cw) <= pathLen(ccw) ? cw : ccw;
  }

  /* ---- Tek bir PEAK tarzi yatirimci olusturma ---- */
  const ACC_TYPES = ['cap_pack', 'bandana', 'beanie_pack', 'explorer', 'pack'];
  const investors = [];
  const hitMeshes = [];

  function buildInvestorMesh(teamIdx, variant) {
    const g = new THREE.Group();
    const rig = new THREE.Group(); // ziplama/devrilme/sallanma icin ic grup
    g.add(rig);

    // Govde rengi: takim renginden cok hafif ton farki
    const baseCol = teamColors[teamIdx].clone();
    baseCol.offsetHSL(rand(-0.015, 0.015), rand(-0.04, 0.04), rand(-0.04, 0.04));
    const bodyMat = new THREE.MeshStandardMaterial({ color: baseCol, roughness: 0.86, metalness: 0.0 });
    const limbMat = new THREE.MeshStandardMaterial({ color: baseCol.clone().multiplyScalar(0.92), roughness: 0.88, metalness: 0.0 });

    const body = new THREE.Mesh(geo.bean, bodyMat);
    body.castShadow = shadowOn; body.receiveShadow = true;
    rig.add(body);

    // Kollar (performans: kucuk uzuvlar golge dokmez)
    const armL = new THREE.Group(); armL.position.set(-0.175, 0.31, 0.01);
    const armLM = new THREE.Mesh(geo.arm, limbMat); armL.add(armLM);
    armL.rotation.z = -0.26; rig.add(armL);

    const armR = new THREE.Group(); armR.position.set(0.175, 0.31, 0.01);
    const armRM = new THREE.Mesh(geo.arm, limbMat); armR.add(armRM);
    armR.rotation.z = 0.26; rig.add(armR);

    // Bacaklar
    const legL = new THREE.Group(); legL.position.set(-0.072, 0.142, 0);
    const legLM = new THREE.Mesh(geo.leg, limbMat); legL.add(legLM);
    rig.add(legL);

    const legR = new THREE.Group(); legR.position.set(0.072, 0.142, 0);
    const legRM = new THREE.Mesh(geo.leg, limbMat); legR.add(legRM);
    rig.add(legR);

    // Gozler + goz kapaklari + kaslar
    const eyes = [];
    const lids = [];
    const brows = [];
    for (const side of [-1, 1]) {
      const ew = new THREE.Mesh(geo.eyeWhite, matWhite);
      ew.position.set(side * 0.066, 0.442, 0.142);
      rig.add(ew);

      const pu = new THREE.Mesh(geo.pupil, matDark);
      pu.position.set(side * 0.065, 0.442, 0.165);
      rig.add(pu);

      const gl = new THREE.Mesh(geo.glint, matGlint);
      gl.position.set(side * 0.065 + 0.010, 0.454, 0.179);
      rig.add(gl);

      const ld = new THREE.Mesh(geo.lid, bodyMat);
      ld.position.set(side * 0.066, 0.444, 0.143);
      ld.scale.y = 0.01;
      ld.visible = false;
      rig.add(ld);

      const br = new THREE.Mesh(geo.brow, matDark);
      br.position.set(side * 0.066, 0.506, 0.156);
      br.visible = false;
      rig.add(br);

      eyes.push({ ew, pu, gl });
      lids.push(ld);
      brows.push(br);
    }

    // Agiz (gulumseme/somurtma yayi + acik agiz)
    const mouthArc = new THREE.Mesh(geo.mouthArc, matDark);
    mouthArc.position.set(0, 0.376, 0.169);
    mouthArc.rotation.z = Math.PI; // gulumseme
    rig.add(mouthArc);

    const mouthOpen = new THREE.Mesh(geo.mouthOpen, matMouthIn);
    mouthOpen.position.set(0, 0.372, 0.166);
    mouthOpen.visible = false;
    rig.add(mouthOpen);

    // Aksesuarlar (golge dokmez -> draw/shadow maliyeti dusuk)
    const accType = ACC_TYPES[variant % ACC_TYPES.length];
    const accColor = matAccCap[(teamIdx + variant) % matAccCap.length];
    if (accType === 'cap_pack') {
      const dome = new THREE.Mesh(geo.capDome, accColor); dome.position.y = 0.495; rig.add(dome);
      const brim = new THREE.Mesh(geo.capBrim, accColor); brim.position.set(0, 0.515, 0.095); brim.rotation.x = 0.14; rig.add(brim);
    } else if (accType === 'beanie_pack') {
      const dome = new THREE.Mesh(geo.beanieDome, accColor); dome.position.y = 0.49; rig.add(dome);
      const cuff = new THREE.Mesh(geo.beanieCuff, matPom); cuff.position.y = 0.51; rig.add(cuff);
      const pom = new THREE.Mesh(geo.pom, matPom); pom.position.y = 0.675; rig.add(pom);
    } else if (accType === 'bandana') {
      const bm = matBandana[(teamIdx + variant) % matBandana.length];
      const bd = new THREE.Mesh(geo.bandana, bm); bd.position.y = 0.512; rig.add(bd);
      const t1 = new THREE.Mesh(geo.bandanaTail, bm); t1.position.set(-0.022, 0.505, -0.155); t1.rotation.set(0.32, 0, -0.25); rig.add(t1);
      const t2 = new THREE.Mesh(geo.bandanaTail, bm); t2.position.set(0.022, 0.505, -0.155); t2.rotation.set(0.38, 0, 0.28); rig.add(t2);
    } else if (accType === 'explorer') {
      const br = new THREE.Mesh(geo.explorerBrim, matExplorer); br.position.y = 0.535; rig.add(br);
      const cr = new THREE.Mesh(geo.explorerCrown, matExplorer); cr.position.y = 0.585; rig.add(cr);
      const band = new THREE.Mesh(geo.bandana, accColor); band.scale.setScalar(0.86); band.position.y = 0.548; rig.add(band);
    }
    if (accType === 'cap_pack' || accType === 'beanie_pack' || accType === 'pack') {
      const pk = new THREE.Mesh(geo.packBody, matPack); pk.position.set(0, 0.295, -0.175); rig.add(pk);
      const po = new THREE.Mesh(geo.packPocket, matPackPocket); po.position.set(0, 0.265, -0.228); rig.add(po);
    }

    // Secim vurgusu halkasi
    const ring = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: '#ffe169', transparent: true, opacity: 0.9 }));
    ring.position.y = 0.025;
    ring.visible = false;
    g.add(ring);

    // Ifade balonu sprite'i (bas ustunde)
    const bubble = new THREE.Sprite(bubbles.cheer);
    bubble.position.set(0, 0.88, 0);
    bubble.scale.set(0.34, 0.34, 1);
    bubble.renderOrder = 25;
    bubble.visible = false;
    g.add(bubble);

    // Comert gorunmez tiklama alani
    const hit = new THREE.Mesh(geo.hitCyl, matHit);
    g.add(hit);

    // Boy cesitliligi (~0.55-0.65)
    const sc = rand(0.93, 1.09);
    const chub = rand(0.95, 1.07);
    rig.scale.set(sc * chub, sc, sc * chub);

    return { g, rig, body, bodyMat, limbMat, armL, armR, legL, legR, lids, brows, mouthArc, mouthOpen, ring, bubble, hit, baseScale: sc, chub };
  }

  // Toplam 20 yatirimci: 2-4 oyuncu arasinda dengeli paylastirilir (veya kayitli takimlar geri yuklenir)
  const TOTAL_INV = 20;
  const teamPlan = [];
  if (Array.isArray(initialTeams) && initialTeams.length === TOTAL_INV && initialTeams.every(t => Number.isInteger(t) && t >= 0 && t < players.length)) {
    for (let i = 0; i < TOTAL_INV; i++) teamPlan.push(initialTeams[i]);
  } else {
    const base = Math.floor(TOTAL_INV / players.length);
    const rem = TOTAL_INV % players.length;
    for (let pi = 0; pi < players.length; pi++) {
      const cnt = base + (pi < rem ? 1 : 0);
      for (let k = 0; k < cnt; k++) teamPlan.push(pi);
    }
  }
  const perTeamVariant = players.map(() => 0);
  let nextId = 0;
  for (const pi of teamPlan) {
    const k = perTeamVariant[pi]++;
    {
      const m = buildInvestorMesh(pi, k);
      const pos = randomHomePoint(pi, k);
      m.g.position.copy(pos);
      m.g.rotation.y = Math.atan2(trayPos(pi).x - pos.x, trayPos(pi).z - pos.z);
      root.add(m.g);

      const inv = {
        id: nextId++,
        team: pi,
        oldTeam: pi,
        ...m,
        state: 'idle', // idle | walk | admire | chat | sit | tidy_fetch | tidy_carry | raid_charge | raid_clash | raid_grab | raid_carry | raid_wall | harass | fight | return | defect | tumble
        mood: 'happy',
        stateTimer: rand(1.0, 3.4),
        waypoints: [],
        stuckTimer: 0,
        lastDist: 99,
        targetTeam: -1,
        targetInv: null,
        chatPeer: null,
        fightTimer: 0,
        throwCd: rand(1.0, 2.2),
        throwAnim: 0,
        tumbleTimer: 0,
        tumbleDir: new THREE.Vector3(1, 0, 0),
        carryPiece: null,
        raidId: 0,
        raidIdx: -1,
        raidOutcome: null,
        wallPos: null,
        cheerTimer: 0,
        cheerDelay: 0,
        cheerStyle: 'hop', // hop | spin | flip | highfive | taunt
        cheerPhase: rand(0, Math.PI * 2),
        cheerPeer: null,
        tauntYaw: null,
        poseCameo: null,
        victoryTarget: null,
        angryTimer: 0,
        sadTimer: 0,
        walkPhase: rand(0, Math.PI * 2),
        blinkTimer: rand(1.5, 5.0),
        blinkDur: 0,
        bubbleTimer: 0,
        colorBlend: 1,
        fromColor: m.bodyMat.color.clone(),
        toColor: m.bodyMat.color.clone(),
        colorShade: rand(-0.035, 0.035),
        vel: new THREE.Vector3(),
      };
      m.hit.userData.investor = inv;
      hitMeshes.push(m.hit);
      investors.push(inv);
    }
  }

  /* ---- Ifade balonu & yuz durumu ---- */
  function showBubble(inv, kind, sec = 1.9) {
    if (!bubbles[kind]) return;
    inv.bubble.material = bubbles[kind];
    inv.bubble.visible = true;
    inv.bubbleTimer = sec;
  }

  function applyFace(inv, expr) {
    // expr: happy | neutral | angry | sad | shout | dizzy
    const [bL, bR] = inv.brows;
    if (expr === 'angry') {
      bL.visible = bR.visible = true;
      bL.rotation.z = -0.40; bR.rotation.z = 0.40;
      inv.mouthArc.visible = true; inv.mouthArc.rotation.z = 0; inv.mouthArc.position.y = 0.365;
      inv.mouthOpen.visible = false;
    } else if (expr === 'shout') {
      bL.visible = bR.visible = true;
      bL.rotation.z = -0.35; bR.rotation.z = 0.35;
      inv.mouthArc.visible = false;
      inv.mouthOpen.visible = true;
    } else if (expr === 'sad') {
      bL.visible = bR.visible = true;
      bL.rotation.z = 0.32; bR.rotation.z = -0.32;
      inv.mouthArc.visible = true; inv.mouthArc.rotation.z = 0; inv.mouthArc.position.y = 0.362;
      inv.mouthOpen.visible = false;
    } else if (expr === 'dizzy') {
      bL.visible = bR.visible = false;
      inv.mouthArc.visible = false;
      inv.mouthOpen.visible = true;
    } else {
      bL.visible = bR.visible = false;
      inv.mouthArc.visible = true; inv.mouthArc.rotation.z = Math.PI; inv.mouthArc.position.y = 0.376;
      inv.mouthOpen.visible = false;
    }
  }

  /* ---- Meyve projeleri, lekeler ve toz bulutlari ---- */
  const projectiles = [];
  const splats = [];
  const particles = [];

  function makeFruitMesh(kind) {
    const g = new THREE.Group();
    if (kind === 'tomato') {
      const m = new THREE.Mesh(geo.apple, fMats.tomato); m.scale.set(1.15, 0.88, 1.15); g.add(m);
      const st = new THREE.Mesh(geo.stem, fMats.stem); st.position.y = 0.068; g.add(st);
      for (let k = 0; k < 4; k++) {
        const lf = new THREE.Mesh(geo.leaf, fMats.leaf);
        const a = k * Math.PI * 0.5;
        lf.position.set(Math.cos(a) * 0.032, 0.066, Math.sin(a) * 0.032);
        lf.rotation.y = a; lf.rotation.z = -0.25;
        g.add(lf);
      }
      g.scale.setScalar(1.38);
      return g;
    }
    if (kind === 'banana') {
      const m = new THREE.Mesh(geo.banana, fMats.banana); g.add(m);
    } else if (kind === 'apple') {
      const m = new THREE.Mesh(geo.apple, fMats.apple); g.add(m);
      const st = new THREE.Mesh(geo.stem, fMats.stem); st.position.y = 0.075; g.add(st);
      const lf = new THREE.Mesh(geo.leaf, fMats.leaf); lf.position.set(0.025, 0.085, 0); lf.rotation.z = -0.3; g.add(lf);
    } else if (kind === 'orange') {
      const m = new THREE.Mesh(geo.orange, fMats.orange); g.add(m);
      const lf = new THREE.Mesh(geo.leaf, fMats.leaf); lf.position.set(0.015, 0.075, 0); g.add(lf);
    } else {
      const r = new THREE.Mesh(geo.melonRind, fMats.melonRind); g.add(r);
      const fl = new THREE.Mesh(geo.melonFlesh, fMats.melonFlesh); g.add(fl);
    }
    g.scale.setScalar(1.25);
    return g;
  }

  function spawnDust(pos, count = 3) {
    if (particles.length > 60) return;
    const baseY = surfaceYAt(pos.x, pos.z);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo.dust, fxDustMat);
      m.position.set(pos.x + rand(-0.22, 0.22), baseY + 0.16 + rand(0, 0.14), pos.z + rand(-0.22, 0.22));
      const sc = rand(0.65, 1.15);
      m.scale.setScalar(sc);
      fxRoot.add(m);
      particles.push({
        m, vx: rand(-0.8, 0.8), vy: rand(0.5, 1.3), vz: rand(-0.8, 0.8),
        grav: 0.8, life: 0.55, age: 0, grow: 1.3, baseSc: sc, floorY: baseY + 0.02,
      });
    }
  }

  function spawnConfetti(pos, count = 14, baseY = DECK_Y) {
    if (disposed) return;
    const cap = Math.min(count, Math.max(0, 80 - particles.length));
    for (let i = 0; i < cap; i++) {
      const mt = fxConfMats[Math.floor(Math.random() * fxConfMats.length)];
      const m = new THREE.Mesh(geo.confetti, mt);
      m.position.set(pos.x + rand(-0.7, 0.7), baseY + 0.55 + rand(0, 0.45), pos.z + rand(-0.7, 0.7));
      fxRoot.add(m);
      particles.push({
        m, vx: rand(-1.7, 1.7), vy: rand(2.1, 4.0), vz: rand(-1.7, 1.7),
        grav: 3.6, life: rand(1.1, 1.8), age: 0, grow: 0, baseSc: rand(0.85, 1.25),
        spin: new THREE.Vector3(rand(6, 13), rand(6, 13), rand(6, 13)),
        floorY: baseY + 0.025,
      });
    }
  }

  function spawnSplat(pos, kind) {
    const baseY = surfaceYAt(pos.x, pos.z);
    const sm = fxSplatMats[kind] || fxSplatMats.orange;
    const dm = fxDropMats[kind] || fxDropMats.orange;
    const m = new THREE.Mesh(geo.splat, sm);
    m.position.set(pos.x + rand(-0.1, 0.1), baseY + 0.014, pos.z + rand(-0.1, 0.1));
    m.rotation.y = rand(0, Math.PI * 2);
    const sc = rand(0.8, 1.2);
    m.scale.set(sc, 1, sc * rand(0.8, 1.2));
    fxRoot.add(m);
    splats.push({ m, age: 0, life: rand(3.5, 5.0), baseSc: sc });
    while (splats.length > 16) {
      const old = splats.shift();
      fxRoot.remove(old.m);
    }
    if (particles.length < 70) {
      for (let i = 0; i < 4; i++) {
        const d = new THREE.Mesh(geo.drop, dm);
        d.position.set(pos.x, baseY + 0.32, pos.z);
        fxRoot.add(d);
        particles.push({
          m: d, vx: rand(-1.8, 1.8), vy: rand(1.3, 2.6), vz: rand(-1.8, 1.8),
          grav: 8.5, life: 0.55, age: 0, grow: -0.7, baseSc: 1, floorY: baseY + 0.02,
        });
      }
    }
  }

  function throwFruit(thrower, target, forcedKind = null, { forceHit = false } = {}) {
    const kind = forcedKind || FRUITS[Math.floor(Math.random() * FRUITS.length)];
    const mesh = makeFruitMesh(kind);
    const start = thrower.g.position.clone().add(new THREE.Vector3(0, 0.42, 0));
    const end = target.g.position.clone().add(new THREE.Vector3(rand(-0.10, 0.10), 0.38, rand(-0.10, 0.10)));
    const dist = start.distanceTo(end);
    const dur = clamp(0.32 + dist * 0.065, 0.35, 0.82);
    const arcH = clamp(0.55 + dist * 0.20, 0.65, 1.85);
    mesh.position.copy(start);
    fxRoot.add(mesh);

    thrower.throwAnim = 0.38;
    thrower.g.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
    projectiles.push({
      mesh, kind, start, end, dur, arcH, t: 0,
      thrower, target, forceHit, spin: new THREE.Vector3(rand(6, 12), rand(5, 11), rand(6, 12)),
    });
  }

  function knockDown(victim, fromPos, fruitKind = null, returnAfter = false) {
    if (victim.carryPiece && moneySys) {
      moneySys.releaseClaim(victim.carryPiece);
      victim.carryPiece = null;
    }
    victim.state = 'tumble';
    victim.mood = 'dazed';
    victim.tumbleTimer = rand(0.95, 1.35);
    victim.tumbleReturnAfter = returnAfter;
    victim.waypoints = [];
    const dir = new THREE.Vector3().subVectors(victim.g.position, fromPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(rand(-1, 1), 0, rand(-1, 1));
    dir.normalize();
    victim.tumbleDir.copy(dir);
    showBubble(victim, 'dizzy', 1.3);
    if (fruitKind) {
      spawnSplat(victim.g.position, fruitKind);
      playSfx('fruitSplat', rand(0.92, 1.12));
    } else {
      spawnDust(victim.g.position, 4);
    }
  }

  /* ---- Husumet yonetimi ---- */
  function addTension(a, b, delta) {
    if (a < 0 || b < 0 || isAlly(a, b) || a >= players.length || b >= players.length) return;
    const v = clamp(tension[a][b] + delta, 0, 100);
    tension[a][b] = tension[b][a] = v;
  }

  /* ---- Para calma saldirisi (Squad Raid) & Canli Duvar Yoneticisi ---- */
  const activeRaids = new Map();
  let defendBarEl = null;
  let activeDefendRaidId = null;

  function clearInvCarry(inv) {
    if (inv.carryPiece && moneySys) {
      moneySys.releaseClaim(inv.carryPiece);
    }
    inv.carryPiece = null;
    inv.tidyDest = null;
  }

  function clearInvRaid(inv) {
    inv.raidId = null;
    inv.raidIdx = -1;
    inv.raidOutcome = null;
    inv.wallPos = null;
  }

  function updateDefendBar() {
    const mySeat = getControlledSeat ? getControlledSeat() : players.findIndex(pl => !pl.isBot);
    let myRaid = null;
    for (const r of activeRaids.values()) {
      if (!r.resolved && r.targetIdx === mySeat && mySeat >= 0 && !players[mySeat]?.isBot) {
        myRaid = r;
        break;
      }
    }
    if (!myRaid) {
      activeDefendRaidId = null;
      if (defendBarEl) defendBarEl.classList.add('hidden');
      return;
    }
    activeDefendRaidId = myRaid.id;
    if (!defendBarEl) {
      defendBarEl = document.createElement('div');
      defendBarEl.id = 'inv-defend-bar';
      defendBarEl.className = 'panel hidden';
      document.body.appendChild(defendBarEl);
    }
    const attName = shortName(players[myRaid.attackerIdx] || { name: 'Rakip' });
    const leftClicks = Math.max(0, 3 - myRaid.defClicks);
    defendBarEl.innerHTML = `
      <span class="idb-msg">🍅 <b>${attName}</b> para çalmaya geliyor!</span>
      <button class="idb-btn" ${leftClicks <= 0 ? 'disabled' : ''}>Domates At (${myRaid.defClicks}/3)</button>`;
    defendBarEl.classList.remove('hidden');
    const btn = defendBarEl.querySelector('.idb-btn');
    if (btn) {
      btn.onclick = ev => {
        ev.stopPropagation();
        if (onRaidDefend) onRaidDefend(myRaid.id, -1);
        else triggerDefenseTomato(myRaid.id, -1);
      };
    }
  }

  function releaseDefendersOf(raid) {
    for (const def of raid.defenders) {
      if (def.raidId !== raid.id) continue;
      clearInvRaid(def);
      if (def.state === 'raid_wall') {
        def.state = 'return';
        def.mood = 'calm';
        def.waypoints = [randomHomePoint(def.team)];
      }
    }
  }

  function cancelAllRaids() {
    for (const raid of activeRaids.values()) {
      for (const inv of [...raid.attackers, ...raid.defenders]) {
        if (inv.raidId !== raid.id) continue;
        clearInvCarry(inv);
        clearInvRaid(inv);
        inv.targetTeam = -1;
        inv.targetInv = null;
        inv.fightTimer = 0;
        if (inv.state !== 'defect' && inv.state !== 'idle') {
          inv.state = 'return';
          inv.mood = 'calm';
          inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
        }
      }
    }
    activeRaids.clear();
    updateDefendBar();
  }

  function startRaidVisual({ raidId, attackerIdx, targetIdx, attackerCount = 6 } = {}) {
    if (!enabled || attackerIdx < 0 || targetIdx < 0 || attackerIdx === targetIdx) return null;
    if (players[attackerIdx]?.bankrupt || players[targetIdx]?.bankrupt) return null;
    const id = raidId || `local_${Date.now()}_${Math.floor(Math.random() * 999)}`;

    // Ayni saldirganin onceki yarim saldirisi varsa temizle
    for (const [oldId, oldR] of activeRaids.entries()) {
      if (oldR.attackerIdx === attackerIdx && !oldR.resolved) {
        releaseDefendersOf(oldR);
        activeRaids.delete(oldId);
      }
    }

    const tgtPos = trayPos(targetIdx);
    const maxAtt = clamp(attackerCount || 6, 1, 6);
    const attPool = investors
      .filter(o => o.team === attackerIdx && o.state !== 'defect' && o.state !== 'raid_carry')
      .sort((a, b) => a.g.position.distanceTo(tgtPos) - b.g.position.distanceTo(tgtPos))
      .slice(0, maxAtt);
    if (!attPool.length) return null;

    const defPool = investors
      .filter(o => o.team === targetIdx && o.state !== 'defect')
      .sort((a, b) => a.g.position.distanceTo(trayPos(attackerIdx)) - b.g.position.distanceTo(trayPos(attackerIdx)));

    const raid = {
      id,
      attackerIdx,
      targetIdx,
      attackers: attPool,
      defenders: defPool,
      resolved: false,
      outcome: null,
      timer: 0,
      resolveAge: 0,
      defClicks: 0,
    };
    activeRaids.set(id, raid);

    attPool.forEach((inv, idx) => {
      clearInvCarry(inv);
      inv.raidId = id;
      inv.raidIdx = idx;
      inv.raidOutcome = null;
      inv.state = 'raid_charge';
      inv.mood = 'raid';
      inv.targetTeam = targetIdx;
      inv.targetInv = null;
      inv.cheerTimer = 0; inv.sadTimer = 0; inv.angryTimer = 0;
      inv.tumbleTimer = 0; inv.rig.rotation.set(0, 0, 0); inv.rig.position.y = 0;
      inv.fightTimer = 10.5;
      inv.throwCd = rand(0.65, 1.35);
      inv.stuckTimer = 0;
      const dest = raidApproachPoint(targetIdx, idx, attPool.length);
      inv.waypoints = buildPath(inv.g.position, dest);
      showBubble(inv, 'angry', 2.0);
    });

    defPool.forEach((def, idx) => {
      clearInvCarry(def);
      def.raidId = id;
      def.raidIdx = idx;
      def.raidOutcome = null;
      def.state = 'raid_wall';
      def.mood = 'defend';
      def.targetTeam = attackerIdx;
      def.targetInv = null;
      def.cheerTimer = 0; def.sadTimer = 0; def.angryTimer = 0;
      def.wallPos = wallPoint(targetIdx, idx, defPool.length);
      def.throwCd = rand(0.35, 0.95);
      def.stuckTimer = 0;
      def.waypoints = [def.wallPos.clone()];
      showBubble(def, 'angry', 2.2);
    });

    addTension(attackerIdx, targetIdx, 22);
    playSfx('invGrumble', rand(0.95, 1.12));
    updateDefendBar();
    return raid;
  }

  function triggerDefenseTomato(raidId, raiderIdx = -1, clicksOverride = null) {
    const raid = activeRaids.get(raidId);
    if (!raid) return false;
    if (clicksOverride != null) raid.defClicks = clicksOverride;
    else raid.defClicks = Math.min(3, raid.defClicks + 1);

    const uprightDefs = raid.defenders.filter(d => d.state !== 'tumble' && d.state !== 'defect');
    const def = uprightDefs[Math.floor(Math.random() * uprightDefs.length)] || raid.defenders[0];
    let att = raiderIdx >= 0 ? raid.attackers.find(a => a.raidIdx === raiderIdx) : null;
    if (!att || att.state === 'return') {
      const activeAtts = raid.attackers.filter(a => a.state === 'raid_charge' || a.state === 'raid_clash' || a.state === 'raid_grab');
      att = activeAtts.sort((a, b) => a.g.position.distanceTo(trayPos(raid.targetIdx)) - b.g.position.distanceTo(trayPos(raid.targetIdx)))[0]
        || raid.attackers[0];
    }
    if (def && att) {
      throwFruit(def, att, 'tomato', { forceHit: true });
      showBubble(def, 'taunt', 1.1);
    }
    updateDefendBar();
    return true;
  }

  function applyRaidResult(res) {
    if (!res) return;
    const raid = activeRaids.get(res.raidId)
      || [...activeRaids.values()].find(r => r.attackerIdx === res.attackerIdx && r.targetIdx === res.targetIdx && !r.resolved);
    const attName = shortName(players[res.attackerIdx] || { name: 'Rakip' });
    const tgtName = shortName(players[res.targetIdx] || { name: 'Hedef' });
    const stolen = Math.max(0, Number(res.stolen) || 0);

    if (raid) {
      raid.resolved = true;
      raid.outcome = res;
      raid.resolveAge = 0;

      // En yakin saldirganlari calan olarak sec, kalanlar puskurtulur
      const tgtP = trayPos(raid.targetIdx);
      const sorted = [...raid.attackers].sort((a, b) => a.g.position.distanceTo(tgtP) - b.g.position.distanceTo(tgtP));
      sorted.forEach((inv, idx) => {
        inv.raidOutcome = idx < stolen ? 'steal' : 'blocked';
        if (inv.state === 'raid_clash') {
          if (inv.raidOutcome === 'steal') {
            inv.state = 'raid_grab';
            inv.mood = 'raid';
            const grabPt = dockPt(raid.targetIdx, rand(-0.75, 0.75), -0.52, 0);
            inv.waypoints = [grabPt];
            inv.stuckTimer = 0;
            inv.fightTimer = 2.0;
          } else {
            knockDown(inv, trayPos(raid.targetIdx), 'tomato', true);
          }
        }
      });
    }

    updateDefendBar();
    if (stolen > 0) {
      const msg = `${attName}, ${ayrilma(tgtName)} ${stolen}K ₺ çaldı!`;
      showToast(`💰 ${msg}`);
      log(`💰 ${msg}`);
      triggerTeamSad(res.targetIdx, 1.8, true);
    } else {
      const msg = `${tgtName} saldırıyı püskürttü!`;
      showToast(`🍅 ${msg}`);
      log(`🍅 ${msg}`);
      triggerTeamCheer(res.targetIdx, { dur: 1.9, bubble: 'taunt', styles: ['hop', 'taunt'] });
    }
  }

  /* ---- Komutlar: Rahatsiz et / Ekibi gonder / Geri cagir ---- */
  function sendToHarass(inv, targetTeam) {
    if (!inv || isAlly(inv.team, targetTeam) || targetTeam < 0 || targetTeam >= players.length) return false;
    if (players[inv.team]?.bankrupt || players[targetTeam]?.bankrupt) return false;
    clearInvCarry(inv);
    inv.state = 'harass';
    inv.mood = 'harass';
    inv.targetTeam = targetTeam;
    inv.targetInv = null;
    inv.fightTimer = rand(5.5, 7.5);
    inv.throwCd = rand(0.8, 1.4);
    inv.stuckTimer = 0;
    const dest = raidApproachPoint(targetTeam, inv.id % 4, 4);
    inv.waypoints = buildPath(inv.g.position, dest);
    showBubble(inv, 'angry', 1.8);
    addTension(inv.team, targetTeam, 10);
    playSfx('invGrumble', rand(0.95, 1.15));
    return true;
  }

  function sendSquad(inv, targetTeam, count = 3) {
    if (onRaidStart && inv) {
      return onRaidStart(inv.team, targetTeam) ? 1 : 0;
    }
    const sent = [];
    if (sendToHarass(inv, targetTeam)) sent.push(inv);
    const mates = investors
      .filter(o => o !== inv && o.team === inv.team && o.state !== 'defect' && o.state !== 'tumble')
      .sort((a, b) => a.g.position.distanceTo(inv.g.position) - b.g.position.distanceTo(inv.g.position));
    for (const m of mates) {
      if (sent.length >= count) break;
      if (sendToHarass(m, targetTeam)) sent.push(m);
    }
    return sent.length;
  }

  function recallInvestor(inv, allTeam = false) {
    const list = allTeam
      ? investors.filter(o => o.team === inv.team && (o.state === 'harass' || o.state === 'fight' || o.state === 'raid_charge' || o.state === 'raid_clash'))
      : [inv];
    for (const o of list) {
      clearInvCarry(o);
      clearInvRaid(o);
      o.state = 'return';
      o.mood = 'calm';
      o.targetTeam = -1;
      o.targetInv = null;
      o.fightTimer = 0;
      o.waypoints = buildPath(o.g.position, randomHomePoint(o.team));
      showBubble(o, 'cheer', 1.2);
    }
  }

  /* ---- Taraf degistirme ---- */
  let toastEl = null, toastTimer = null;
  function showToast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'inv-toast';
      toastEl.className = 'panel';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3600);
  }

  function richestRival(excludeIdx) {
    let best = -1, bestW = -Infinity;
    for (let i = 0; i < players.length; i++) {
      if (i === excludeIdx || players[i].bankrupt) continue;
      const w = getNetWorth(players[i]);
      if (w > bestW) { bestW = w; best = i; }
    }
    return best;
  }

  function defectInvestors(fromIdx, count = 1, toIdx = -1, silent = false) {
    const target = toIdx >= 0 ? toIdx : richestRival(fromIdx);
    if (target < 0 || target === fromIdx) return 0;
    const pool = investors.filter(o => o.team === fromIdx && o.state !== 'defect');
    if (!pool.length) return 0;
    const picked = pool.slice(0, Math.min(count, pool.length));
    for (const inv of picked) {
      inv.oldTeam = inv.team;
      inv.team = target;
      inv.state = 'defect';
      inv.mood = 'defect';
      inv.targetTeam = target;
      inv.targetInv = null;
      inv.fromColor.copy(inv.bodyMat.color);
      const tc = teamColors[target].clone();
      tc.offsetHSL(0, 0, inv.colorShade);
      inv.toColor.copy(tc);
      inv.colorBlend = 0;
      inv.waypoints = buildPath(inv.g.position, randomHomePoint(target));
      showBubble(inv, 'sad', 2.4);
    }
    if (picked.length && !silent) {
      const oldN = shortName(players[fromIdx]);
      const newN = shortName(players[target]);
      const msg = picked.length === 1
        ? `Bir yatırımcı ${belirtme(oldN)} bırakıp ${yonelme(newN)} geçti`
        : `${picked.length} yatırımcı ${belirtme(oldN)} bırakıp ${yonelme(newN)} geçti`;
      log(`🔁 ${msg}`);
      showToast(msg);
      playSfx('invGrumble', 0.88);
    }
    return picked.length;
  }

  /* ---- Kutlama, uzulme, poz kamerasi cameosu ve zafer ---- */
  const knownMonopolies = new Set();

  function triggerTeamCheer(teamIdx, {
    dur = 2.5, bubble = 'cheer', styles = ['hop', 'spin', 'flip', 'highfive'],
    confetti = false, tauntTeam = -1, bigSound = false,
  } = {}) {
    const team = investors.filter(
      o => o.team === teamIdx && !o.poseCameo && o.state !== 'fight' && o.state !== 'tumble' && o.state !== 'defect'
    );
    if (!team.length) return;
    // Birbirine beslik icin yakin bir cift sec (uygunsa)
    let hfPair = null;
    if (styles.includes('highfive') && team.length >= 2) {
      let bestD = 3.6;
      for (let i = 0; i < team.length; i++) {
        for (let j = i + 1; j < team.length; j++) {
          const d = team[i].g.position.distanceTo(team[j].g.position);
          if (d < bestD) { bestD = d; hfPair = [team[i], team[j]]; }
        }
      }
    }
    const nonHf = styles.filter(s => s !== 'highfive');
    const pool = nonHf.length ? nonHf : ['hop', 'spin', 'flip'];
    const tauntPos = tauntTeam >= 0 ? trayPos(tauntTeam) : null;

    team.forEach((inv, idx) => {
      if (inv.state === 'sit' || inv.state === 'walk') {
        inv.state = 'idle';
        inv.waypoints = [];
      }
      inv.sadTimer = 0;
      inv.angryTimer = 0;
      inv.cheerDelay = idx * 0.09 + rand(0, 0.14);
      inv.cheerTimer = Math.max(inv.cheerTimer, dur + rand(-0.2, 0.35));
      inv.cheerPhase = rand(0, Math.PI * 2);
      inv.mood = 'happy';
      inv.cheerPeer = null;
      inv.tauntYaw = null;

      if (hfPair && (inv === hfPair[0] || inv === hfPair[1])) {
        inv.cheerStyle = 'highfive';
        inv.cheerPeer = inv === hfPair[0] ? hfPair[1] : hfPair[0];
      } else {
        inv.cheerStyle = pool[(idx + Math.floor(Math.random() * pool.length)) % pool.length];
      }
      if (inv.cheerStyle === 'taunt' && tauntPos) {
        inv.tauntYaw = Math.atan2(tauntPos.x - inv.g.position.x, tauntPos.z - inv.g.position.z);
      }
      if (Math.random() < 0.78) showBubble(inv, bubble, Math.min(dur, 2.4));
    });

    if (confetti) {
      spawnConfetti(trayPos(teamIdx), 16, deckMeta(teamIdx).topY);
      later(() => spawnConfetti(trayPos(teamIdx), 12, deckMeta(teamIdx).topY), 480);
    }
    playSfx(bigSound ? 'invParty' : 'invCheer', rand(0.95, 1.12));
  }

  function triggerTeamSad(teamIdx, dur = 2.4, mixAngry = false) {
    const team = investors.filter(
      o => o.team === teamIdx && !o.poseCameo && o.state !== 'fight' && o.state !== 'tumble' && o.state !== 'defect'
    );
    team.forEach((inv, idx) => {
      inv.cheerTimer = 0;
      inv.cheerPeer = null;
      const angry = mixAngry && idx % 2 === 1;
      if (angry) {
        inv.angryTimer = Math.max(inv.angryTimer, dur);
        inv.mood = 'angry';
        if (Math.random() < 0.7) showBubble(inv, 'angry', dur);
      } else {
        inv.sadTimer = Math.max(inv.sadTimer, dur);
        inv.mood = 'sad';
        if (Math.random() < 0.75) showBubble(inv, 'sad', dur);
      }
    });
    if (team.length) playSfx('invGrumble', rand(0.88, 1.04));
  }

  // Poz kamerasi ve zafer kutlamasi: yatirimcilar tahta/denize isinlanmaz, kendi iskelelerinde temiz tepki verir
  function endPoseCameo() {}
  function startPoseCameo(player, mode, _camPos, { isBuyout = false } = {}) {
    if (!enabled || !player) return;
    const pi = player.id - 1;
    if (mode === 'cheer') {
      triggerTeamCheer(pi, {
        dur: isBuyout ? 2.6 : 2.0,
        bubble: isBuyout ? 'taunt' : 'cheer',
        styles: isBuyout ? ['taunt', 'flip', 'spin', 'hop'] : ['hop', 'spin', 'highfive'],
        confetti: isBuyout,
      });
    } else {
      triggerTeamSad(pi, 2.2, true);
    }
  }

  // Kazanan oyuncu (2v2'de kazanan takim) iskelelerinde zafer kutlamasi yapar
  function onVictory(winner) {
    cancelAllRaids();
    if (!enabled || !winner) return;
    const wi = winner.id - 1;
    for (let i = 0; i < players.length; i++) {
      if (isAlly(wi, i)) {
        triggerTeamCheer(i, {
          dur: 12.0, bubble: 'cheer', styles: ['flip', 'spin', 'hop', 'highfive'],
          confetti: true, bigSound: i === wi,
        });
        later(() => spawnConfetti(trayPos(i), 18, deckMeta(i).topY), 800);
      } else {
        triggerTeamSad(i, 6.0, false);
      }
    }
  }

  /* ---- Oyun olaylarini dinleme (core.js'e dokunmaz, yalnizca tepki) ---- */
  function onEvent(ev, meta = {}) {
    if (!enabled) return;
    const pi = ev.player.id - 1;
    const now = performance.now();

    // Zirve servet guncelle
    for (let i = 0; i < players.length; i++) {
      const w = getNetWorth(players[i]);
      if (w > peakWealth[i]) peakWealth[i] = w;
    }

    let pureLoss = 0;
    if (ev.type === 'RentPaid') {
      const ownerIdx = ev.tile?.owner ? ev.tile.owner - 1 : -1;
      pureLoss = Math.max(0, -(ev.amount || 0));
      if (ownerIdx >= 0 && !isAlly(ownerIdx, pi)) {
        addTension(pi, ownerIdx, pureLoss >= 150 ? 26 : 16);
        // Kira tahsil edenin taraftarlari "₺" balonlariyla sevinir; odeyenin taraftarlari bas egip uzulur
        triggerTeamCheer(ownerIdx, { dur: 2.5, bubble: 'money', styles: ['hop', 'spin', 'highfive', 'flip'] });
        triggerTeamSad(pi, 2.5, false);
      }
    } else if (ev.type === 'PropertyBought') {
      const victimIdx = meta.victim ? meta.victim.id - 1 : -1;
      if (victimIdx >= 0 && !isAlly(victimIdx, pi)) {
        // Zorla satin alma (buyout): daha buyuk kutlama + nispet dansi; rakip taraftarlari uzulur/sinirlenir
        addTension(pi, victimIdx, 36);
        triggerTeamCheer(pi, {
          dur: 3.4, bubble: 'taunt', styles: ['taunt', 'flip', 'spin', 'highfive'],
          confetti: true, tauntTeam: victimIdx, bigSound: true,
        });
        triggerTeamSad(victimIdx, 3.2, true);
      } else {
        // Normal mulk satin alma: ~2.5 sn ziplayip kollar havada tezahurat
        triggerTeamCheer(pi, { dur: 2.6, bubble: 'cheer', styles: ['hop', 'spin', 'flip', 'highfive'] });
      }
      if (meta.monopoly && ev.tile?.group) {
        const mKey = `${players[pi]?.team || pi}:${ev.tile.group}`;
        if (!knownMonopolies.has(mKey)) {
          knownMonopolies.add(mKey);
          for (let i = 0; i < players.length; i++) if (!isAlly(pi, i)) addTension(pi, i, 16);
          for (let i = 0; i < players.length; i++) {
            if (isAlly(pi, i)) {
              triggerTeamCheer(i, {
                dur: 3.8, bubble: 'cheer', styles: ['flip', 'spin', 'highfive', 'hop'],
                confetti: i === pi, bigSound: i === pi,
              });
            }
          }
        }
      }
    } else if (ev.type === 'Wonder' || ev.type === 'FestivalOrganized') {
      // Ulke tamamlama / festival: buyuk kutlama + konfeti
      const targets = ev.type === 'Wonder' ? players.map((_, i) => i).filter(i => isAlly(pi, i)) : [pi];
      targets.forEach((ti, k) => triggerTeamCheer(ti, {
        dur: 3.8, bubble: 'cheer', styles: ['flip', 'spin', 'highfive', 'hop'],
        confetti: k === 0, bigSound: k === 0,
      }));
    } else if (ev.type === 'TeammateVisit') {
      triggerTeamCheer(pi, { dur: 1.4, bubble: 'heart', styles: ['hop'] });
    } else if (ev.type === 'UpgradeBuilt') {
      triggerTeamCheer(pi, { dur: 2.3, bubble: 'cheer', styles: ['hop', 'spin', 'highfive'] });
    } else if (ev.type === 'TaxPaid') {
      pureLoss = Math.max(0, -(ev.amount || 0));
      triggerTeamSad(pi, 2.5, false);
    } else if (ev.type === 'Island') {
      triggerTeamSad(pi, 2.8, false);
    } else if (ev.type === 'ChanceCard') {
      if (ev.player.inIsland) {
        triggerTeamSad(pi, 2.8, false);
      } else if ((ev.amount || 0) < 0) {
        pureLoss = -ev.amount;
        triggerTeamSad(pi, 2.2, false);
      } else if ((ev.amount || 0) > 0) {
        triggerTeamCheer(pi, { dur: 2.0, bubble: 'money', styles: ['hop', 'spin'] });
      }
    } else if (ev.type === 'PassedStart' || ev.type === 'DoubleDice') {
      // Baslangictan gecme & cift zar: kisa ziplama
      triggerTeamCheer(pi, {
        dur: 1.5, bubble: ev.type === 'PassedStart' ? 'money' : 'cheer',
        styles: ['hop', 'spin'],
      });
    }

    // Buyuk kayip -> taraf degistirme kontrolu (tek seferde >=300 TL, kisa surede >=300 TL kayip, veya tepe servetinin >%40 kaybi)
    if (!players[pi].bankrupt && now > defectCd[pi]) {
      if (pureLoss > 0) {
        if (now > recentLoss[pi].until) recentLoss[pi].amt = 0;
        recentLoss[pi].amt += pureLoss;
        recentLoss[pi].until = now + 18000;
      }
      const curW = getNetWorth(players[pi]);
      const lostPeakRatio = peakWealth[pi] > 0 ? (peakWealth[pi] - curW) / peakWealth[pi] : 0;
      const hugeHit = pureLoss >= 300 || recentLoss[pi].amt >= 300 || lostPeakRatio > 0.40;
      if (hugeHit) {
        const teamCount = investors.filter(o => o.team === pi && o.state !== 'defect').length;
        if (teamCount > 0) {
          const howMany = (pureLoss >= 500 || lostPeakRatio > 0.55) && teamCount >= 2 ? 2 : 1;
          defectInvestors(pi, howMany);
          recentLoss[pi].amt = 0;
          defectCd[pi] = now + 12000;
          // Yeni zirveyi guncelle ki art arda bosuna tetiklenmesin
          if (lostPeakRatio > 0.40) peakWealth[pi] = Math.max(curW, peakWealth[pi] * 0.62);
        }
      }
    }
  }

  function onBankrupt(p) {
    const pi = p.id - 1;
    // Iflas eden oyuncuyu iceren aktif saldirilari iptal et
    for (const [rid, r] of activeRaids.entries()) {
      if (r.attackerIdx === pi || r.targetIdx === pi) {
        for (const o of [...r.attackers, ...r.defenders]) {
          if (o.raidId !== rid) continue;
          clearInvCarry(o);
          clearInvRaid(o);
          o.state = 'return';
          o.mood = 'calm';
          o.waypoints = buildPath(o.g.position, randomHomePoint(o.team));
        }
        activeRaids.delete(rid);
      }
    }
    updateDefendBar();
    // Iflas eden oyuncuya saldiranlari hemen eve geri cagir
    for (const inv of investors) {
      if ((inv.state === 'harass' || inv.state === 'fight') && inv.targetTeam === pi) {
        recallInvestor(inv, false);
      }
    }
    const active = players.map((pl, i) => ({ pl, i })).filter(x => x.i !== pi && !x.pl.bankrupt)
      .sort((a, b) => (isAlly(pi, b.i) ? 1 : 0) - (isAlly(pi, a.i) ? 1 : 0) || getNetWorth(b.pl) - getNetWorth(a.pl));
    if (!active.length) return;
    const mine = investors.filter(o => o.team === pi);
    if (!mine.length) return;
    mine.forEach((inv, idx) => {
      clearInvCarry(inv);
      clearInvRaid(inv);
      // Devam eden kavga/devrilme durumunu temizle
      inv.tumbleTimer = 0; inv.fightTimer = 0; inv.targetInv = null;
      inv.rig.rotation.set(0, 0, 0); inv.rig.position.y = 0;
      const target = active[idx % active.length].i;
      inv.oldTeam = inv.team;
      inv.team = target;
      inv.state = 'defect';
      inv.mood = 'defect';
      inv.targetTeam = target;
      inv.fromColor.copy(inv.bodyMat.color);
      const tc = teamColors[target].clone(); tc.offsetHSL(0, 0, inv.colorShade);
      inv.toColor.copy(tc);
      inv.colorBlend = 0;
      inv.waypoints = buildPath(inv.g.position, randomHomePoint(target));
      showBubble(inv, 'sad', 2.2);
    });
    const msg = `${iyelik(shortName(p))} tüm yatırımcıları diğer oyunculara dağıldı!`;
    log(`🔁 ${msg}`);
    showToast(msg);
  }

  /* ---- Tiklama & kucuk komut menusu ---- */
  let selected = null;
  let selectedDockPi = -1;
  let menuEl = null;

  function ensureMenu() {
    if (menuEl) return menuEl;
    menuEl = document.createElement('div');
    menuEl.id = 'inv-menu';
    menuEl.className = 'panel hidden';
    document.body.appendChild(menuEl);
    return menuEl;
  }

  function closeMenu() {
    if (selected) selected.ring.visible = false;
    selected = null;
    selectedDockPi = -1;
    if (menuEl) menuEl.classList.add('hidden');
  }

  function getLocalSeat() {
    if (getControlledSeat) return getControlledSeat();
    return players.findIndex(pl => !pl.isBot);
  }

  function canControl(inv) {
    if (!inv) return false;
    if (getControlledSeat) return inv.team === getControlledSeat();
    return isSpectate() || !players[inv.team].isBot;
  }

  function raidCheck(attIdx, tgtIdx) {
    if (canStartRaid) return canStartRaid(attIdx, tgtIdx);
    if (attIdx < 0 || tgtIdx < 0 || isAlly(attIdx, tgtIdx)) return { ok: false, reason: 'Takım arkadaşına saldırılamaz' };
    if (players[attIdx]?.bankrupt || players[tgtIdx]?.bankrupt) return { ok: false, reason: 'İflas etmiş oyuncu' };
    if ((players[tgtIdx]?.cash || 0) <= 0) return { ok: false, reason: 'Çalınacak nakit yok' };
    return { ok: true };
  }

  function renderMenu() {
    if (!selected && selectedDockPi < 0) return;
    const el = ensureMenu();
    const teamIdx = selected ? selected.team : selectedDockPi;
    const inv = selected;
    const p = players[teamIdx];
    if (!p) { closeMenu(); return; }
    const teamN = investors.filter(o => o.team === teamIdx).length;
    const moodLbl = inv ? (MOOD_TR[inv.mood] || 'Keyifli') : `${teamN} yatırımcı`;
    const controllable = inv ? canControl(inv) : (teamIdx === getLocalSeat());
    const localSeat = getLocalSeat();
    const others = players.map((pl, i) => ({ pl, i })).filter(x => !isAlly(x.i, teamIdx) && !x.pl.bankrupt);

    let bodyHtml = '';
    if (controllable) {
      const raidBtns = others.map(({ pl, i }) => {
        const chk = raidCheck(teamIdx, i);
        const dis = chk.ok ? '' : `disabled title="${chk.reason || ''}"`;
        return `<button class="im-btn im-raid" data-act="raid" data-a="${teamIdx}" data-t="${i}" ${dis}><i style="background:${pl.color}"></i>${shortName(pl)}</button>`;
      }).join('');
      const hint = others.map(({ i }) => raidCheck(teamIdx, i)).find(c => !c.ok)?.reason || 'Her geçen yatırımcı 1K ₺ çalar';
      bodyHtml = `
        <div class="im-sec">💰 Saldır / Para Çal (Ekip)</div>
        <div class="im-row">${raidBtns || '<span class="im-muted">Hedef yok</span>'}</div>
        <div class="im-hint">${hint}</div>
        <div class="im-foot">
          ${inv ? '<button class="im-act" data-act="recall">Geri çağır</button>' : ''}
          <button class="im-act ghost" data-act="close">Kapat</button>
        </div>`;
    } else {
      const refIdx = localSeat >= 0 ? localSeat : 0;
      const allyRef = isAlly(refIdx, teamIdx);
      const tVal = Math.round((tension[refIdx] && tension[refIdx][teamIdx]) || 0);
      const rel = allyRef ? 'Takım Arkadaşı · Dost' : (tVal >= 55 ? 'Kötü / Gergin' : tVal >= 30 ? 'Mesafeli' : 'Sakin');
      const chk = localSeat >= 0 && !allyRef ? raidCheck(localSeat, teamIdx) : { ok: false, reason: '' };
      const raidBtnHtml = (!allyRef && localSeat >= 0 && !players[localSeat]?.bankrupt)
        ? `<button class="im-btn im-raid full" data-act="raid" data-a="${localSeat}" data-t="${teamIdx}" ${chk.ok ? '' : `disabled title="${chk.reason || ''}"`}>💰 Saldır / Para Çal</button>
           <div class="im-hint">${chk.ok ? 'Ekibin saldırır · her geçen 1K ₺ çalar' : (chk.reason || '')}</div>`
        : '';
      bodyHtml = `
        <div class="im-info"><b>${belirtme(shortName(p))}</b> destekliyor${p.team ? ` (${p.team} Takımı)` : ''}</div>
        <div class="im-info">Durum: <b>${moodLbl}</b> · İlişki: <b>${rel}</b></div>
        ${raidBtnHtml}
        <div class="im-foot"><button class="im-act ghost" data-act="close">Tamam</button></div>`;
    }

    el.innerHTML = `
      <div class="im-head">
        <i class="im-dot" style="background:${p.color}"></i>
        <div><b>${inv ? `${iyelik(shortName(p))} Yatırımcısı` : `${iyelik(shortName(p))} İskelesi`}</b><span>${p.team ? `${p.team} Takımı · ` : ''}${moodLbl} · ${teamN} taraftar</span></div>
      </div>${bodyHtml}`;
    el.classList.remove('hidden');

    el.querySelectorAll('[data-act]').forEach(btn => {
      btn.onclick = ev => {
        ev.stopPropagation();
        if (btn.disabled) return;
        const act = btn.dataset.act;
        if (act === 'raid') {
          const att = +btn.dataset.a, tgt = +btn.dataset.t;
          if (onRaidStart) onRaidStart(att, tgt);
          else startRaidVisual({ attackerIdx: att, targetIdx: tgt });
          closeMenu();
          return;
        }
        if (onCommand && inv && (act === 'harass' || act === 'squad' || act === 'recall')) {
          onCommand(act, inv.id, act === 'recall' ? -1 : +btn.dataset.t);
          closeMenu();
          return;
        }
        if (act === 'recall' && inv) { recallInvestor(inv, true); closeMenu(); }
        else closeMenu();
      };
    });
    positionMenu();
  }

  function positionMenu() {
    if ((!selected && selectedDockPi < 0) || !menuEl || menuEl.classList.contains('hidden')) return;
    const v = selected ? selected.g.position.clone() : trayPos(selectedDockPi).clone();
    v.y += 0.9;
    v.project(camera);
    const sx = (v.x + 1) * 0.5 * innerWidth;
    const sy = (1 - v.y) * 0.5 * innerHeight;
    const w = menuEl.offsetWidth || 240, h = menuEl.offsetHeight || 168;
    const left = clamp(sx - w * 0.5, 14, innerWidth - w - 14);
    const top = clamp(sy - h - 18, 14, innerHeight - h - 14);
    menuEl.style.left = left + 'px';
    menuEl.style.top = top + 'px';
  }

  function getDockHitMeshes() {
    const out = [];
    for (let i = 0; i < trays.length; i++) {
      if (trays[i]?.deckHit && !players[i]?.bankrupt) out.push(trays[i].deckHit);
    }
    return out;
  }

  // Pointer tiklama algilama (OrbitControls suruklemesi tik sayilmaz; diger araclari ezmez)
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downPos = null;
  let cursorOwned = false;

  const onPointerMove = e => {
    if (disposed || !enabled || (isBlocked && isBlocked())) {
      if (cursorOwned) { renderer.domElement.style.cursor = ''; cursorOwned = false; }
      return;
    }
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const over = ray.intersectObjects(hitMeshes, false).length > 0
      || ray.intersectObjects(getDockHitMeshes(), false).length > 0;
    if (over) {
      renderer.domElement.style.cursor = 'pointer';
      cursorOwned = true;
    } else if (cursorOwned) {
      renderer.domElement.style.cursor = '';
      cursorOwned = false;
    }
  };

  const onPointerDown = e => {
    if (disposed || !enabled || e.button !== 0) return;
    downPos = { x: e.clientX, y: e.clientY, t: performance.now() };
  };

  const onPointerUp = e => {
    if (disposed || !enabled || !downPos || e.button !== 0) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    const dt = performance.now() - downPos.t;
    downPos = null;
    if (dist > 8 || dt > 1200) return; // kamera surukleme: tik sayma
    if (isBlocked && isBlocked()) return;

    const inv = pickAt(e.clientX, e.clientY);

    // Kendi iskelesine gelen aktif bir saldiri varsa saldirgana tiklamak dogrudan savunma domatesi atar!
    if (activeDefendRaidId) {
      const defRaid = activeRaids.get(activeDefendRaidId);
      if (defRaid && !defRaid.resolved && inv && inv.raidId === activeDefendRaidId && inv.team === defRaid.attackerIdx) {
        if (onRaidDefend) onRaidDefend(defRaid.id, inv.raidIdx);
        else triggerDefenseTomato(defRaid.id, inv.raidIdx);
        return;
      }
    }

    if (inv) {
      if (selected && selected !== inv) selected.ring.visible = false;
      selected = inv;
      selectedDockPi = -1;
      inv.ring.visible = true;
      showBubble(inv, canControl(inv) ? 'cheer' : 'taunt', 1.2);
      sfx('click');
      renderMenu();
      return;
    }

    // Iskele / para yigini tiklama kontrolu
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const dHits = ray.intersectObjects(getDockHitMeshes(), false);
    if (dHits.length) {
      const dpi = dHits[0].object.userData.dockPi;
      if (dpi != null && dpi >= 0 && !players[dpi]?.bankrupt) {
        if (selected) selected.ring.visible = false;
        selected = null;
        selectedDockPi = dpi;
        sfx('click');
        renderMenu();
        return;
      }
    }

    if (selected || selectedDockPi >= 0) closeMenu();
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  function pickAt(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(hitMeshes, false);
    if (hits.length) return hits[0].object.userData.investor;
    // Yakin ekran mesafesi yedegi (uzak izometrik kamerada bile cömert tiklama)
    let best = null, bestD = 26;
    for (const inv of investors) {
      if (!inv.g.visible) continue;
      tmpVec.copy(inv.g.position); tmpVec.y += 0.34;
      tmpVec.project(camera);
      if (tmpVec.z > 1) continue;
      const sx = r.left + (tmpVec.x + 1) * 0.5 * r.width;
      const sy = r.top + (1 - tmpVec.y) * 0.5 * r.height;
      const d = Math.hypot(clientX - sx, clientY - sy);
      if (d < bestD) { bestD = d; best = inv; }
    }
    return best;
  }

  const onKeyDown = e => { if (e.key === 'Escape' && selected) closeMenu(); };
  addEventListener('keydown', onKeyDown);

  function pickNextIdle(inv) {
    // Iskelesinden uzaktaysa once guvenle kendi iskelesine donsun
    if (!isOnDock(inv.team, inv.g.position.x, inv.g.position.z, 0.25)) {
      inv.state = 'return';
      inv.mood = 'calm';
      inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
      inv.stuckTimer = 0;
      return;
    }
    const r = Math.random();
    if (r < 0.28) {
      // Kendi iskelesinde kisa yuruyus
      inv.state = 'walk';
      inv.mood = 'happy';
      inv.waypoints = [randomHomePoint(inv.team)];
      inv.stuckTimer = 0;
      inv.stateTimer = rand(2.5, 4.8);
    } else if (r < 0.54) {
      // Parayi hayranlikla seyret
      inv.state = 'admire';
      inv.mood = 'happy';
      inv.stateTimer = rand(2.4, 4.6);
      if (Math.random() < 0.22) showBubble(inv, 'money', 1.5);
    } else if (r < 0.74) {
      // Ayni iskeledeki arkadasiyla sohbet
      const peers = investors.filter(o => o !== inv && o.team === inv.team && isOnDock(inv.team, o.g.position.x, o.g.position.z, 0.3) && (o.state === 'idle' || o.state === 'admire' || o.state === 'chat'));
      if (peers.length) {
        const peer = peers[Math.floor(Math.random() * peers.length)];
        inv.chatPeer = peer;
        inv.state = 'chat';
        inv.mood = 'happy';
        inv.stateTimer = rand(2.5, 4.5);
      } else {
        inv.state = 'idle'; inv.stateTimer = rand(1.8, 3.6);
      }
    } else if (r < 0.88) {
      // Sakin oturma
      inv.state = 'sit';
      inv.mood = 'sit';
      inv.stateTimer = rand(3.5, 6.2);
      if (Math.random() < 0.24) showBubble(inv, 'sleep', 1.8);
    } else {
      // Durup etrafa bakma
      inv.state = 'idle';
      inv.mood = 'calm';
      inv.stateTimer = rand(2.0, 3.8);
    }
  }

  /* ---- Fiziksel sinirlar: tahta ve para yigini disinda, kendi iskelesinde tut ---- */
  function pileRadii(pi) {
    const dm = deckMeta(pi);
    return dm.halfW > dm.halfD ? { rx: 1.48, rz: 0.60 } : { rx: 0.60, rz: 1.48 };
  }

  function enforceBounds(inv, dt) {
    const p = inv.g.position;
    const onMission = inv.state === 'harass' || inv.state === 'fight' || inv.state === 'return' || inv.state === 'defect'
      || inv.state === 'tumble' || inv.state === 'raid_charge' || inv.state === 'raid_clash'
      || inv.state === 'raid_grab' || inv.state === 'raid_carry' || inv.state === 'raid_wall';
    const nearPileOk = inv.state === 'tidy_fetch' || inv.state === 'tidy_carry' || inv.state === 'raid_grab' || inv.state === 'raid_carry';
    // Sakin durumdayken kendi iskelesinin kenarlarindan asla disari tasma
    if (!onMission && !players[inv.team]?.bankrupt) {
      const tp = trayPos(inv.team), dm = deckMeta(inv.team);
      p.x = clamp(p.x, tp.x - dm.halfW + 0.28, tp.x + dm.halfW - 0.28);
      p.z = clamp(p.z, tp.z - dm.halfD + 0.28, tp.z + dm.halfD - 0.28);
    }
    // Para yiginlarindan disari it (para toplayan / istifleyen / calan haric)
    if (!nearPileOk) {
      for (let i = 0; i < trays.length; i++) {
        const pw = pileWorldPos(i);
        const { rx, rz } = pileRadii(i);
        const dx = p.x - pw.x, dz = p.z - pw.z;
        const ex = dx / rx, ez = dz / rz;
        const d2 = ex * ex + ez * ez;
        if (d2 < 1.0) {
          const d = Math.sqrt(d2) || 0.01;
          p.x = pw.x + (ex / d) * rx * 1.04;
          p.z = pw.z + (ez / d) * rz * 1.04;
        }
      }
    }
    // Tahtanin icinden gecmesin
    if (Math.abs(p.x) < BOARD_EDGE && Math.abs(p.z) < BOARD_EDGE) {
      const penX = BOARD_EDGE - Math.abs(p.x);
      const penZ = BOARD_EDGE - Math.abs(p.z);
      if (penX < penZ) p.x = (Math.sign(p.x) || 1) * (BOARD_EDGE + 0.06);
      else p.z = (Math.sign(p.z) || 1) * (BOARD_EDGE + 0.06);
    }
    // Dunya siniri (4 kenar koridoru ±14.6)
    p.x = clamp(p.x, -14.6, 14.6);
    p.z = clamp(p.z, -14.6, 14.6);
    // Zemin/iskele yuksekligine yumusak otur
    const targetY = surfaceYAt(p.x, p.z);
    p.y = lerp(p.y, targetY, clamp(dt * 14, 0, 1));
  }

  function applySeparation(dt) {
    const minDist = 0.56;
    for (let i = 0; i < investors.length; i++) {
      const a = investors[i];
      for (let j = i + 1; j < investors.length; j++) {
        const b = investors[j];
        const dx = a.g.position.x - b.g.position.x;
        const dz = a.g.position.z - b.g.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 0.5 * Math.min(1, dt * 10);
          const nx = dx / d, nz = dz / d;
          a.g.position.x += nx * push; a.g.position.z += nz * push;
          b.g.position.x -= nx * push; b.g.position.z -= nz * push;
        }
      }
    }
  }

  /* ---- Ana guncelleme dongusu ---- */
  const tmpVec = new THREE.Vector3();
  const segAB = new THREE.Vector3();
  const segAP = new THREE.Vector3();

  function update(rawDt, camState = {}) {
    if (disposed || !enabled) return;
    const dt = Math.min(rawDt, 0.06) * clamp(spd, 1, 2.8);
    const now = performance.now() * 0.001;

    // 1) Husumet yavasca duser (kendiliginden kargaşa / rastgele gezinme yok: sade ve okunur davranis)
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        tension[i][j] = tension[j][i] = Math.max(0, tension[i][j] - 0.9 * dt);
      }
    }

    // 1b) Aktif para calma saldirilarini yonet (zaman asimi ve savunmaci temizligi)
    for (const [rid, raid] of activeRaids.entries()) {
      raid.timer += dt;
      if (raid.resolved) raid.resolveAge += dt;
      const attackersActive = raid.attackers.some(
        a => a.raidId === rid && (a.state === 'raid_charge' || a.state === 'raid_clash' || a.state === 'raid_grab' || a.state === 'tumble')
      );
      if ((raid.resolved && (!attackersActive || raid.resolveAge > 5.0)) || raid.timer > 14.0) {
        releaseDefendersOf(raid);
        if (!attackersActive || raid.timer > 14.0) {
          for (const a of raid.attackers) {
            if (a.raidId === rid && a.state !== 'raid_carry') {
              clearInvCarry(a);
              clearInvRaid(a);
              a.state = 'return';
              a.mood = 'calm';
              a.waypoints = buildPath(a.g.position, randomHomePoint(a.team));
            }
          }
          activeRaids.delete(rid);
          updateDefendBar();
        }
      }
    }

    // 1c) Dagilmis paralar varsa kendi iskelesindeki bosta yatirimcilari duzenlemeye gonder (en fazla 3 kisi/iskele)
    if (moneySys) {
      for (let pi = 0; pi < players.length; pi++) {
        if (players[pi]?.bankrupt) continue;
        if (moneySys.countLoose(pi) <= 0) continue;
        // Bu iskelede aktif saldiri altindaysa once savunma
        let underRaid = false;
        for (const r of activeRaids.values()) if (r.targetIdx === pi && !r.resolved) { underRaid = true; break; }
        if (underRaid) continue;
        let tidiers = 0;
        for (const o of investors) {
          if (o.team === pi && (o.state === 'tidy_fetch' || o.state === 'tidy_carry')) tidiers++;
        }
        if (tidiers >= 3) continue;
        for (const inv of investors) {
          if (tidiers >= 3) break;
          if (inv.team !== pi || inv.raidId || inv.carryPiece) continue;
          if (inv.state !== 'idle' && inv.state !== 'admire' && inv.state !== 'walk' && inv.state !== 'sit') continue;
          if (!isOnDock(pi, inv.g.position.x, inv.g.position.z, 0.35)) continue;
          const pc = moneySys.claimLoosePiece(pi, inv.id);
          if (!pc) break;
          inv.carryPiece = pc;
          inv.state = 'tidy_fetch';
          inv.mood = 'tidy';
          inv.tidyDest = pc.pos.clone();
          inv.stateTimer = 4.5;
          inv.waypoints = [];
          inv.stuckTimer = 0;
          tidiers++;
        }
      }
    }

    // 2) Her yatirimciyi guncelle
    for (const inv of investors) {
      let moving = false, runSpeed = 1.45;
      let faceExpr = 'happy';

      // Zamanlayicilar
      if (inv.bubbleTimer > 0) {
        inv.bubbleTimer -= dt;
        if (inv.bubbleTimer <= 0) inv.bubble.visible = false;
      }
      if (inv.cheerDelay > 0) inv.cheerDelay = Math.max(0, inv.cheerDelay - dt);
      else if (inv.cheerTimer > 0) {
        inv.cheerTimer -= dt;
        inv.cheerPhase += dt;
        if (inv.cheerTimer <= 0) { inv.cheerPeer = null; inv.tauntYaw = null; }
      }
      if (inv.angryTimer > 0) inv.angryTimer -= dt;
      if (inv.sadTimer > 0) inv.sadTimer -= dt;
      if (inv.throwAnim > 0) inv.throwAnim = Math.max(0, inv.throwAnim - dt);

      // Goz kirpma
      inv.blinkTimer -= dt;
      if (inv.blinkTimer <= 0) {
        inv.blinkDur = 0.14;
        inv.blinkTimer = rand(2.2, 5.2);
      }
      if (inv.blinkDur > 0) {
        inv.blinkDur = Math.max(0, inv.blinkDur - dt);
        const k = Math.sin((inv.blinkDur / 0.14) * Math.PI);
        for (const ld of inv.lids) { ld.visible = k > 0.05; ld.scale.y = Math.max(0.05, k * 1.15); }
      } else {
        for (const ld of inv.lids) ld.visible = false;
      }

      // Yolda renk degisimi (taraf degistirme)
      if (inv.colorBlend < 1) {
        inv.colorBlend = Math.min(1, inv.colorBlend + dt * 0.38);
        inv.bodyMat.color.lerpColors(inv.fromColor, inv.toColor, inv.colorBlend);
        inv.limbMat.color.copy(inv.bodyMat.color).multiplyScalar(0.92);
      }

      // Durum makinesi
      if (inv.poseCameo || inv.victoryTarget) {
        const tgt = inv.poseCameo || inv.victoryTarget;
        inv.g.position.y = tgt.y;
        const dx = tgt.target.x - inv.g.position.x, dz = tgt.target.z - inv.g.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.08 && !tgt.arrived) {
          moving = true; runSpeed = 3.2;
          const step = Math.min(d, runSpeed * dt);
          inv.g.position.x += (dx / d) * step;
          inv.g.position.z += (dz / d) * step;
          inv.g.rotation.y = lerpAngle(inv.g.rotation.y, Math.atan2(dx, dz), dt * 12);
        } else {
          tgt.arrived = true;
          inv.g.position.x = tgt.target.x; inv.g.position.z = tgt.target.z;
          inv.g.rotation.y = lerpAngle(inv.g.rotation.y, tgt.yaw, dt * 8);
        }
      } else if (inv.state === 'tumble') {
        inv.tumbleTimer -= dt;
        faceExpr = 'dizzy';
        const k = clamp(inv.tumbleTimer / 1.35, 0, 1);
        if (k > 0.45) {
          // Yuvarlanma + geri sekme
          inv.g.position.addScaledVector(inv.tumbleDir, dt * 1.6 * k);
          inv.rig.rotation.z = (1 - k) * Math.PI * 2.2;
          inv.rig.rotation.x = Math.sin(k * Math.PI) * 1.25;
          inv.rig.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.14;
        } else {
          // Yerden dogrulma
          const up = k / 0.45;
          inv.rig.rotation.z = up * 1.3;
          inv.rig.rotation.x = up * 0.7;
          inv.rig.position.y = Math.sin((1 - up) * Math.PI) * 0.09;
        }
        if (inv.tumbleTimer <= 0) {
          inv.rig.rotation.set(0, 0, 0);
          inv.rig.position.y = 0;
          const myRaid = inv.raidId ? activeRaids.get(inv.raidId) : null;
          if (myRaid) {
            if (inv.team === myRaid.targetIdx) {
              // Savunmaci hemen kalkip duvara geri gecer
              inv.state = 'raid_wall';
              inv.mood = 'defend';
              inv.waypoints = inv.wallPos ? [inv.wallPos.clone()] : [];
            } else if (inv.tumbleReturnAfter || inv.raidOutcome === 'blocked') {
              clearInvRaid(inv);
              inv.state = 'return'; inv.mood = 'calm';
              inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
            } else if (inv.raidOutcome === 'steal') {
              inv.state = 'raid_grab'; inv.mood = 'raid';
              inv.waypoints = [dockPt(myRaid.targetIdx, rand(-0.75, 0.75), -0.52, 0)];
              inv.fightTimer = 2.0;
            } else {
              inv.state = 'raid_clash'; inv.mood = 'raid';
            }
          } else if (inv.fightTimer > 1.5 && inv.targetTeam >= 0) {
            inv.state = 'fight'; inv.mood = 'fight';
          } else {
            clearInvRaid(inv);
            inv.state = 'return'; inv.mood = 'calm';
            inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
          }
        }
      } else if (inv.state === 'tidy_fetch') {
        inv.stateTimer -= dt;
        const pc = inv.carryPiece;
        if (!pc || !moneySys || inv.stateTimer <= 0) {
          clearInvCarry(inv);
          inv.state = 'idle'; inv.mood = 'calm'; inv.stateTimer = rand(0.6, 1.4);
        } else {
          const dx = pc.pos.x - inv.g.position.x, dz = pc.pos.z - inv.g.position.z;
          const d = Math.hypot(dx, dz);
          if (d <= 0.48) {
            inv.state = 'tidy_carry';
            inv.mood = 'tidy';
            const st = moneySys.getStackTarget(pc);
            inv.tidyDest = st ? st.pos.clone() : pc.pos.clone();
            inv.stateTimer = 4.2;
          } else {
            moving = true; runSpeed = 2.15;
            const step = Math.min(d, runSpeed * dt);
            inv.g.position.x += (dx / d) * step;
            inv.g.position.z += (dz / d) * step;
            inv.g.rotation.y = lerpAngle(inv.g.rotation.y, Math.atan2(dx, dz), dt * 11);
          }
        }
      } else if (inv.state === 'tidy_carry') {
        inv.stateTimer -= dt;
        const pc = inv.carryPiece;
        const dest = inv.tidyDest;
        if (!pc || !dest || !moneySys) {
          clearInvCarry(inv);
          inv.state = 'idle'; inv.mood = 'calm'; inv.stateTimer = rand(0.5, 1.2);
        } else {
          const dx = dest.x - inv.g.position.x, dz = dest.z - inv.g.position.z;
          const d = Math.hypot(dx, dz);
          if (d <= 0.42 || inv.stateTimer <= 0) {
            moneySys.placeOnStack(pc);
            inv.carryPiece = null;
            inv.tidyDest = null;
            inv.state = 'idle';
            inv.mood = 'happy';
            inv.cheerTimer = Math.max(inv.cheerTimer, 0.55);
            inv.cheerStyle = 'hop';
            inv.stateTimer = rand(0.35, 0.9);
          } else {
            moving = true; runSpeed = 1.95;
            const step = Math.min(d, runSpeed * dt);
            inv.g.position.x += (dx / d) * step;
            inv.g.position.z += (dz / d) * step;
            inv.g.rotation.y = lerpAngle(inv.g.rotation.y, Math.atan2(dx, dz), dt * 10);
            // Parayi onunde tasir
            const yaw = inv.g.rotation.y;
            tmpVec.set(
              inv.g.position.x + Math.sin(yaw) * 0.25,
              inv.g.position.y + 0.30,
              inv.g.position.z + Math.cos(yaw) * 0.25
            );
            moneySys.setCarriedPos(pc, tmpVec, yaw);
          }
        }
      } else if (inv.state === 'raid_charge') {
        const raid = inv.raidId ? activeRaids.get(inv.raidId) : null;
        if (!raid) {
          clearInvRaid(inv);
          inv.state = 'return'; inv.mood = 'calm';
          inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
        } else {
          moving = true; runSpeed = 7.8;
          faceExpr = 'angry';
          const arrived = stepWaypoints(inv, runSpeed, dt);
          const dTgt = inv.g.position.distanceTo(trayPos(raid.targetIdx));
          if (arrived || dTgt < 2.65) {
            inv.waypoints = [];
            inv.state = 'raid_clash';
            inv.mood = 'raid';
            inv.throwCd = rand(0.18, 0.55);
          }
        }
      } else if (inv.state === 'raid_clash') {
        const raid = inv.raidId ? activeRaids.get(inv.raidId) : null;
        if (!raid) {
          clearInvRaid(inv);
          inv.state = 'return'; inv.mood = 'calm';
          inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
        } else {
          faceExpr = inv.throwAnim > 0 ? 'shout' : 'angry';
          const tgtP = trayPos(raid.targetIdx);
          // Sonuc belliyse hemen gec veya geri don
          if (raid.resolved) {
            if (inv.raidOutcome === 'steal') {
              inv.state = 'raid_grab';
              inv.mood = 'raid';
              inv.waypoints = [dockPt(raid.targetIdx, rand(-0.75, 0.75), -0.52, 0)];
              inv.fightTimer = 2.0;
            } else {
              knockDown(inv, tgtP, 'tomato', true);
            }
          } else {
            // Canli duvara dogru yuklen, domates at, omuz atip savunmaciyi devirmeye calis
            const nearDef = raid.defenders
              .filter(d => d.state === 'raid_wall')
              .sort((a, b) => a.g.position.distanceTo(inv.g.position) - b.g.position.distanceTo(inv.g.position))[0] || null;
            const aimPos = nearDef ? nearDef.g.position : tgtP;
            const dx = aimPos.x - inv.g.position.x, dz = aimPos.z - inv.g.position.z;
            const d = Math.hypot(dx, dz);
            inv.g.rotation.y = lerpAngle(inv.g.rotation.y, Math.atan2(dx, dz), dt * 10);

            if (d > 0.72) {
              moving = true; runSpeed = 2.75;
              inv.g.position.x += (dx / d) * runSpeed * dt;
              inv.g.position.z += (dz / d) * runSpeed * dt;
            } else if (nearDef && Math.random() < dt * 2.2) {
              // Duvara carpisma! Toz bulutu + savunmaciyi devirme denemesi
              spawnDust(inv.g.position.clone().lerp(nearDef.g.position, 0.5), 4);
              if (Math.random() < 0.52) {
                knockDown(nearDef, inv.g.position, null, false);
              }
            }
            // Saldirgan da domates atar!
            inv.throwCd -= dt;
            if (inv.throwCd <= 0 && nearDef && d > 0.9 && d < 5.5) {
              inv.throwCd = rand(0.95, 1.75);
              throwFruit(inv, nearDef, 'tomato');
              showBubble(inv, 'taunt', 0.9);
            }
          }
        }
      } else if (inv.state === 'raid_grab') {
        const raid = inv.raidId ? activeRaids.get(inv.raidId) : null;
        const tgtIdx = raid ? raid.targetIdx : inv.targetTeam;
        inv.fightTimer -= dt;
        faceExpr = 'angry';
        moving = true; runSpeed = 5.2;
        const pw = pileWorldPos(tgtIdx);
        const dx = pw.x - inv.g.position.x, dz = pw.z - inv.g.position.z;
        const d = Math.hypot(dx, dz);
        if (d <= 0.85 || inv.fightTimer <= 0) {
          // 1K parayi kapip sirtina at!
          if (moneySys) {
            inv.carryPiece = moneySys.grabForRaid(tgtIdx, inv.id, inv.g.position);
          }
          inv.state = 'raid_carry';
          inv.mood = 'happy';
          inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
          inv.stuckTimer = 0;
          showBubble(inv, 'money', 2.4);
          playSfx('invCheer', rand(1.02, 1.18));
        } else {
          const step = Math.min(d, runSpeed * dt);
          inv.g.position.x += (dx / d) * step;
          inv.g.position.z += (dz / d) * step;
          inv.g.rotation.y = lerpAngle(inv.g.rotation.y, Math.atan2(dx, dz), dt * 12);
        }
      } else if (inv.state === 'raid_carry') {
        moving = true; runSpeed = 5.4;
        faceExpr = 'happy';
        const arrived = stepWaypoints(inv, runSpeed, dt);
        if (inv.carryPiece && moneySys) {
          // Calinan para sirtinda gorunur bicimde tasinir!
          const yaw = inv.g.rotation.y;
          tmpVec.set(
            inv.g.position.x - Math.sin(yaw) * 0.22,
            inv.g.position.y + 0.42 + Math.abs(Math.sin(inv.walkPhase)) * 0.06,
            inv.g.position.z - Math.cos(yaw) * 0.22
          );
          moneySys.setCarriedPos(inv.carryPiece, tmpVec, yaw);
        }
        if (arrived || isOnDock(inv.team, inv.g.position.x, inv.g.position.z, 0.1)) {
          if (inv.carryPiece && moneySys) {
            moneySys.dropRaidedPiece(inv.carryPiece, inv.team);
            inv.carryPiece = null;
          }
          clearInvRaid(inv);
          inv.state = 'idle';
          inv.mood = 'happy';
          inv.cheerTimer = 1.6;
          inv.cheerStyle = 'hop';
          inv.stateTimer = rand(1.2, 2.2);
          showBubble(inv, 'cheer', 1.6);
        }
      } else if (inv.state === 'raid_wall') {
        const raid = inv.raidId ? activeRaids.get(inv.raidId) : null;
        if (!raid) {
          clearInvRaid(inv);
          inv.state = 'return'; inv.mood = 'calm';
          inv.waypoints = [randomHomePoint(inv.team)];
        } else {
          faceExpr = inv.throwAnim > 0 ? 'shout' : 'angry';
          if (inv.wallPos) {
            const dx = inv.wallPos.x - inv.g.position.x, dz = inv.wallPos.z - inv.g.position.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.16) {
              moving = true; runSpeed = 3.35;
              const step = Math.min(d, runSpeed * dt);
              inv.g.position.x += (dx / d) * step;
              inv.g.position.z += (dz / d) * step;
              inv.g.rotation.y = lerpAngle(inv.g.rotation.y, Math.atan2(dx, dz), dt * 12);
            }
          }
          // En yakin gelen saldirgana yonel ve domates at!
          const nearAtt = raid.attackers
            .filter(a => a.state === 'raid_charge' || a.state === 'raid_clash' || a.state === 'raid_grab')
            .sort((a, b) => a.g.position.distanceTo(inv.g.position) - b.g.position.distanceTo(inv.g.position))[0] || null;
          if (nearAtt) {
            const dist = inv.g.position.distanceTo(nearAtt.g.position);
            if (!moving) {
              const yaw = Math.atan2(nearAtt.g.position.x - inv.g.position.x, nearAtt.g.position.z - inv.g.position.z);
              inv.g.rotation.y = lerpAngle(inv.g.rotation.y, yaw, dt * 10);
            }
            inv.throwCd -= dt;
            if (inv.throwCd <= 0 && dist < 6.4) {
              inv.throwCd = rand(0.65, 1.35);
              throwFruit(inv, nearAtt, 'tomato');
            }
          }
        }
      } else if (inv.state === 'harass' || inv.state === 'fight') {
        inv.fightTimer -= dt;
        faceExpr = inv.throwAnim > 0 ? 'shout' : 'angry';
        inv.mood = inv.state === 'fight' ? 'fight' : 'harass';

        if (inv.waypoints.length) {
          // Hedefe kos
          moving = true; runSpeed = 3.1;
          stepWaypoints(inv, runSpeed, dt);
        } else {
          // Hedefin para yiginina vardi -> savunmaci bul / laf at / kavga et / meyve at
          let enemy = inv.targetInv;
          if (!enemy || isAlly(enemy.team, inv.team) || enemy.state === 'defect' || enemy.g.position.distanceTo(inv.g.position) > 6.5) {
            enemy = investors
              .filter(o => !isAlly(o.team, inv.team) && o.state !== 'defect' && o.g.position.distanceTo(inv.g.position) < 6.0)
              .sort((a, b) => a.g.position.distanceTo(inv.g.position) - b.g.position.distanceTo(inv.g.position))[0] || null;
            inv.targetInv = enemy;
          }

          if (enemy) {
            inv.state = 'fight';
            // Savunmaciyi da tetikle!
            if (enemy.state !== 'fight' && enemy.state !== 'tumble' && enemy.state !== 'defect' && enemy.state !== 'harass') {
              enemy.state = 'fight';
              enemy.mood = 'fight';
              enemy.targetInv = inv;
              enemy.targetTeam = inv.team;
              enemy.fightTimer = rand(5.5, 9.0);
              enemy.throwCd = rand(0.6, 1.5);
              enemy.waypoints = [];
              showBubble(enemy, 'angry', 1.8);
            }

            const d = inv.g.position.distanceTo(enemy.g.position);
            inv.g.rotation.y = Math.atan2(enemy.g.position.x - inv.g.position.x, enemy.g.position.z - inv.g.position.z);

            if (d > 2.3) {
              // Yaklas
              moving = true; runSpeed = 2.6;
              tmpVec.subVectors(enemy.g.position, inv.g.position).setY(0).normalize();
              inv.g.position.addScaledVector(tmpVec, runSpeed * dt);
            } else if (d < 0.95 && Math.random() < dt * 1.4) {
              // Yakin itisme + toz bulutu
              spawnDust(inv.g.position.clone().lerp(enemy.g.position, 0.5), 3);
              if (Math.random() < 0.35 && enemy.state !== 'tumble') {
                knockDown(enemy, inv.g.position, null);
              }
            }

            // Meyve atma!
            inv.throwCd -= dt;
            if (inv.throwCd <= 0 && d > 0.75 && d < 5.5 && enemy.state !== 'tumble') {
              inv.throwCd = rand(1.3, 2.5);
              throwFruit(inv, enemy);
              showBubble(inv, 'taunt', 1.1);
            }
          } else {
            // Savunmaci yoksa hedefin para yiginina bakip laf at / zipla
            const tp = trayPos(inv.targetTeam >= 0 ? inv.targetTeam : inv.team);
            inv.g.rotation.y = Math.atan2(tp.x - inv.g.position.x, tp.z - inv.g.position.z);
          }
        }

        // Yorulup sakinlesme ve eve donus
        if (inv.fightTimer <= 0) {
          inv.state = 'return';
          inv.mood = 'calm';
          inv.targetInv = null;
          inv.targetTeam = -1;
          inv.waypoints = buildPath(inv.g.position, randomHomePoint(inv.team));
          if (Math.random() < 0.45) showBubble(inv, 'sleep', 1.5);
        }
      } else if (inv.state === 'return' || inv.state === 'defect') {
        moving = true;
        runSpeed = inv.state === 'defect' ? 2.15 : 2.25;
        faceExpr = inv.state === 'defect' ? 'sad' : 'neutral';
        if (stepWaypoints(inv, runSpeed, dt)) {
          inv.state = 'idle';
          inv.mood = 'happy';
          inv.stateTimer = rand(1.2, 2.6);
          if (inv.colorBlend < 1) {
            inv.colorBlend = 1;
            inv.bodyMat.color.copy(inv.toColor);
            inv.limbMat.color.copy(inv.toColor).multiplyScalar(0.92);
          }
        }
      } else if (inv.state === 'walk') {
        moving = true;
        runSpeed = 1.45;
        inv.stateTimer -= dt;
        if (stepWaypoints(inv, runSpeed, dt) || inv.stateTimer <= 0) {
          if (inv.chatPeer && inv.g.position.distanceTo(inv.chatPeer.g.position) < 2.2) {
            inv.state = 'sit'; inv.mood = 'sit'; inv.stateTimer = rand(4.0, 6.5);
          } else {
            pickNextIdle(inv);
          }
        }
      } else {
        // idle | admire | chat | sit
        inv.stateTimer -= dt;
        if (inv.state === 'admire') {
          const tp = trayPos(inv.team);
          const want = Math.atan2(tp.x - inv.g.position.x, tp.z - inv.g.position.z);
          inv.g.rotation.y = lerpAngle(inv.g.rotation.y, want, dt * 4);
        } else if (inv.state === 'chat' && inv.chatPeer) {
          const want = Math.atan2(inv.chatPeer.g.position.x - inv.g.position.x, inv.chatPeer.g.position.z - inv.g.position.z);
          inv.g.rotation.y = lerpAngle(inv.g.rotation.y, want, dt * 4);
        } else if (inv.state === 'sit' && inv.chatPeer) {
          const want = Math.atan2(inv.chatPeer.g.position.x - inv.g.position.x, inv.chatPeer.g.position.z - inv.g.position.z);
          inv.g.rotation.y = lerpAngle(inv.g.rotation.y, want, dt * 3);
        }
        if (inv.stateTimer <= 0) {
          inv.chatPeer = null;
          pickNextIdle(inv);
        }
      }

      // Oyun olay tepkisi yuzu ezer
      if (inv.angryTimer > 0 && inv.state !== 'tumble') faceExpr = 'angry';
      else if (inv.sadTimer > 0 && inv.state !== 'tumble') faceExpr = 'sad';
      else if (inv.cheerTimer > 0 && inv.state !== 'tumble') faceExpr = 'happy';

      applyFace(inv, faceExpr);

      // Prosedurel govde/kol/bacak animasyonu (tumble haric)
      if (inv.state !== 'tumble') {
        inv.rig.rotation.x = 0;
        inv.rig.rotation.y = lerp(inv.rig.rotation.y, 0, dt * 10);
        if (moving) {
          const freq = runSpeed > 2.4 ? 13.5 : 8.5;
          inv.walkPhase += dt * freq;
          const s = Math.sin(inv.walkPhase);
          inv.rig.rotation.z = s * 0.16; // paytak sallanma
          inv.rig.position.y = Math.abs(s) * (runSpeed > 2.4 ? 0.095 : 0.055); // tatli ziplama
          inv.legL.rotation.x = s * 0.65;
          inv.legR.rotation.x = -s * 0.65;
          if (inv.state === 'tidy_carry') {
            // Para destesini onde tutma durusu
            inv.armL.rotation.x = -1.05;
            inv.armR.rotation.x = -1.05;
            inv.armL.rotation.z = -0.14;
            inv.armR.rotation.z = 0.14;
          } else if (inv.state === 'raid_carry') {
            // Calinan parayi sirtinda hizla kacirma durusu
            inv.rig.rotation.x = 0.18;
            inv.armL.rotation.x = -0.45 + s * 0.45;
            inv.armR.rotation.x = -0.45 - s * 0.45;
            inv.armL.rotation.z = -0.32;
            inv.armR.rotation.z = 0.32;
          } else {
            inv.armL.rotation.x = -s * 0.60;
            inv.armR.rotation.x = s * 0.60;
            inv.armL.rotation.z = -0.28;
            inv.armR.rotation.z = 0.28;
          }
        } else if (inv.state === 'sit' && !inv.poseCameo && !inv.victoryTarget) {
          inv.rig.position.y = lerp(inv.rig.position.y, -0.075, dt * 6);
          inv.rig.rotation.z = Math.sin(now * 1.4 + inv.id) * 0.04;
          inv.legL.rotation.x = lerp(inv.legL.rotation.x, -1.35, dt * 7);
          inv.legR.rotation.x = lerp(inv.legR.rotation.x, -1.35, dt * 7);
          inv.armL.rotation.x = lerp(inv.armL.rotation.x, -0.3, dt * 5);
          inv.armR.rotation.x = lerp(inv.armR.rotation.x, -0.3, dt * 5);
          inv.armL.rotation.z = -0.22; inv.armR.rotation.z = 0.22;
        } else {
          // Durma, cesitli kutlama, sinirlenme, bas egip uzulme, sohbet, canli duvar
          const isCheer = (inv.cheerTimer > 0 && inv.cheerDelay <= 0) || (inv.state === 'admire' && Math.sin(now * 2 + inv.id) > 0.72);
          const isWall = inv.state === 'raid_wall';
          const isAngry = inv.angryTimer > 0 || inv.state === 'fight' || inv.state === 'harass' || inv.state === 'raid_clash';
          const isSad = inv.sadTimer > 0;

          inv.legL.rotation.x = lerp(inv.legL.rotation.x, 0, dt * 8);
          inv.legR.rotation.x = lerp(inv.legR.rotation.x, 0, dt * 8);

          if (isCheer) {
            const st = inv.cheerTimer > 0 ? inv.cheerStyle : 'hop';
            const ph = inv.cheerPhase;
            if (st === 'flip') {
              // Havada takla!
              const cyc = (ph * 0.95) % 1.35;
              if (cyc < 0.72) {
                const u = cyc / 0.72;
                inv.rig.position.y = Math.sin(u * Math.PI) * 0.42;
                inv.rig.rotation.x = -u * Math.PI * 2;
                inv.rig.rotation.z = 0;
                inv.armL.rotation.z = -2.25; inv.armR.rotation.z = 2.25;
                inv.armL.rotation.x = 0; inv.armR.rotation.x = 0;
              } else {
                const u = (cyc - 0.72) / 0.63;
                inv.rig.position.y = Math.abs(Math.sin(u * Math.PI)) * 0.11;
                inv.rig.rotation.z = Math.sin(u * Math.PI * 2) * 0.10;
                inv.armL.rotation.z = -2.45; inv.armR.rotation.z = 2.45;
              }
            } else if (st === 'spin') {
              // Neseli donme + ziplama
              inv.rig.rotation.y = (ph * 7.2) % (Math.PI * 2);
              inv.rig.position.y = Math.abs(Math.sin(ph * 7.0)) * 0.18;
              inv.rig.rotation.z = Math.sin(ph * 7.0) * 0.10;
              inv.armL.rotation.z = -2.1; inv.armR.rotation.z = 2.1;
              inv.armL.rotation.x = -0.2; inv.armR.rotation.x = -0.2;
            } else if (st === 'highfive' && inv.cheerPeer) {
              // Arkadasina donup beslik cakma!
              const want = Math.atan2(inv.cheerPeer.g.position.x - inv.g.position.x, inv.cheerPeer.g.position.z - inv.g.position.z);
              inv.g.rotation.y = lerpAngle(inv.g.rotation.y, want, dt * 8);
              const clap = Math.max(0, Math.sin(ph * 6.5));
              inv.rig.position.y = clap * 0.18;
              inv.rig.rotation.x = clap * 0.16;
              inv.rig.rotation.z = 0;
              inv.armR.rotation.z = 1.9 + clap * 0.7;
              inv.armR.rotation.x = -1.6 - clap * 0.7;
              inv.armL.rotation.z = -0.6; inv.armL.rotation.x = 0;
            } else if (st === 'taunt') {
              // Rakibe nispet dansi!
              if (inv.tauntYaw !== null) inv.g.rotation.y = lerpAngle(inv.g.rotation.y, inv.tauntYaw, dt * 7);
              const w = Math.sin(ph * 13.5);
              inv.rig.position.y = Math.abs(w) * 0.14;
              inv.rig.rotation.z = w * 0.24;
              inv.armL.rotation.z = -1.9 + w * 0.75;
              inv.armR.rotation.z = 1.9 + w * 0.75;
              inv.armL.rotation.x = -0.35; inv.armR.rotation.x = -0.35;
              inv.mouthArc.visible = false; inv.mouthOpen.visible = true;
            } else {
              // Yuksek ziplama + kollar havada tezahurat
              const hop = Math.abs(Math.sin(now * 9.0 + inv.id * 1.7));
              inv.rig.position.y = hop * 0.18;
              inv.rig.rotation.z = Math.sin(now * 9.0 + inv.id * 1.7) * 0.11;
              inv.armL.rotation.z = -2.45 + Math.sin(now * 12 + inv.id) * 0.30;
              inv.armR.rotation.z = 2.45 - Math.sin(now * 12 + inv.id) * 0.30;
              inv.armL.rotation.x = 0; inv.armR.rotation.x = 0;
            }
          } else if (isWall) {
            // Canli savunma duvari durusu: kollar acik, hafif comelmis ve hazir
            inv.rig.position.y = -0.02 + Math.abs(Math.sin(now * 6 + inv.id)) * 0.025;
            inv.rig.rotation.z = Math.sin(now * 5 + inv.id) * 0.05;
            inv.armL.rotation.z = -1.25; inv.armR.rotation.z = 1.25;
            inv.armL.rotation.x = -0.35; inv.armR.rotation.x = -0.35;
          } else if (isAngry) {
            // Titreme + ofkeli ziplayis
            inv.rig.position.y = Math.abs(Math.sin(now * 12 + inv.id)) * 0.06;
            inv.rig.rotation.z = Math.sin(now * 34 + inv.id * 3) * 0.08;
            inv.armL.rotation.z = -0.95; inv.armR.rotation.z = 0.95;
            inv.armL.rotation.x = Math.sin(now * 16 + inv.id) * 0.55 - 0.5;
            inv.armR.rotation.x = -Math.sin(now * 16 + inv.id) * 0.55 - 0.5;
          } else if (isSad) {
            // Bas egip uzulme + dusuk omuzlar
            inv.rig.position.y = -0.035 + Math.sin(now * 2.1 + inv.id) * 0.01;
            inv.rig.rotation.z = Math.sin(now * 1.6 + inv.id) * 0.04;
            inv.rig.rotation.x = 0.28;
            inv.armL.rotation.z = -0.10; inv.armR.rotation.z = 0.10;
            inv.armL.rotation.x = 0.25; inv.armR.rotation.x = 0.25;
          } else {
            // Sakin nefes + sohbet sallanmasi
            const bob = inv.state === 'chat' ? Math.sin(now * 6 + inv.id * 2) * 0.025 : 0;
            inv.rig.position.y = lerp(inv.rig.position.y, bob, dt * 8);
            inv.rig.rotation.z = Math.sin(now * 2.2 + inv.id) * 0.035;
            inv.armL.rotation.z = -0.26; inv.armR.rotation.z = 0.26;
            inv.armL.rotation.x = Math.sin(now * 2.5 + inv.id) * 0.08;
            inv.armR.rotation.x = -Math.sin(now * 2.5 + inv.id) * 0.08;
          }
        }

        // Atis kol animasyonu (ustune biner)
        if (inv.throwAnim > 0) {
          const k = inv.throwAnim / 0.42; // 1 -> 0
          inv.armR.rotation.x = k > 0.5 ? -2.4 : 0.85;
          inv.armR.rotation.z = 0.45;
          inv.rig.rotation.x = k > 0.5 ? -0.18 : 0.22;
        }
      }

      // Secim halkasi nabzi
      if (inv.ring.visible) {
        const s = 1 + Math.sin(now * 7) * 0.08;
        inv.ring.scale.setScalar(s);
      }
    }

    // Once ayrismayi uygula, SONRA sinirlari zorla (boylece ayrisma kimseyi tahtaya/para yiginina itmez)
    applySeparation(dt);
    for (const inv of investors) enforceBounds(inv, dt);

    // 5) Meyve projelerini guncelle
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.t += dt / pr.dur;
      if (pr.t >= 1) {
        fxRoot.remove(pr.mesh);
        projectiles.splice(i, 1);
        const hitDist = pr.forceHit ? 2.4 : 1.35;
        if (pr.target && !isAlly(pr.thrower.team, pr.target.team) && pr.target.g.position.distanceTo(pr.end) < hitDist) {
          const retAfter = pr.target.raidOutcome === 'blocked';
          knockDown(pr.target, pr.start, pr.kind, retAfter);
          addTension(pr.thrower.team, pr.target.team, 6);
        } else {
          spawnSplat(pr.end, pr.kind);
          playSfx('fruitSplat', rand(0.95, 1.1));
        }
        continue;
      }
      const k = pr.t;
      pr.mesh.position.lerpVectors(pr.start, pr.end, k);
      pr.mesh.position.y += Math.sin(k * Math.PI) * pr.arcH;
      pr.mesh.rotation.x += pr.spin.x * dt;
      pr.mesh.rotation.y += pr.spin.y * dt;
      pr.mesh.rotation.z += pr.spin.z * dt;
    }

    // 6) Parcaciklar (toz bulutu, meyve sicramasi — paylasimli materyal)
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        fxRoot.remove(pt.m);
        particles.splice(i, 1);
        continue;
      }
      const k = pt.age / pt.life;
      pt.vy -= pt.grav * dt;
      pt.m.position.x += pt.vx * dt;
      pt.m.position.y = Math.max(pt.floorY ?? (GROUND_Y + 0.02), pt.m.position.y + pt.vy * dt);
      pt.m.position.z += pt.vz * dt;
      if (pt.spin) {
        pt.m.rotation.x += pt.spin.x * dt;
        pt.m.rotation.y += pt.spin.y * dt;
        pt.m.rotation.z += pt.spin.z * dt;
      }
      const fade = 1 - k * 0.85;
      pt.m.scale.setScalar(Math.max(0.04, pt.baseSc * Math.max(0.15, (1 + pt.grow * k) * fade)));
    }

    // 7) Yerdeki meyve lekeleri
    for (let i = splats.length - 1; i >= 0; i--) {
      const sp = splats[i];
      sp.age += dt;
      if (sp.age >= sp.life) {
        fxRoot.remove(sp.m);
        splats.splice(i, 1);
        continue;
      }
      if (sp.age > sp.life - 1.0) {
        const f = Math.max(0.05, (sp.life - sp.age));
        sp.m.scale.set((sp.baseSc || 1) * f, 1, (sp.baseSc || 1) * f);
      }
    }

    // 8) Poz kamerasi / ucus kamerasi sirasinda yakin/onundeki yatirimcilari gizle
    const hideNear = !!(camState.pose || camState.chase || camState.action);
    if (hideNear) {
      const cp = camera.position;
      const lp = camState.look || null;
      if (lp) segAB.subVectors(lp, cp);
      const abLenSq = lp ? Math.max(0.001, segAB.lengthSq()) : 1;
      for (const inv of investors) {
        if (inv.poseCameo || inv.victoryTarget) { inv.g.visible = true; continue; }
        let block = inv.g.position.distanceTo(cp) < 3.6;
        if (!block && lp) {
          segAP.subVectors(inv.g.position, cp);
          const u = clamp(segAP.dot(segAB) / abLenSq, 0, 1);
          tmpVec.copy(cp).addScaledVector(segAB, u);
          if (tmpVec.distanceTo(inv.g.position) < 1.55) block = true;
        }
        inv.g.visible = !block;
      }
      if (selected && !selected.g.visible) closeMenu();
    } else {
      for (const inv of investors) if (!inv.g.visible) inv.g.visible = true;
    }

    positionMenu();
  }

  function stepWaypoints(inv, spd, dt) {
    if (!inv.waypoints.length) return true;
    const wp = inv.waypoints[0];
    const dx = wp.x - inv.g.position.x, dz = wp.z - inv.g.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.28) {
      inv.waypoints.shift();
      inv.stuckTimer = 0;
      inv.lastDist = 99;
      return inv.waypoints.length === 0;
    }
    // Takilma algilama (para yigini/kose engeli) -> teget yonlendirme veya sonraki noktaya gec
    if (dist >= inv.lastDist - 0.015) inv.stuckTimer += dt;
    else inv.stuckTimer = Math.max(0, inv.stuckTimer - dt * 2);
    inv.lastDist = dist;
    if (inv.stuckTimer > 1.1) {
      inv.waypoints.shift();
      inv.stuckTimer = 0;
      inv.lastDist = 99;
      return inv.waypoints.length === 0;
    }
    const step = Math.min(dist, spd * dt);
    let nx = dx / dist, nz = dz / dist;
    // Para yiginina yaklasirken yan teget kaydirma (para toplayan / calan haric)
    const skipPileAvoid = inv.state === 'tidy_fetch' || inv.state === 'tidy_carry' || inv.state === 'raid_grab' || inv.state === 'raid_carry';
    if (!skipPileAvoid) {
      const pw = pileWorldPos(inv.team);
      const { rx, rz } = pileRadii(inv.team);
      const px = inv.g.position.x + nx * 0.35 - pw.x;
      const pz = inv.g.position.z + nz * 0.35 - pw.z;
      if ((px / rx) ** 2 + (pz / rz) ** 2 < 1.05) {
        const side = (inv.id % 2 === 0 ? 1 : -1);
        const tx = -nz * side, tz = nx * side;
        nx = (nx * 0.35 + tx * 0.9); nz = (nz * 0.35 + tz * 0.9);
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      }
    }
    inv.g.position.x += nx * step;
    inv.g.position.z += nz * step;
    inv.g.rotation.y = lerpAngle(inv.g.rotation.y, Math.atan2(nx, nz), dt * 9);
    return false;
  }

  function lerpAngle(a, b, t) {
    const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return a + d * clamp(t, 0, 1);
  }

  function setVisible(v) {
    enabled = !!v;
    root.visible = enabled;
    fxRoot.visible = enabled;
    if (!enabled) {
      cancelAllRaids();
      closeMenu();
      endPoseCameo();
    }
  }
  function setQuality(q) {
    shadowOn = q !== 'low';
    for (const inv of investors) if (inv.body) inv.body.castShadow = shadowOn;
  }
  function setSpeed(v) { spd = Math.max(0.25, Number(v) || 1); }
  function getTeams() { return investors.map(inv => inv.team); }
  function dispose() {
    disposed = true;
    cancelAllRaids();
    for (const id of timers) clearTimeout(id);
    timers.clear();
    closeMenu();
    clearTimeout(toastTimer);
    if (cursorOwned) { renderer.domElement.style.cursor = ''; cursorOwned = false; }
    if (menuEl) { menuEl.remove(); menuEl = null; }
    if (toastEl) { toastEl.remove(); toastEl = null; }
    if (defendBarEl) { defendBarEl.remove(); defendBarEl = null; }
    removeEventListener('keydown', onKeyDown);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointerup', onPointerUp);
    world.remove(root);
    world.remove(fxRoot);
    // Tum paylasimli geometri, doku ve materyalleri serbest birak (sizinti olmasin)
    for (const g of Object.values(geo)) g?.dispose?.();
    for (const sm of Object.values(bubbles)) { sm?.map?.dispose?.(); sm?.dispose?.(); }
    for (const inv of investors) {
      inv.bodyMat?.dispose?.();
      inv.limbMat?.dispose?.();
      inv.ring?.material?.dispose?.();
    }
    particles.length = 0; splats.length = 0; projectiles.length = 0;
    [matWhite, matDark, matGlint, matMouthIn, matHit, matPack, matPackPocket, matExplorer, matPom,
      fxDustMat, ...fxConfMats, ...Object.values(fxDropMats), ...Object.values(fxSplatMats),
      ...matBandana, ...matAccCap, ...Object.values(fMats)].forEach(m => m?.dispose?.());
  }

  function applyRemoteCommand({ fromSeat, cmd, investorId, targetSeat }) {
    if (!enabled || fromSeat < 0 || fromSeat >= players.length) return false;
    const inv = investors.find(o => o.id === investorId && o.team === fromSeat)
      || investors.find(o => o.team === fromSeat && o.state !== 'defect');
    if (!inv) return false;
    if (cmd === 'harass') return sendToHarass(inv, targetSeat);
    if (cmd === 'squad') return sendSquad(inv, targetSeat, 3) > 0;
    if (cmd === 'recall') { recallInvestor(inv, false); return true; }
    return false;
  }

  return {
    list: investors,
    tension,
    update,
    onEvent,
    onBankrupt,
    onVictory,
    startPoseCameo,
    endPoseCameo,
    triggerTeamCheer,
    triggerTeamSad,
    sendToHarass,
    sendSquad,
    recallInvestor,
    startRaidVisual,
    applyRaidResult,
    triggerDefenseTomato,
    cancelAllRaids,
    getActiveRaidCount: () => activeRaids.size,
    applyRemoteCommand,
    defectInvestors,
    throwFruit,
    closeMenu,
    setVisible,
    isVisible: () => enabled,
    setQuality,
    setSpeed,
    getTeams,
    dispose,
    pickAt: (x, y) => { const i = pickAt(x, y); return i ? i.id : -1; },
    select(inv) {
      if (selected) selected.ring.visible = false;
      selected = inv;
      selectedDockPi = -1;
      if (inv) { inv.ring.visible = true; renderMenu(); } else closeMenu();
    },
  };
}
