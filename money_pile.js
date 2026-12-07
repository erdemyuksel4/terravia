// InstancedMesh tabanli dinamik para yigini sistemi:
// Gelen paralar iskeleye rastgele duser, yatirimcilar tek tek alip duzenli istiflere/kulelere dizer;
// harcaninca istiften eksilir/karsiya ucar; saldirida calinip sirtlarda tasinir. (Toplam 4 draw call!)
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

// Dock-local (u: iskele uzunlugu boyunca, v: disa dogru) -> Dunya koordinati
export function dockToWorld(tray, u, v, yOff = 0) {
  const { ox, oz } = tray.deck; // dis normal: bottom=(0,1), left=(-1,0), top=(0,-1), right=(1,0)
  // teget (sag ekseni): bottom=(1,0), left=(0,-1), top=(-1,0), right=(0,1)
  const tx = oz, tz = -ox;
  const tp = tray.g.position;
  return new THREE.Vector3(
    tp.x + tx * u + ox * v,
    tray.deck.topY + yOff,
    tp.z + tz * u + oz * v
  );
}

// Nakit miktarina gore hedef gorsel parca sayilari (gercek nakitle orantili, okunakli ve performansli)
function targetCountsForCash(cash) {
  const c = Math.max(0, Math.round(cash || 0));
  if (c <= 0) return { bars: 0, notes: 0, coins: 0 };
  const bars = Math.min(10, Math.floor(c / 700));
  const remAfterBars = c - bars * 700;
  const notes = Math.min(24, Math.floor(remAfterBars / 90) + (bars > 0 ? 4 : 0));
  const coins = Math.min(28, Math.max(c > 0 ? 2 : 0, Math.floor((c % 350) / 16) + Math.min(8, Math.floor(c / 250))));
  return { bars, notes, coins };
}

// Duzenli istif konumlari (iskele-yerel u, v, y) — para yigini iskelenin ic seridinde (v: -0.78..-0.12)
function stackSlotLocal(kind, slotIdx) {
  if (kind === 'bar') {
    const col = slotIdx % 3;
    const layer = Math.floor(slotIdx / 3);
    const u = -1.52 + col * 0.50 + (layer % 2) * 0.04;
    const v = -0.56 + (layer % 2) * 0.02;
    const y = 0.070 + layer * 0.142;
    return { u, v, y, yaw: 0.05 * (col - 1) };
  }
  if (kind === 'note') {
    const col = slotIdx % 4;
    const layer = Math.floor(slotIdx / 4);
    const u = -0.22 + col * 0.46;
    const v = -0.54 + (col % 2 ? 0.08 : -0.06);
    const y = 0.058 + layer * 0.118;
    return { u, v, y, yaw: (layer % 2 ? 1 : -1) * 0.06 };
  }
  // coin: 4 zarif sikke kulesi
  const tower = slotIdx % 4;
  const layer = Math.floor(slotIdx / 4);
  const u = 1.48 + (tower % 2) * 0.36;
  const v = -0.68 + Math.floor(tower / 2) * 0.34;
  const y = 0.028 + layer * 0.058;
  return { u, v, y, yaw: tower * 0.4 + layer * 0.15 };
}

// Banknot destesi dokusu (yesil-krem cizgili kagit para + ortada altin bant)
function makeNoteTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#dce8c6'; x.fillRect(0, 0, 128, 64);
  x.strokeStyle = '#3f7a44'; x.lineWidth = 6; x.strokeRect(5, 5, 118, 54);
  x.fillStyle = '#5fa365'; x.fillRect(14, 14, 100, 36);
  x.fillStyle = '#e8f2d8'; x.beginPath(); x.arc(64, 32, 13, 0, Math.PI * 2); x.fill();
  // Ortada sicak altin kagit bant
  x.fillStyle = '#eab43a'; x.fillRect(50, 0, 28, 64);
  x.strokeStyle = '#8a6214'; x.lineWidth = 2; x.strokeRect(50, 0, 28, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createMoneySystem({ world, getTrays, envMap }) {
  const MAX_BARS = 64;
  const MAX_NOTES = 180;
  const MAX_COINS = 200;

  // Paylasimli basit ama keskin geometriler (toplam 3 InstancedMesh = 3 draw call!)
  const barGeo = new THREE.BoxGeometry(0.46, 0.14, 0.24);
  const noteGeo = new THREE.BoxGeometry(0.42, 0.114, 0.24);
  const coinGeo = new THREE.CylinderGeometry(0.148, 0.148, 0.056, 14);

  const noteTex = makeNoteTexture();
  const barMat = new THREE.MeshStandardMaterial({
    color: '#f2c144', roughness: 0.28, metalness: 0.72,
    envMap: envMap || null, envMapIntensity: 0.55,
  });
  const noteMat = new THREE.MeshStandardMaterial({
    map: noteTex, roughness: 0.68, metalness: 0.04,
  });
  const coinMat = new THREE.MeshStandardMaterial({
    color: '#f6cf56', roughness: 0.26, metalness: 0.76,
    envMap: envMap || null, envMapIntensity: 0.58,
  });

  const barMesh = new THREE.InstancedMesh(barGeo, barMat, MAX_BARS);
  const noteMesh = new THREE.InstancedMesh(noteGeo, noteMat, MAX_NOTES);
  const coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, MAX_COINS);
  for (const im of [barMesh, noteMesh, coinMesh]) {
    im.count = 0;
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    world.add(im);
  }
  coinMesh.castShadow = false; // madeni paralar golge maliyetini dusuk tutsun

  // Her parca: { id, pi, kind: 'bar'|'note'|'coin', state: 'stacked'|'falling'|'loose'|'carried'|'flying'|'vanish',
  //   pos, vel, yaw, pitch, roll, spinY, slotIdx, claimedBy, flyFrom, flyTo, flyT, flyDur, flyArc, toPi }
  let pieces = [];
  let nextId = 1;
  let lastCash = [];
  let dirty = true;
  let shadowOn = true;

  const dummy = new THREE.Object3D();

  function trayOf(pi) {
    const trays = getTrays();
    return trays && trays[pi] ? trays[pi] : null;
  }

  function nextFreeSlot(pi, kind) {
    const used = new Set();
    for (const pc of pieces) {
      if (pc.pi === pi && pc.kind === kind && (pc.state === 'stacked' || pc.state === 'carried' || pc.state === 'falling' || pc.state === 'loose')) {
        if (pc.slotIdx >= 0) used.add(pc.slotIdx);
      }
    }
    let idx = 0;
    while (used.has(idx)) idx++;
    return idx;
  }

  function worldPosForStack(pi, kind, slotIdx) {
    const tr = trayOf(pi);
    if (!tr) return { pos: new THREE.Vector3(), yaw: 0 };
    const loc = stackSlotLocal(kind, slotIdx);
    const pos = dockToWorld(tr, loc.u, loc.v, loc.y);
    return { pos, yaw: tr.deck.rotY + loc.yaw };
  }

  function randomDropLocal(tr) {
    // Iskelenin rastgele daginik bolgesi (yatirimcilarin kosup toplayacagi alan)
    const u = rand(-(tr.deck.len * 0.40), tr.deck.len * 0.40);
    const v = rand(-0.10, tr.deck.dep * 0.36);
    return { u, v };
  }

  function addPiece(pi, kind, { instant = false, fromPos = null, loose = false } = {}) {
    const tr = trayOf(pi);
    if (!tr) return null;
    const slotIdx = nextFreeSlot(pi, kind);
    const st = worldPosForStack(pi, kind, slotIdx);

    if (instant) {
      const pc = {
        id: nextId++, pi, kind, state: 'stacked',
        pos: st.pos.clone(), vel: new THREE.Vector3(),
        yaw: st.yaw, pitch: 0, roll: 0, spinY: 0,
        slotIdx, claimedBy: -1,
      };
      pieces.push(pc);
      dirty = true;
      return pc;
    }

    const drop = randomDropLocal(tr);
    const landY = kind === 'bar' ? 0.055 : (kind === 'note' ? 0.045 : 0.022);
    const landPos = dockToWorld(tr, drop.u, drop.v, landY);

    if (fromPos) {
      const pc = {
        id: nextId++, pi, kind, state: 'flying',
        pos: fromPos.clone(), vel: new THREE.Vector3(),
        yaw: rand(0, Math.PI * 2), pitch: 0, roll: 0, spinY: rand(-6, 6),
        slotIdx, claimedBy: -1,
        flyFrom: fromPos.clone(), flyTo: landPos, flyT: 0,
        flyDur: rand(0.55, 0.85), flyArc: rand(1.4, 2.5),
        landAsLoose: true,
      };
      pieces.push(pc);
      dirty = true;
      return pc;
    }

    // Yukaridan iskeleye RASTGELE dusus!
    const startPos = landPos.clone();
    startPos.y += loose ? 0.45 : rand(1.8, 3.2);
    startPos.x += rand(-0.25, 0.25);
    startPos.z += rand(-0.25, 0.25);
    const pc = {
      id: nextId++, pi, kind, state: 'falling',
      pos: startPos,
      vel: new THREE.Vector3(rand(-0.55, 0.55), rand(-0.4, 0.6), rand(-0.55, 0.55)),
      yaw: rand(0, Math.PI * 2), pitch: rand(-0.3, 0.3), roll: rand(-0.3, 0.3),
      spinY: rand(-5, 5),
      slotIdx, claimedBy: -1,
      landY: tr.deck.topY + landY,
      bounces: 0,
    };
    pieces.push(pc);
    dirty = true;
    return pc;
  }

  function removeOnePiece(pi, kind, toPi = -1) {
    // Once en ustteki istiflenmis parcayi al, yoksa bosta olani al
    let best = null;
    for (const pc of pieces) {
      if (pc.pi !== pi || pc.kind !== kind) continue;
      if (pc.state !== 'stacked' && pc.state !== 'loose') continue;
      if (!best || (pc.state === 'stacked' && best.state !== 'stacked') || pc.slotIdx > best.slotIdx) {
        best = pc;
      }
    }
    if (!best) return false;

    const toTr = toPi >= 0 ? trayOf(toPi) : null;
    if (toTr) {
      // Karsi iskeleye ucur -> oraya rastgele dussun!
      const drop = randomDropLocal(toTr);
      const landY = kind === 'bar' ? 0.055 : (kind === 'note' ? 0.045 : 0.022);
      const landPos = dockToWorld(toTr, drop.u, drop.v, landY);
      best.pi = toPi;
      best.state = 'flying';
      best.claimedBy = -1;
      best.slotIdx = nextFreeSlot(toPi, kind);
      best.flyFrom = best.pos.clone();
      best.flyTo = landPos;
      best.flyT = 0;
      best.flyDur = rand(0.62, 0.92);
      best.flyArc = rand(2.0, 3.2);
      best.spinY = rand(-7, 7);
      best.landAsLoose = true;
      dirty = true;
      return true;
    }

    // Bankaya odeme -> yukari ucup kaybolur
    best.state = 'vanish';
    best.claimedBy = -1;
    best.vel.set(rand(-0.5, 0.5), rand(2.2, 3.2), rand(-0.5, 0.5));
    best.flyT = 0;
    best.flyDur = 0.42;
    dirty = true;
    return true;
  }

  function countActive(pi, kind) {
    let n = 0;
    for (const pc of pieces) {
      if (pc.pi === pi && pc.kind === kind && pc.state !== 'vanish') n++;
    }
    return n;
  }

  // Nakit degisimini gorsel parcalara yansit (ilk kurulumda instant=true -> duzenli istif)
  function syncCash(pi, cash, { instant = false, toPi = -1, fromPi = -1 } = {}) {
    const tr = trayOf(pi);
    if (!tr) return;
    const prev = lastCash[pi];
    lastCash[pi] = cash;

    if (instant || prev === undefined) {
      pieces = pieces.filter(pc => pc.pi !== pi);
      const want = targetCountsForCash(cash);
      for (let i = 0; i < want.bars; i++) addPiece(pi, 'bar', { instant: true });
      for (let i = 0; i < want.notes; i++) addPiece(pi, 'note', { instant: true });
      for (let i = 0; i < want.coins; i++) addPiece(pi, 'coin', { instant: true });
      dirty = true;
      return;
    }

    const want = targetCountsForCash(cash);
    const fromTr = fromPi >= 0 ? trayOf(fromPi) : null;
    const fromPos = fromTr ? dockToWorld(fromTr, 0, -0.45, 0.35) : null;

    for (const [kind, wantN] of [['bar', want.bars], ['note', want.notes], ['coin', want.coins]]) {
      let cur = countActive(pi, kind);
      let guard = 0;
      while (cur < wantN && guard++ < 12) {
        addPiece(pi, kind, { instant: false, fromPos });
        cur++;
      }
      while (cur > wantN && guard++ < 16) {
        if (!removeOnePiece(pi, kind, toPi)) break;
        cur--;
      }
    }
    dirty = true;
  }

  // Saldirgan para yiginindan 1 parca kapar (veya gorsel 1K destesi olusturur)
  function grabForRaid(targetPi, investorId) {
    let picked = null;
    for (const pc of pieces) {
      if (pc.pi === targetPi && (pc.state === 'stacked' || pc.state === 'loose') && pc.claimedBy < 0) {
        if (!picked || (pc.kind === 'note' && picked.kind !== 'note') || pc.slotIdx > picked.slotIdx) {
          picked = pc;
        }
      }
    }
    if (!picked) {
      const tr = trayOf(targetPi);
      if (!tr) return null;
      picked = {
        id: nextId++, pi: targetPi, kind: 'note', state: 'carried',
        pos: dockToWorld(tr, 0, -0.5, 0.35), vel: new THREE.Vector3(),
        yaw: 0, pitch: 0, roll: 0, spinY: 0, slotIdx: -1, claimedBy: investorId,
      };
      pieces.push(picked);
    } else {
      picked.state = 'carried';
      picked.claimedBy = investorId;
    }
    dirty = true;
    return picked;
  }

  // Saldirgan caldigi parayi kendi iskelesine birakir -> duzenlenmek uzere loose olur
  function dropRaidedPiece(pc, attackerPi) {
    if (!pc) return;
    const tr = trayOf(attackerPi);
    if (!tr) {
      pc.state = 'vanish'; pc.flyT = 0; pc.flyDur = 0.2;
      return;
    }
    pc.pi = attackerPi;
    pc.claimedBy = -1;
    pc.slotIdx = nextFreeSlot(attackerPi, pc.kind);
    pc.state = 'falling';
    const landY = pc.kind === 'bar' ? 0.055 : (pc.kind === 'note' ? 0.045 : 0.022);
    pc.landY = tr.deck.topY + landY;
    pc.vel.set(rand(-0.4, 0.4), 0.7, rand(-0.4, 0.4));
    pc.bounces = 0;
    dirty = true;
  }

  // Ev yatirimcisi bosta dusmus bir parca sahiplenir
  function claimLoosePiece(pi, investorId) {
    let best = null;
    for (const pc of pieces) {
      if (pc.pi === pi && pc.state === 'loose' && pc.claimedBy < 0) {
        best = pc;
        break;
      }
    }
    if (!best) return null;
    best.claimedBy = investorId;
    return best;
  }

  function releaseClaim(pc) {
    if (!pc) return;
    pc.claimedBy = -1;
    if (pc.state === 'carried') {
      const tr = trayOf(pc.pi);
      pc.state = 'falling';
      pc.landY = (tr ? tr.deck.topY : -0.21) + 0.045;
      pc.vel.set(0, 0.2, 0);
      pc.bounces = 1;
      dirty = true;
    }
  }

  function setCarriedPos(pc, worldPos, yaw) {
    if (!pc) return;
    pc.state = 'carried';
    pc.pos.copy(worldPos);
    pc.yaw = yaw;
    pc.pitch = 0;
    pc.roll = 0;
    dirty = true;
  }

  function getStackTarget(pc) {
    if (!pc) return null;
    if (pc.slotIdx < 0) pc.slotIdx = nextFreeSlot(pc.pi, pc.kind);
    return worldPosForStack(pc.pi, pc.kind, pc.slotIdx);
  }

  function placeOnStack(pc) {
    if (!pc) return;
    const st = getStackTarget(pc);
    pc.pos.copy(st.pos);
    pc.yaw = st.yaw;
    pc.pitch = 0;
    pc.roll = 0;
    pc.state = 'stacked';
    pc.claimedBy = -1;
    dirty = true;
  }

  function countLoose(pi) {
    let n = 0;
    for (const pc of pieces) if (pc.pi === pi && (pc.state === 'loose' || pc.state === 'falling')) n++;
    return n;
  }

  // Test/onizleme icin iskeleye aninda rastgele para birakma yardimcisi
  function dropLooseDemo(pi, count = 6) {
    for (let i = 0; i < count; i++) {
      addPiece(pi, i % 2 === 0 ? 'note' : 'coin', { instant: false, loose: true });
    }
  }

  function update(dt) {
    let anyMoving = false;
    for (let i = pieces.length - 1; i >= 0; i--) {
      const pc = pieces[i];
      if (pc.state === 'falling') {
        anyMoving = true;
        pc.vel.y -= 11.5 * dt;
        pc.pos.addScaledVector(pc.vel, dt);
        pc.yaw += pc.spinY * dt;
        // Iskele sinirinda tut
        const tr = trayOf(pc.pi);
        if (tr) {
          pc.pos.x = clamp(pc.pos.x, tr.g.position.x - tr.deck.halfW + 0.25, tr.g.position.x + tr.deck.halfW - 0.25);
          pc.pos.z = clamp(pc.pos.z, tr.g.position.z - tr.deck.halfD + 0.25, tr.g.position.z + tr.deck.halfD - 0.25);
        }
        if (pc.pos.y <= pc.landY) {
          pc.pos.y = pc.landY;
          if (pc.bounces < 1 && Math.abs(pc.vel.y) > 1.2) {
            pc.vel.y = -pc.vel.y * 0.28;
            pc.vel.x *= 0.45; pc.vel.z *= 0.45;
            pc.spinY *= 0.4;
            pc.bounces++;
          } else {
            pc.vel.set(0, 0, 0);
            pc.pitch = 0; pc.roll = 0; pc.spinY = 0;
            pc.state = 'loose';
          }
        }
      } else if (pc.state === 'flying') {
        anyMoving = true;
        pc.flyT += dt / pc.flyDur;
        if (pc.flyT >= 1) {
          pc.pos.copy(pc.flyTo);
          pc.pitch = 0; pc.roll = 0;
          pc.state = pc.landAsLoose ? 'loose' : 'stacked';
        } else {
          const k = pc.flyT;
          pc.pos.lerpVectors(pc.flyFrom, pc.flyTo, k);
          pc.pos.y += Math.sin(k * Math.PI) * pc.flyArc;
          pc.yaw += pc.spinY * dt;
        }
      } else if (pc.state === 'vanish') {
        anyMoving = true;
        pc.flyT += dt / pc.flyDur;
        pc.pos.addScaledVector(pc.vel, dt);
        if (pc.flyT >= 1) {
          pieces.splice(i, 1);
          continue;
        }
      }
    }

    if (!dirty && !anyMoving) return;
    dirty = false;

    let nb = 0, nn = 0, nc = 0;
    for (const pc of pieces) {
      const sc = pc.state === 'vanish' ? Math.max(0.01, 1 - pc.flyT) : 1;
      dummy.position.copy(pc.pos);
      dummy.rotation.set(pc.pitch || 0, pc.yaw || 0, pc.roll || 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      if (pc.kind === 'bar' && nb < MAX_BARS) barMesh.setMatrixAt(nb++, dummy.matrix);
      else if (pc.kind === 'note' && nn < MAX_NOTES) noteMesh.setMatrixAt(nn++, dummy.matrix);
      else if (pc.kind === 'coin' && nc < MAX_COINS) coinMesh.setMatrixAt(nc++, dummy.matrix);
    }
    barMesh.count = nb; barMesh.instanceMatrix.needsUpdate = true;
    noteMesh.count = nn; noteMesh.instanceMatrix.needsUpdate = true;
    coinMesh.count = nc; coinMesh.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    pieces.length = 0;
    lastCash.length = 0;
    barMesh.count = noteMesh.count = coinMesh.count = 0;
    barMesh.instanceMatrix.needsUpdate = noteMesh.instanceMatrix.needsUpdate = coinMesh.instanceMatrix.needsUpdate = true;
    dirty = true;
  }

  function setQuality(q) {
    shadowOn = q !== 'low';
    barMesh.castShadow = shadowOn;
    noteMesh.castShadow = shadowOn;
  }

  return {
    syncCash,
    update,
    reset,
    setQuality,
    claimLoosePiece,
    releaseClaim,
    setCarriedPos,
    getStackTarget,
    placeOnStack,
    grabForRaid,
    dropRaidedPiece,
    countLoose,
    dropLooseDemo,
    pieceCount: () => pieces.length,
  };
}
