// Terravia Online Istemci Ag Yoneticisi (Node hakem sunucu, Cloudflare Workers/DO & GitHub Pages uyumlu)
const SESSION_KEY = 'gg-online-session';
const REMOTE_ARBITER_ORIGIN = 'https://terravia.erdemyuksel04.workers.dev';

function isGitHubPagesHost(hostname = location.hostname) {
  return String(hostname || '').toLowerCase() === 'erdemyuksel4.github.io';
}

export function getOnlineApiBase() {
  return isGitHubPagesHost() ? REMOTE_ARBITER_ORIGIN : '';
}

export function getOnlineWsOrigin() {
  if (isGitHubPagesHost()) return REMOTE_ARBITER_ORIGIN.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}`;
}

export function getSavedOnlineSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && typeof d.code === 'string' && typeof d.token === 'string' && d.code.length >= 4 && d.token.length >= 16) {
      return { code: d.code, token: d.token };
    }
  } catch {}
  return null;
}

export function saveOnlineSession(code, token) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, token })); } catch {}
}

export function clearOnlineSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
}

export async function checkOnlineServer() {
  if (location.protocol === 'file:') {
    return {
      ok: false,
      reason: 'Terravia doğrudan dosya (file://) olarak açılmış. Online oynamak için run_online.bat (veya "node server/server.js") ile hakem sunucuyu başlatıp http://localhost:8770 adresinden açın.',
    };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${getOnlineApiBase()}/api/health`, { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && data.ok && (data.service === 'terravia-arbiter' || data.service === 'ganigani-arbiter')) {
      return { ok: true, data };
    }
  } catch {
    clearTimeout(timer);
  }
  return {
    ok: false,
    reason: 'Terravia online hakem sunucusuna ulaşılamadı. Bu sayfa şu an yalnızca statik sunucudan açık. Online oynamak için Web_Game klasöründe run_online.bat çalıştırıp http://localhost:8770 adresini açın.',
  };
}

export class OnlineClient {
  constructor({ onMessage, onStatus } = {}) {
    this.onMessage = onMessage || (() => {});
    this.onStatus = onStatus || (() => {});
    this.ws = null;
    this.wsRoom = null;
    this.code = null;
    this.token = null;
    this.seatIndex = -1;
    this.manualClose = false;
    this.reconnTimer = null;
    this.reconnAttempt = 0;
  }

  wsUrl(roomCode) {
    const q = roomCode ? `/ws?room=${encodeURIComponent(roomCode)}` : '/ws';
    return `${getOnlineWsOrigin()}${q}`;
  }

  connect(roomCode = null) {
    const cleanCode = roomCode ? String(roomCode).trim().toUpperCase() : null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.wsRoom === cleanCode) {
      return Promise.resolve();
    }
    if (this.ws) {
      const prev = this.ws;
      this.ws = null;
      this.wsRoom = null;
      this.manualClose = true;
      try { prev.close(); } catch {}
    }
    this.manualClose = false;
    clearTimeout(this.reconnTimer);
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(this.wsUrl(cleanCode));
      } catch (err) {
        return reject(err);
      }
      this.ws = ws;
      this.wsRoom = cleanCode;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch {}
          reject(new Error('Sunucu yanıt vermedi.'));
        }
      }, 5000);

      ws.onopen = () => {
        clearTimeout(timeout);
        this.reconnAttempt = 0;
        this.onStatus('connected');
        if (!settled) { settled = true; resolve(); }
      };

      ws.onmessage = ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type === 'joined' || msg.type === 'reconnected') {
          this.code = msg.code;
          this.token = msg.token;
          this.seatIndex = msg.seatIndex;
          saveOnlineSession(msg.code, msg.token);
        } else if (msg.type === 'game_started' && typeof msg.seatIndex === 'number') {
          this.seatIndex = msg.seatIndex;
        } else if (msg.type === 'left_room') {
          this.code = null;
          this.token = null;
          this.seatIndex = -1;
          clearOnlineSession();
        } else if (msg.type === 'error' && (msg.code === 'ROOM_NOT_FOUND' || msg.code === 'SEAT_NOT_FOUND' || msg.code === 'INVALID_TOKEN')) {
          if (this.code && !this.ws) clearOnlineSession();
        }
        this.onMessage(msg);
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        if (!settled) { settled = true; reject(new Error('WebSocket bağlantısı kurulamadı.')); }
      };

      ws.onclose = ev => {
        clearTimeout(timeout);
        if (this.ws === ws) { this.ws = null; this.wsRoom = null; }
        if (!settled) { settled = true; reject(new Error('Bağlantı kapandı.')); }
        if (this.manualClose || ev.code === 4001) {
          this.onStatus('disconnected');
          return;
        }
        if (this.code && this.token) {
          this.scheduleReconnect();
        } else {
          this.onStatus('disconnected');
        }
      };
    });
  }

  scheduleReconnect() {
    clearTimeout(this.reconnTimer);
    const delay = Math.min(5000, 1000 + this.reconnAttempt * 1000);
    this.reconnAttempt++;
    this.onStatus('reconnecting');
    this.reconnTimer = setTimeout(async () => {
      if (this.manualClose || !this.code || !this.token) return;
      try {
        await this.connect(this.code);
        this.send({ type: 'reconnect', code: this.code, token: this.token });
      } catch {
        if (!this.manualClose && this.code && this.token) this.scheduleReconnect();
      }
    }, delay);
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  disconnect(clearSaved = false) {
    this.manualClose = true;
    clearTimeout(this.reconnTimer);
    if (clearSaved) {
      this.code = null;
      this.token = null;
      this.seatIndex = -1;
      clearOnlineSession();
    }
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
      this.wsRoom = null;
    }
    this.onStatus('disconnected');
  }

  async createRoom({ name, colorIdx }) {
    const res = await fetch(`${getOnlineApiBase()}/api/rooms`, { method: 'POST', cache: 'no-store' });
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok || !data?.ok || !data?.code) {
      throw new Error(data?.message || `Oda oluşturulamadı (HTTP ${res.status}).`);
    }
    await this.connect(data.code);
    return this.send({ type: 'create_room', code: data.code, name, colorIdx });
  }

  async joinRoom({ code, name, colorIdx }) {
    const clean = String(code || '').trim().toUpperCase();
    await this.connect(clean);
    return this.send({ type: 'join_room', code: clean, name, colorIdx });
  }

  async reconnectWith({ code, token }) {
    const clean = String(code || '').trim().toUpperCase();
    await this.connect(clean);
    return this.send({ type: 'reconnect', code: clean, token });
  }

  leaveRoom() {
    this.send({ type: 'leave_room' });
    this.code = null; this.token = null; this.seatIndex = -1;
    clearOnlineSession();
  }
  setConfig(cfg) { return this.send({ type: 'set_config', ...cfg }); }
  setProfile(prof) { return this.send({ type: 'set_profile', ...prof }); }
  setSeatTeam(seatIndex, team) { return this.send({ type: 'set_seat_team', seatIndex, team }); }
  startGame() { return this.send({ type: 'start_game' }); }
  returnLobby() { return this.send({ type: 'return_lobby' }); }
  sendIntent(decisionId, action, extra = {}) { return this.send({ type: 'intent', decisionId, action, ...extra }); }
  sendDecisionShown(decisionId) { return this.send({ type: 'decision_shown', decisionId }); }
  sendAnimDone(seq) { return this.send({ type: 'anim_done', seq }); }
  sendInvestorCmd(cmd, investorId, targetSeat = -1) { return this.send({ type: 'investor_cmd', cmd, investorId, targetSeat }); }
  sendRaidStart(targetSeat) { return this.send({ type: 'raid_start', targetSeat }); }
  sendRaidDefend(raidId, raiderIdx = 0) { return this.send({ type: 'raid_defend', raidId, raiderIdx }); }
}
