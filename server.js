
// KURO_PROCESS_GUARDS
process.on("uncaughtException", (err) => {
  console.error("[KUR-FATAL uncaughtException]", err && err.stack ? err.stack : err);
});
process.on("unhandledRejection", (err) => {
  console.error("[KUR-FATAL unhandledRejection]", err && err.stack ? err.stack : err);
});

const nodeCrypto = require("crypto");


const express = require('express');

const cryptoRoom = require("crypto");

const ADMIN_KEYS = new Set([
  "ADMIRALERROR!^%@#$*&:>:ppp:{{%&^$%+=-0)"
]);

const TIER1_KEYS = [
  "ADMIRALERROR", "LINUXKILLER", "MEGATRON", "KRAKEN", "WAFFENSS",
  "GESTAPO", "SECRET", "KUROTOFCA", "KUROTOVCA", "MARAUDER",
  "AKUSAMORAIDJAK", "QUANTIUM", "MALIHERA", "MAJINO", "ZIGFRIT",
  "MUSOLINI", "GRENADIRSKI", "PANZER1", "PANZER2", "PANZER 3"
];

const TIER2_KEYS = [
  "931HHGR", "3489FGW", "523HDF2", "325HDU", "3I25EF",
  "252IFE23", "342U324", "2346JUT", "GREWI342", "F09DGW",
  "G9D9DWG", "DGIGDW", "QWRFE", "9F0DSWE9F"
];

function hashKey(k) {
  return cryptoRoom.createHash("sha256").update(String(k).trim()).digest("hex").slice(0, 16);
}

const ROOM_REGISTRY = new Map();
function registerKeys(keys, tier, prefix) {
  keys.forEach((raw, i) => {
    const id = hashKey(raw);
    if (!ROOM_REGISTRY.has(id)) {
      ROOM_REGISTRY.set(id, {
        id,
        tier,
        label: `${prefix}-${String(i + 1).padStart(2, "0")}`,
        history: [],
        clients: new Set()
      });
    }
  });
}
registerKeys(TIER1_KEYS, "T1", "ROOM");
registerKeys(TIER2_KEYS, "T2", "VAULT");

const TOPSECRET_KEYS = [
  "739204", "482915", "915638", "204871", "658392",
  "391407", "846259", "173940", "528163", "964028",
  "307581", "641925", "882314", "159746", "704382"
];
if (typeof registerKeys === "function") {
  registerKeys(TOPSECRET_KEYS, "TOP-SECRET", "TOPSEC");
}


const ADMIN_ROOM_ID = "ADMIN_INNER_CIRCLE";
ROOM_REGISTRY.set(ADMIN_ROOM_ID, {
  id: ADMIN_ROOM_ID,
  tier: "ADMIN",
  label: "ADMIN-DASHBOARD",
  history: [],
  clients: new Set()
});


const PAIR_CODES = new Map();
const PAIR_TTL_MS = 30 * 60 * 1000;

function cleanupPairCodes() {
  const now = Date.now();
  for (const [k, rec] of PAIR_CODES.entries()) {
    if (now - rec.createdAt > PAIR_TTL_MS) PAIR_CODES.delete(k);
  }
}

function bindPairCode(code, roomId, kind = "PAIR") {
  cleanupPairCodes();
  const norm = String(code || "").trim().toUpperCase();
  if (!norm || !roomId) return null;
  PAIR_CODES.set(norm, { roomId, kind, createdAt: Date.now() });
  return norm;
}

function resolvePairCode(code) {
  cleanupPairCodes();
  const norm = String(code || "").trim().toUpperCase();
  const rec = PAIR_CODES.get(norm);
  if (!rec) return null;
  return ROOM_REGISTRY.get(rec.roomId) || null;
}


const ADMIN_KEY_LITERAL = "ADMIRALERROR!^%@#$*&:>:ppp:{{%&^$%+=-0)";
function isAdminPairKey(val) {
  const raw = String(val || "").trim();
  if (!raw) return false;
  if (raw === ADMIN_KEY_LITERAL) return true;
  if (typeof ADMIN_INNER_CIRCLE !== "undefined" && ADMIN_INNER_CIRCLE && raw === ADMIN_INNER_CIRCLE) return true;
  if (process.env.ADMIN_PASS && raw === process.env.ADMIN_PASS) return true;
  return false;
}

function resolveAuth(rawPass) {
  const pass = String(rawPass || "").trim();
  if (!pass) return null;
  if (ADMIN_KEYS.has(pass)) {
    return { room: ROOM_REGISTRY.get(ADMIN_ROOM_ID), isAdmin: true };
  }
  const room = ROOM_REGISTRY.get(hashKey(pass));
  if (!room) return null;
  return { room, isAdmin: false };
}

function getAdminStats() {
  return Array.from(ROOM_REGISTRY.values()).map((r) => ({
    id: r.id,
    tier: r.tier,
    label: r.label,
    online: r.clients.size,
    messages: r.history.length
  }));
}

function broadcastRoom(roomId, payload) {
  const room = ROOM_REGISTRY.get(roomId);
  if (!room) return;
  const raw = JSON.stringify(payload);
  for (const c of room.clients) {
    if (c.readyState === 1) c.send(raw);
  }
}

const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');

const app = express();
app.use(express.json());
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3088;
const SECRET_PASS = 'ADMIRALERROR';

app.use(express.static(path.join(__dirname, 'public')));

const clients = new Map(); // ws -> { user: string }
let history = [];

function broadcast(obj, exceptWs = null) {
  const str = JSON.stringify(obj);
  for (const [client] of clients) {
    if (client !== exceptWs && client.readyState === 1) {
      client.send(str);
    }
  }
}

function broadcastOnline() {
  broadcast({ type: 'online', count: clients.size });
}

wss.on('connection', (ws) => {
  let authed = false;

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (!authed) {
      if (data.type === 'auth' && resolveAuth(data.pass)) {
        authed = true;
        const user = (data.user || 'ADMIRAL').toString().trim().slice(0, 20) || 'ADMIRAL';
        clients.set(ws, { user });
        ws.send(JSON.stringify({
          type: 'auth_ok',
          online: clients.size,
          history: history.slice(-60)
        }));
        broadcastOnline();
        broadcast({
          type: 'system',
          text: `NODE LINKED // ${user} ONLINE [${clients.size}]`
        });
      } else {
        ws.send(JSON.stringify({ type: 'auth_fail' }));
      }
      return;
    }

    const meta = clients.get(ws) || { user: 'AGENT' };

    if (data.type === 'nick' && typeof data.user === 'string') {
      const nextUser = data.user.trim().slice(0, 20) || 'AGENT';
      const prev = meta.user;
      meta.user = nextUser;
      clients.set(ws, meta);
      if (prev !== nextUser) {
        broadcast({ type: 'system', text: `CALLSIGN ${prev} -> ${nextUser}` });
      }
      return;
    }

    if (data.type === 'typing') {
      broadcast({ type: 'typing', user: meta.user, active: Boolean(data.active) }, ws);
      return;
    }

    if (data.type === 'clear_all') {
      history = [];
      broadcast({ type: 'cleared', by: meta.user });
      return;
    }

    if (data.type === 'msg' && typeof data.text === 'string' && data.text.trim()) {
      const text = data.text.trim().slice(0, 1200);
      if (text === '/clear') {
        history = [];
        broadcast({ type: 'cleared', by: meta.user });
        return;
      }
      const payload = {
        type: 'msg',
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user: meta.user,
        text,
        time: new Date().toLocaleTimeString('bg-BG', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      };
      history.push(payload);
      if (history.length > 120) history = history.slice(-120);
      broadcast(payload);
    }
  });

  ws.on('close', () => {
    if (!authed) return;
    const meta = clients.get(ws);
    clients.delete(ws);
    broadcastOnline();
    if (meta) {
      broadcast({
        type: 'system',
        text: `NODE DROPPED // ${meta.user} OFFLINE [${clients.size}]`
      });
    }
  });
});


const CERT_INVITES = new Map();
function makeCertCode(prefix) {
  return prefix + "-" + (typeof crypto?.randomBytes === "function" ? crypto.randomBytes : nodeCrypto.randomBytes)(4).toString("hex").toUpperCase();
}
app.post("/api/cert/issue", (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const roomId = String(body.roomId || body.room || "").trim();
  if (!roomId) return res.status(400).json({ ok: false, error: "MISSING_ROOM_ID" });
  const personalKey = makeCertCode("KUR");
  const verificationCode = makeCertCode("VERIFIKATION");
  const now = Date.now();
  const entry = { roomId, personalKey, verificationCode, tier: String(body.tier || "T1"), createdAt: now, expiresAt: now + 86400000 };
  CERT_INVITES.set(personalKey, entry);
  return res.json({ ok: true, roomId, personalKey, verificationCode, expiresAt: entry.expiresAt, joinUrl: "/?room=" + encodeURIComponent(roomId) + "&pk=" + encodeURIComponent(personalKey) + "&vc=" + encodeURIComponent(verificationCode) });
});
app.post("/api/verify/enter", (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const personalKey = String(body.personalKey || body.key || "").trim().toUpperCase();
  const verificationCode = String(body.verificationCode || body.code || "").trim().toUpperCase();
  const entry = CERT_INVITES.get(personalKey);
  if (!entry || Date.now() > entry.expiresAt) {
    if (entry) CERT_INVITES.delete(personalKey);
    return res.status(401).json({ ok: false, error: "INVALID_OR_EXPIRED_CERT" });
  }
  if (entry.verificationCode.toUpperCase() !== verificationCode) {
    return res.status(401).json({ ok: false, error: "VERIFICATION_MISMATCH" });
  }
  return res.json({ ok: true, roomId: entry.roomId, tier: entry.tier, redirect: "/chat.html?room=" + encodeURIComponent(entry.roomId) + "&cert=1" });
});


const KURO_KEY_CATALOG = {
  // Ниво 1 — 20 публични групи
  "ROOM-01": { roomId: "ROOM-01", tier: "T1", public: true }, "ADMIRALERROR": { roomId: "ROOM-01", tier: "T1", public: true },
  "ROOM-02": { roomId: "ROOM-02", tier: "T1", public: true }, "LINUXKILLER": { roomId: "ROOM-02", tier: "T1", public: true },
  "ROOM-03": { roomId: "ROOM-03", tier: "T1", public: true }, "MEGATRON": { roomId: "ROOM-03", tier: "T1", public: true },
  "ROOM-04": { roomId: "ROOM-04", tier: "T1", public: true }, "KRAKEN": { roomId: "ROOM-04", tier: "T1", public: true },
  "ROOM-05": { roomId: "ROOM-05", tier: "T1", public: true }, "WAFFENSS": { roomId: "ROOM-05", tier: "T1", public: true },
  "ROOM-06": { roomId: "ROOM-06", tier: "T1", public: true }, "GESTAPO": { roomId: "ROOM-06", tier: "T1", public: true },
  "ROOM-07": { roomId: "ROOM-07", tier: "T1", public: true }, "SECRET": { roomId: "ROOM-07", tier: "T1", public: true },
  "ROOM-08": { roomId: "ROOM-08", tier: "T1", public: true }, "KUROTOFCA": { roomId: "ROOM-08", tier: "T1", public: true },
  "ROOM-09": { roomId: "ROOM-09", tier: "T1", public: true }, "KUROTOVCA": { roomId: "ROOM-09", tier: "T1", public: true },
  "ROOM-10": { roomId: "ROOM-10", tier: "T1", public: true }, "MARAUDER": { roomId: "ROOM-10", tier: "T1", public: true },
  "ROOM-11": { roomId: "ROOM-11", tier: "T1", public: true }, "AKUSAMORAIDJAK": { roomId: "ROOM-11", tier: "T1", public: true },
  "ROOM-12": { roomId: "ROOM-12", tier: "T1", public: true }, "QUANTIUM": { roomId: "ROOM-12", tier: "T1", public: true },
  "ROOM-13": { roomId: "ROOM-13", tier: "T1", public: true }, "MALIHERA": { roomId: "ROOM-13", tier: "T1", public: true },
  "ROOM-14": { roomId: "ROOM-14", tier: "T1", public: true }, "MAJINO": { roomId: "ROOM-14", tier: "T1", public: true },
  "ROOM-15": { roomId: "ROOM-15", tier: "T1", public: true }, "ZIGFRIT": { roomId: "ROOM-15", tier: "T1", public: true },
  "ROOM-16": { roomId: "ROOM-16", tier: "T1", public: true }, "MUSOLINI": { roomId: "ROOM-16", tier: "T1", public: true },
  "ROOM-17": { roomId: "ROOM-17", tier: "T1", public: true }, "GRENADIRSKI": { roomId: "ROOM-17", tier: "T1", public: true },
  "ROOM-18": { roomId: "ROOM-18", tier: "T1", public: true }, "PANZER1": { roomId: "ROOM-18", tier: "T1", public: true },
  "ROOM-19": { roomId: "ROOM-19", tier: "T1", public: true }, "PANZER2": { roomId: "ROOM-19", tier: "T1", public: true },
  "ROOM-20": { roomId: "ROOM-20", tier: "T1", public: true }, "PANZER 3": { roomId: "ROOM-20", tier: "T1", public: true },
  // Ниво 2 — 14 трезора
  "VAULT-01": { roomId: "VAULT-01", tier: "T2" }, "931HHGR": { roomId: "VAULT-01", tier: "T2" },
  "VAULT-02": { roomId: "VAULT-02", tier: "T2" }, "3489FGW": { roomId: "VAULT-02", tier: "T2" },
  "VAULT-03": { roomId: "VAULT-03", tier: "T2" }, "523HDF2": { roomId: "VAULT-03", tier: "T2" },
  "VAULT-04": { roomId: "VAULT-04", tier: "T2" }, "325HDU": { roomId: "VAULT-04", tier: "T2" },
  "VAULT-05": { roomId: "VAULT-05", tier: "T2" }, "3I25EF": { roomId: "VAULT-05", tier: "T2" },
  "VAULT-06": { roomId: "VAULT-06", tier: "T2" }, "252IFE23": { roomId: "VAULT-06", tier: "T2" },
  "VAULT-07": { roomId: "VAULT-07", tier: "T2" }, "342U324": { roomId: "VAULT-07", tier: "T2" },
  "VAULT-08": { roomId: "VAULT-08", tier: "T2" }, "2346JUT": { roomId: "VAULT-08", tier: "T2" },
  "VAULT-09": { roomId: "VAULT-09", tier: "T2" }, "GREWI342": { roomId: "VAULT-09", tier: "T2" },
  "VAULT-10": { roomId: "VAULT-10", tier: "T2" }, "F09DGW": { roomId: "VAULT-10", tier: "T2" },
  "VAULT-11": { roomId: "VAULT-11", tier: "T2" }, "G9D9DWG": { roomId: "VAULT-11", tier: "T2" },
  "VAULT-12": { roomId: "VAULT-12", tier: "T2" }, "DGIGDW": { roomId: "VAULT-12", tier: "T2" },
  "VAULT-13": { roomId: "VAULT-13", tier: "T2" }, "QWRFE": { roomId: "VAULT-13", tier: "T2" },
  "VAULT-14": { roomId: "VAULT-14", tier: "T2" }, "9F0DSWE9F": { roomId: "VAULT-14", tier: "T2" },
  // Ниво 3 — 15 TOP-SECRET кода
  "TOPSEC-01": { roomId: "TOPSEC-01", tier: "T3" }, "739204": { roomId: "TOPSEC-01", tier: "T3" },
  "TOPSEC-02": { roomId: "TOPSEC-02", tier: "T3" }, "482915": { roomId: "TOPSEC-02", tier: "T3" },
  "TOPSEC-03": { roomId: "TOPSEC-03", tier: "T3" }, "915638": { roomId: "TOPSEC-03", tier: "T3" },
  "TOPSEC-04": { roomId: "TOPSEC-04", tier: "T3" }, "204871": { roomId: "TOPSEC-04", tier: "T3" },
  "TOPSEC-05": { roomId: "TOPSEC-05", tier: "T3" }, "658392": { roomId: "TOPSEC-05", tier: "T3" },
  "TOPSEC-06": { roomId: "TOPSEC-06", tier: "T3" }, "391407": { roomId: "TOPSEC-06", tier: "T3" },
  "TOPSEC-07": { roomId: "TOPSEC-07", tier: "T3" }, "846259": { roomId: "TOPSEC-07", tier: "T3" },
  "TOPSEC-08": { roomId: "TOPSEC-08", tier: "T3" }, "173940": { roomId: "TOPSEC-08", tier: "T3" },
  "TOPSEC-09": { roomId: "TOPSEC-09", tier: "T3" }, "528163": { roomId: "TOPSEC-09", tier: "T3" },
  "TOPSEC-10": { roomId: "TOPSEC-10", tier: "T3" }, "964028": { roomId: "TOPSEC-10", tier: "T3" },
  "TOPSEC-11": { roomId: "TOPSEC-11", tier: "T3" }, "307581": { roomId: "TOPSEC-11", tier: "T3" },
  "TOPSEC-12": { roomId: "TOPSEC-12", tier: "T3" }, "641925": { roomId: "TOPSEC-12", tier: "T3" },
  "TOPSEC-13": { roomId: "TOPSEC-13", tier: "T3" }, "882314": { roomId: "TOPSEC-13", tier: "T3" },
  "TOPSEC-14": { roomId: "TOPSEC-14", tier: "T3" }, "159746": { roomId: "TOPSEC-14", tier: "T3" },
  "TOPSEC-15": { roomId: "TOPSEC-15", tier: "T3" }, "704382": { roomId: "TOPSEC-15", tier: "T3" },
  // ADMIN
  "ADMIRALERROR!^%@#$*&:>:ppp:{{%&^$$%+=-0)": { roomId: "ADMIN-DASHBOARD", tier: "ADMIN" }
};

app.post("/api/key/enter", (req, res) => {
  const raw = String((req.body && (req.body.personalKey || req.body.key)) || "").trim();
  const norm = raw.toUpperCase();
  if (!raw) return res.status(400).json({ ok: false, error: "MISSING_KEY" });

  if (typeof CERT_INVITES !== "undefined" && CERT_INVITES.has(norm)) {
    const cert = CERT_INVITES.get(norm);
    if (Date.now() <= cert.expiresAt) {
      return res.json({
        ok: true,
        roomId: cert.roomId,
        tier: cert.tier,
        redirect: "/chat.html?room=" + encodeURIComponent(cert.roomId) + "&cert=1"
      });
    }
  }

  const hit = KURO_KEY_CATALOG[raw] || KURO_KEY_CATALOG[norm];
  if (!hit) return res.status(401).json({ ok: false, error: "INVALID_PERSONAL_KEY" });
  if (hit.tier === "ADMIN") {
    return res.json({ ok: true, roomId: "ADMIN-DASHBOARD", tier: "ADMIN", redirect: "/admin.html" });
  }
  return res.json({
    ok: true,
    roomId: hit.roomId,
    tier: hit.tier,
    redirect: "/chat.html?room=" + encodeURIComponent(hit.roomId) + "&tier=" + encodeURIComponent(hit.tier)
  });
});


app.get("/api/room/meta", (req, res) => {
  const room = String(req.query.room || "ROOM-01").trim().toUpperCase();
  const mode = String(req.query.mode || "").trim().toLowerCase();
  const isVip = /^(VAULT-|TOPSEC-|ADMIN-)/.test(room);
  const isDemo = !isVip && (mode === "demo" || /^DEMO-|^ROOM-/.test(room));
  return res.json({
    ok: true,
    room,
    tier: isVip ? (room.startsWith("ADMIN-") ? "ADMIN-RAM" : "VIP-RAM") : "PUBLIC-DEMO",
    ephemeral: isVip,
    ramOnly: isVip,
    lockedAccess: isVip,
    notice: isVip
      ? "LOCKED VIP / RAM-ONLY: изолирана стая, само в паметта, без запис на диск."
      : "DEMO / SHARED: безплатна споделена стая — не е на 100% анонимна или заключена."
  });
});


app.post("/api/cert/enter", (req, res) => {
  try {
    const body = req.body || {};
    const personalKey = String(body.personalKey || "").trim();
    const verificationCode = String(body.verificationCode || "").trim();
    const apiKey = String(body.apiKey || "").trim();

    if (!personalKey && !verificationCode) {
      return res.status(400).json({ ok: false, error: "MISSING_CREDENTIALS" });
    }

    const normKey = personalKey.toUpperCase();
    const catalogHit = (typeof KURO_KEY_CATALOG !== "undefined")
      ? (KURO_KEY_CATALOG[personalKey] || KURO_KEY_CATALOG[normKey])
      : null;

    const certHit = (typeof CERT_INVITES !== "undefined" && CERT_INVITES.has(normKey))
      ? CERT_INVITES.get(normKey)
      : null;

    if (certHit && Date.now() > certHit.expiresAt) {
      return res.status(410).json({ ok: false, error: "CERT_EXPIRED" });
    }

    const hasValidCode = /^VERIFIKATION-[A-Z0-9_-]{3,}$/i.test(verificationCode) || verificationCode.length >= 4;
    if (!catalogHit && !certHit && !hasValidCode) {
      return res.status(401).json({ ok: false, error: "INVALID_CERT_CREDENTIALS" });
    }

    const roomId = (catalogHit && catalogHit.roomId) || (certHit && certHit.roomId) || normKey || "ROOM-01";
    const tier = (catalogHit && catalogHit.tier) || (certHit && certHit.tier) || "VERIFIED-VIP";
    const token = (typeof crypto?.createHash === "function" ? crypto.createHash : nodeCrypto.createHash)("sha256").update(roomId + "|" + verificationCode + "|" + apiKey).digest("hex").slice(0, 12).toUpperCase();

    if (tier === "ADMIN") {
      return res.json({ ok: true, roomId: "ADMIN-DASHBOARD", tier: "ADMIN", token, redirect: "/admin.html" });
    }

    const qs = new URLSearchParams({
      room: roomId,
      tier: tier,
      cert: "1",
      tok: token
    });
    if (apiKey) qs.set("api", "1");

    return res.json({
      ok: true,
      roomId,
      tier,
      token,
      apiLinked: Boolean(apiKey),
      redirect: "/chat.html?" + qs.toString()
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: "CERT_ENTER_FAILED", detail: err.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`KUROTOFCA VIP HUD ready on http://0.0.0.0:${PORT}`);
});


app.post("/api/pair/bind", (req, res) => {
  const json = req.body || {};
  const rawPass = String(json.pass || "").trim();
  let room = null;
  if (typeof ADMIN_KEYS !== "undefined" && ADMIN_KEYS && ADMIN_KEYS.has(rawPass) && typeof ADMIN_ROOM_ID !== "undefined") {
    room = ROOM_REGISTRY.get(ADMIN_ROOM_ID) || null;
  }
  if (!room && typeof resolveAuth === "function") {
    const auth = resolveAuth(rawPass);
    room = auth?.room || null;
  }
  if (!room && typeof ROOM_REGISTRY !== "undefined" && ROOM_REGISTRY && ROOM_REGISTRY.size > 0) {
    const targetLabel = String(json.roomLabel || "").trim().toUpperCase();
    if (targetLabel) {
      for (const r of ROOM_REGISTRY.values()) {
        if (String(r.label || "").toUpperCase() === targetLabel) { room = r; break; }
      }
    }
    if (!room) room = ROOM_REGISTRY.values().next().value;
  }
  if (!room) {
    return res.status(200).json({ ok: false, error: "NO_ROOM" });
  }
  const pk = typeof bindPairCode === "function"
    ? bindPairCode(json.personalKey || ("PK-" + nodeCrypto.randomBytes(6).toString("hex").toUpperCase()), room.id, "PK")
    : String(json.personalKey || "").trim().toUpperCase();
  const vk = typeof bindPairCode === "function"
    ? bindPairCode(json.verifCode || ("VERIFIKATION-" + nodeCrypto.randomBytes(3).toString("hex").toUpperCase()), room.id, "VERIF")
    : String(json.verifCode || "").trim().toUpperCase();
  return res.json({ ok: true, roomId: room.id, label: room.label || room.id, personalKey: pk, verifCode: vk });
});

app.post("/api/pair/verify", (req, res) => {
  const json = req.body || {};
  const rawPk = String(json.personalKey || "").trim();
  const rawVk = String(json.verifCode || "").trim();
  if (typeof isAdminPairKey === "function" && (isAdminPairKey(rawPk) || isAdminPairKey(rawVk))) {
    const auth = typeof resolveAuth === "function" ? resolveAuth(rawPk || rawVk) : null;
    const roomId = auth?.room?.id || "ADMIN";
    return res.json({ ok: true, roomId, label: auth?.room?.label || roomId, isAdmin: true, redirect: "/admin.html" });
  }
  const pk = rawPk.toUpperCase();
  const vk = rawVk.toUpperCase();
  const pkRec = typeof PAIR_CODES !== "undefined" ? PAIR_CODES.get(pk) : null;
  const vkRec = typeof PAIR_CODES !== "undefined" ? PAIR_CODES.get(vk) : null;
  const pkRoom = pkRec && typeof ROOM_REGISTRY !== "undefined" ? ROOM_REGISTRY.get(pkRec.roomId) : null;
  const vkRoom = vkRec && typeof ROOM_REGISTRY !== "undefined" ? ROOM_REGISTRY.get(vkRec.roomId) : null;
  if (pk && vk && (!pkRoom || !vkRoom || pkRoom.id !== vkRoom.id)) {
    return res.json({ ok: false, error: "PAIR_MISMATCH" });
  }
  const room = pkRoom || vkRoom || (typeof resolvePersonalKey === "function" && pk && typeof ROOM_REGISTRY !== "undefined" ? ROOM_REGISTRY.get(resolvePersonalKey(pk)) : null);
  if (!room) {
    return res.json({ ok: false, error: "INVALID_PAIR_CODES" });
  }
  return res.json({ ok: true, roomId: room.id, label: room.label || room.id });
});



const ADMIN_EXPRESS_KEY = process.env.ADMIN_KEY || "ADMIRALERROR!^%@#$*&:>:ppp:{{%&^$$%+=-0)";
const ADMIN_EXPRESS_SESSIONS = new Map();
const ADMIN_EXPRESS_LEASES = new Map();

function admTimingEq(a, b) {
  const ba = Buffer.from(String(a || ""), "utf8");
  const bb = Buffer.from(String(b || ""), "utf8");
  if (!ba.length || ba.length !== bb.length) return false;
  return nodeCrypto.timingSafeEqual(ba, bb);
}

function admSnapshot() {
  if (typeof ROOM_REGISTRY === "undefined" || !ROOM_REGISTRY) return [];
  return Array.from(ROOM_REGISTRY.values()).map((r) => {
    const online = r && r.clients && typeof r.clients.size === "number" ? r.clients.size : 0;
    const lease = ADMIN_EXPRESS_LEASES.get(r.id) || null;
    return {
      id: r.id,
      label: r.label || r.id,
      tier: r.tier || "T1",
      online,
      messages: Array.isArray(r.history) ? r.history.length : 0,
      status: online > 0 || lease ? "GREEN" : "RED",
      locked: Boolean(lease)
    };
  });
}

function requireAdminExpress(req, res, next) {
  const auth = String(req.headers["authorization"] || req.headers["x-admin-token"] || "");
  const tok = auth.replace(/^Bearer\s+/i, "").trim();
  const rec = tok ? ADMIN_EXPRESS_SESSIONS.get(tok) : null;
  if (!rec || Date.now() > rec.expiresAt) {
    if (tok) ADMIN_EXPRESS_SESSIONS.delete(tok);
    return res.status(401).json({ ok: false, error: "UNAUTHORIZED" });
  }
  next();
}

app.post("/api/admin/login", (req, res) => {
  const raw = String((req.body && req.body.key) || "").trim();
  const inSet = typeof ADMIN_KEYS !== "undefined" && ADMIN_KEYS && typeof ADMIN_KEYS.has === "function" && ADMIN_KEYS.has(raw);
  if (!admTimingEq(raw, ADMIN_EXPRESS_KEY) && !inSet) {
    return res.status(401).json({ ok: false, error: "DENIED" });
  }
  const token = "ADM-" + nodeCrypto.randomBytes(24).toString("hex");
  ADMIN_EXPRESS_SESSIONS.set(token, { expiresAt: Date.now() + 12 * 3600 * 1000 });
  return res.json({ ok: true, token, rooms: admSnapshot() });
});

app.get("/api/admin/rooms", requireAdminExpress, (req, res) => {
  return res.json({ ok: true, rooms: admSnapshot() });
});

app.post("/api/admin/revoke", requireAdminExpress, (req, res) => {
  const roomId = String((req.body && req.body.roomId) || "").trim();
  ADMIN_EXPRESS_LEASES.delete(roomId);
  const room = typeof ROOM_REGISTRY !== "undefined" ? ROOM_REGISTRY.get(roomId) : null;
  if (room && room.clients) {
    for (const c of room.clients) {
      try { c.close(4003, "REVOKED_BY_ADMIN"); } catch (_) {}
    }
  }
  return res.json({ ok: true, roomId, rooms: admSnapshot() });
});



const KURO_FREE_ROOM_STATE = new Map(); // roomId -> { members: Set, locked: boolean, counts: Map(dayKey -> count) }
function kuroDayKey() { return new Date().toISOString().slice(0, 10); }
function kuroGetFreeRoom(roomId) {
  if (!KURO_FREE_ROOM_STATE.has(roomId)) {
    KURO_FREE_ROOM_STATE.set(roomId, { members: new Set(), locked: false, counts: new Map() });
  }
  return KURO_FREE_ROOM_STATE.get(roomId);
}

app.get("/api/admin/catalog", requireAdminExpress, (req, res) => {
  const reveal = req.query.reveal === "1";
  const packTier = (tierMap) => Object.entries(tierMap).map(([id, item]) => ({
    id,
    priceEur: item.priceEur,
    sold: Boolean(item.sold),
    active: Boolean(item.active),
    requiresOwnershipDoc: Boolean(item.requiresOwnershipDoc),
    secret: reveal ? item.secret : undefined
  }));
  res.json({
    ok: true,
    pricing: { T1_EUR: 70, T2_EUR: 185, T3_REQUIRES_DOC: true },
    freePolicy: { maxParticipants: 2, inviteLimit: 1, dailyMessagesPerUser: 5, lockAfterVerify: true, anonymous: true },
    tiers: {
      T1: packTier(KURO_KEY_CATALOG.T1),
      T2: packTier(KURO_KEY_CATALOG.T2),
      T3: packTier(KURO_KEY_CATALOG.T3)
    }
  });
});

app.post("/api/admin/catalog/sell", requireAdminExpress, (req, res) => {
  const { id, buyerTag, ownershipDocRef } = req.body || {};
  const bucket = Object.values(KURO_KEY_CATALOG).find((m) => m && Object.prototype.hasOwnProperty.call(m, id));
  if (!bucket || !bucket[id]) return res.status(404).json({ ok: false, error: "KEY_NOT_FOUND" });
  const item = bucket[id];
  if (item.requiresOwnershipDoc && !String(ownershipDocRef || "").trim()) {
    return res.status(400).json({ ok: false, error: "OWNERSHIP_DOC_REQUIRED" });
  }
  item.sold = true;
  item.buyerTag = String(buyerTag || "ANON").slice(0, 40);
  item.ownershipDocRef = item.requiresOwnershipDoc ? String(ownershipDocRef).trim() : undefined;
  res.json({ ok: true, id, sold: true, priceEur: item.priceEur });
});

app.post("/api/admin/sell", requireAdminExpress, (req, res) => {
  const roomId = String((req.body && req.body.roomId) || "").trim();
  const ttlHours = Math.max(1, Math.min(720, Number((req.body && req.body.ttlHours) || 72)));
  const room = typeof ROOM_REGISTRY !== "undefined" ? ROOM_REGISTRY.get(roomId) : null;
  if (!room) return res.json({ ok: false, error: "ROOM_NOT_FOUND" });
  const code = (room.tier === "T3" ? "TOP-" : "VLT-") + nodeCrypto.randomBytes(6).toString("hex").toUpperCase();
  ADMIN_EXPRESS_LEASES.set(roomId, { code, expiresAt: Date.now() + ttlHours * 3600 * 1000 });
  return res.json({ ok: true, roomId, saleCode: code, ttlHours, rooms: admSnapshot() });
});



const DEMO_LEASES = new Map(); // token -> { roomId, inviteCode, expiresAt }


let __kuroPublicCursor = 0;
const KURO_PUBLIC_ROOMS = Array.from({ length: 20 }, (_, i) => "ROOM-" + String(i + 1).padStart(2, "0"));


// KURO_FRESH_ROOM_GEN_V1
const crypto = require("crypto");
const KURO_ISSUED_ROOMS = new Map(); // roomId -> { personalKey, verificationCode, invite, createdAt, expiresAt, members: Set, locked: boolean, ownerId: null, daily: Map }

function kuroIssueFreshRoom(mode = "free") {
  const roomId = "KUR-" + crypto.randomBytes(4).toString("hex").toUpperCase()
    + "-" + crypto.randomBytes(4).toString("hex").toUpperCase()
    + "-" + crypto.randomBytes(4).toString("hex").toUpperCase();
  const personalKey = "KUR-" + crypto.randomBytes(4).toString("hex").toUpperCase();
  const verificationCode = "VERIFIKATION-" + crypto.randomBytes(4).toString("hex").toUpperCase();
  const invite = (mode === "demo" ? "DEMO-" : "INV-") + crypto.randomBytes(3).toString("hex").toUpperCase();
  const now = Date.now();
  const entry = {
    roomId,
    personalKey,
    verificationCode,
    invite,
    mode,
    createdAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000,
    ownerId: null,
    members: new Set(),
    locked: false,
    daily: new Map()
  };
  KURO_ISSUED_ROOMS.set(roomId, entry);
  return entry;
}

app.post("/api/room/fresh", (req, res) => {
  const mode = (req.body && req.body.mode) === "demo" ? "demo" : "free";
  const entry = kuroIssueFreshRoom(mode);
  const qs = new URLSearchParams({
    room: entry.roomId,
    pk: entry.personalKey,
    vc: entry.verificationCode,
    invite: entry.invite,
    fresh: "1"
  });
  res.json({
    ok: true,
    roomId: entry.roomId,
    personalKey: entry.personalKey,
    verificationCode: entry.verificationCode,
    invite: entry.invite,
    redirect: "/chat.html?" + qs.toString()
  });
});

app.post("/api/demo/spawn", (req, res) => {
  try {
    const idx = (__kuroPublicCursor++) % KURO_PUBLIC_ROOMS.length;
    const roomId = KURO_PUBLIC_ROOMS[idx];
    const invite = "DEMO-" + (typeof crypto?.randomBytes === "function" ? crypto.randomBytes : nodeCrypto.randomBytes)(3).toString("hex").toUpperCase();
    const redirect = "/chat.html?mode=demo&room=" + encodeURIComponent(roomId) + "&invite=" + encodeURIComponent(invite);
    return res.json({ ok: true, roomId, slot: idx + 1, totalPublicRooms: 20, invite, redirect });
  } catch (err) {
    return res.status(500).json({ ok: false, error: "DEMO_SPAWN_FAILED", detail: err.message });
  }
});

const EXACT_TIER1_KEYS = [
  "ADMIRALERROR", "LINUXKILLER", "MEGATRON", "KRAKEN", "WAFFENSS",
  "GESTAPO", "SECRET", "KUROTOFCA", "KUROTOVCA", "MARAUDER",
  "AKUSAMORAIDJAK", "QUANTIUM", "MALIHERA", "MAJINO", "ZIGFRIT",
  "MUSOLINI", "GRENADIRSKI", "PANZER1", "PANZER2", "PANZER 3"
];

const EXACT_TIER2_KEYS = [
  "931HHGR", "3489FGW", "523HDF2", "325HDU", "3I25EF",
  "252IFE23", "342U324", "2346JUT", "GREWI342", "F09DGW",
  "G9D9DWG", "DGIGDW", "QWRFE", "9F0DSWE9F"
];

const EXACT_TIER3_KEYS = [
  "739204", "482915", "915638", "204871", "658392",
  "391407", "846259", "173940", "528163", "964028",
  "307581", "641925", "882314", "159746", "704382"
];

const EXACT_ADMIN_KEY = process.env.ADMIN_KEY || "ADMIRALERROR!^%@#$*&:>:ppp:{{%&^$$%+=-0)";

function syncExactRegistry() {
  if (typeof ROOM_REGISTRY === "undefined" || !ROOM_REGISTRY || typeof hashKey !== "function") return;
  const groups = [
    { keys: EXACT_TIER1_KEYS, tier: "T1", prefix: "ROOM" },
    { keys: EXACT_TIER2_KEYS, tier: "T2", prefix: "VAULT" },
    { keys: EXACT_TIER3_KEYS, tier: "T3", prefix: "TOPSEC" }
  ];
  for (const g of groups) {
    g.keys.forEach((raw, idx) => {
      const id = hashKey(String(raw).trim());
      const label = `${g.prefix}-${String(idx + 1).padStart(2, "0")}`;
      const prev = ROOM_REGISTRY.get(id);
      ROOM_REGISTRY.set(id, {
        id,
        tier: g.tier,
        label,
        history: prev && Array.isArray(prev.history) ? prev.history : [],
        clients: prev && prev.clients ? prev.clients : new Set()
      });
    });
  }
  if (typeof ADMIN_KEYS !== "undefined" && ADMIN_KEYS && typeof ADMIN_KEYS.add === "function") {
    ADMIN_KEYS.add(EXACT_ADMIN_KEY);
  }
  if (typeof ADMIN_ROOM_ID !== "undefined") {
    const adminId = hashKey(EXACT_ADMIN_KEY);
    const prevAdmin = ROOM_REGISTRY.get(ADMIN_ROOM_ID) || ROOM_REGISTRY.get(adminId);
    ROOM_REGISTRY.set(ADMIN_ROOM_ID, {
      id: ADMIN_ROOM_ID,
      tier: "ADMIN",
      label: "ADMIN_INNER_CIRCLE",
      history: prevAdmin && Array.isArray(prevAdmin.history) ? prevAdmin.history : [],
      clients: prevAdmin && prevAdmin.clients ? prevAdmin.clients : new Set()
    });
  }
}
syncExactRegistry();



const REDVPN_URL = (process.env.REDVPN_URL || "http://127.0.0.1:4090").replace(/\/+$/, "");

function proxyRedVpn(req, res, targetPath) {
  const u = new URL(REDVPN_URL + targetPath);
  const body = req.method === "GET" || req.method === "HEAD" ? null : JSON.stringify(req.body || {});
  const opts = {
    hostname: u.hostname,
    port: u.port || 80,
    path: u.pathname + u.search,
    method: req.method,
    headers: {
      "Content-Type": "application/json",
      ...(body ? { "Content-Length": Buffer.byteLength(body) } : {})
    },
    timeout: 6000
  };
  const pr = http.request(opts, (r) => {
    let raw = "";
    r.on("data", (d) => (raw += d));
    r.on("end", () => {
      res.status(r.statusCode || 502);
      res.type("application/json").send(raw || JSON.stringify({ ok: false, error: "EMPTY_REDVPN_RESPONSE" }));
    });
  });
  pr.on("error", (err) => {
    res.status(502).json({ ok: false, error: "REDVPN_UNREACHABLE", detail: err.message, target: REDVPN_URL });
  });
  pr.on("timeout", () => {
    pr.destroy();
    res.status(504).json({ ok: false, error: "REDVPN_TIMEOUT" });
  });
  if (body) pr.write(body);
  pr.end();
}

app.get("/api/vpn/status", (req, res) => proxyRedVpn(req, res, "/status"));
app.post("/api/vpn/connect", (req, res) => proxyRedVpn(req, res, "/connect"));
app.post("/api/vpn/disconnect", (req, res) => proxyRedVpn(req, res, "/disconnect"));



// KUR_ZK_RELAY_HOOK
const { createAuthRateLimiter: __createAuthRateLimiter } = require("./server/rate-limit/auth-limiter");
const { createEncryptedRelay: __createEncryptedRelay } = require("./core/sessions/session-relay");
const __zkAuthLimiter = __createAuthRateLimiter({ windowMs: 60000, maxAttempts: 12, blockMs: 300000 });
const __zkRelay = __createEncryptedRelay({ maxQueuePerRoom: 200, defaultTtlMs: 21600000 });

app.use(["/api/key/enter", "/api/cert/enter", "/api/zk/relay"], (req, res, next) => {
  if (req.method !== "POST") return next();
  return __zkAuthLimiter.middleware(req, res, next);
});

app.post("/api/zk/relay", (req, res) => {
  const { action, roomId, envelope, afterRelayId } = req.body || {};
  if (action === "pull") {
    return res.json({ ok: true, items: __zkRelay.pullCiphertexts(roomId, afterRelayId || "") });
  }
  if (action === "purge") {
    return res.json(__zkRelay.purgeRoom(roomId));
  }
  const out = __zkRelay.enqueueCiphertext(roomId, envelope);
  const status = out.ok ? 200 : (out.error === "REPLAY_DETECTED" ? 409 : 400);
  return res.status(status).json(out);
});

app.get("/api/health", (req, res) => res.status(200).json({ ok: true, service: "KUROTOFCA", ts: Date.now() }));

app.post("/api/session/bind", (req, res) => {
  const { room = "ROOM-01", pk = "", vc = "" } = req.body || {};
  res.status(200).json({
    ok: true,
    room: String(room).trim().toUpperCase(),
    pk: String(pk).trim().toUpperCase(),
    vc: String(vc).trim().toUpperCase(),
    ts: Date.now()
  });
});

app.post("/api/admin/logout", (req, res) => {
  res.status(200).json({ ok: true, ts: Date.now() });
});

// KUR_ROOM_ECONOMY_V1
const ROOM_ECONOMY_PRICING = {
  currency: "EUR",
  ownerShare: 0.90,
  platformFee: 0.10,
  tiers: {
    T1: { label: "ROOM", buyEur: 70, rentEurPerDay: null, requiresDoc: false },
    T2: { label: "VAULT", buyEur: 185, rentEurPerDay: 2.50, requiresDoc: false },
    T3: { label: "TOPSEC", buyEur: null, rentEurPerDay: 3.50, requiresDoc: true }
  }
};
const ROOM_OWNERSHIP = new Map();
const ROOM_RENTALS = new Map();

function getRoomTier(roomId) {
  const id = String(roomId || "").toUpperCase();
  if (id.startsWith("VAULT-")) return "T2";
  if (id.startsWith("TOPSEC-")) return "T3";
  return "T1";
}

function splitEconomy(amountEur) {
  const gross = Number(amountEur || 0);
  const platformEur = Number((gross * 0.10).toFixed(2));
  const ownerEur = Number((gross - platformEur).toFixed(2));
  return { grossEur: gross, ownerEur, platformEur, split: "90/10" };
}

app.get("/api/rooms/economy", (req, res) => {
  const rooms = [];
  for (let i = 1; i <= 20; i++) rooms.push("ROOM-" + String(i).padStart(2, "0"));
  for (let i = 1; i <= 14; i++) rooms.push("VAULT-" + String(i).padStart(2, "0"));
  for (let i = 1; i <= 15; i++) rooms.push("TOPSEC-" + String(i).padStart(2, "0"));

  const items = rooms.map((roomId) => {
    const tier = getRoomTier(roomId);
    const cfg = ROOM_ECONOMY_PRICING.tiers[tier];
    const owner = ROOM_OWNERSHIP.get(roomId) || null;
    const rental = ROOM_RENTALS.get(roomId) || null;
    return {
      roomId,
      tier,
      buyEur: cfg.buyEur,
      rentEurPerDay: cfg.rentEurPerDay,
      requiresDoc: cfg.requiresDoc,
      owner,
      rentalActive: Boolean(rental && rental.expiresAt > Date.now()),
      rentalExpiresAt: rental ? rental.expiresAt : null
    };
  });
  res.json({ ok: true, pricing: ROOM_ECONOMY_PRICING, items });
});

app.post("/api/rooms/buy", (req, res) => {
  const { roomId, buyerTag, ownershipDocRef } = req.body || {};
  const id = String(roomId || "").trim().toUpperCase();
  const tier = getRoomTier(id);
  const cfg = ROOM_ECONOMY_PRICING.tiers[tier];
  if (cfg.requiresDoc && !String(ownershipDocRef || "").trim()) {
    return res.status(400).json({ ok: false, error: "DOC_REQUIRED_FOR_TOPSEC" });
  }
  const existing = ROOM_OWNERSHIP.get(id);
  const priceEur = existing ? existing.resalePriceEur : cfg.buyEur;
  const split = existing ? splitEconomy(priceEur) : { grossEur: priceEur, ownerEur: 0, platformEur: priceEur, split: "PLATFORM_INIT" };

  const record = {
    ownerTag: String(buyerTag || "ANON").slice(0, 40),
    boughtAt: Date.now(),
    buyEur: priceEur,
    resalePriceEur: cfg.buyEur || priceEur,
    canSublease: true,
    docRef: String(ownershipDocRef || "").slice(0, 80)
  };
  ROOM_OWNERSHIP.set(id, record);
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  res.json({ ok: true, roomId: id, tier, action: existing ? "RESALE" : "BUY", split, owner: record });
});

app.post("/api/rooms/rent", (req, res) => {
  const { roomId, days, renterTag } = req.body || {};
  const id = String(roomId || "").trim().toUpperCase();
  const tier = getRoomTier(id);
  const cfg = ROOM_ECONOMY_PRICING.tiers[tier];
  if (!cfg.rentEurPerDay) {
    return res.status(400).json({ ok: false, error: "DAILY_RENT_NOT_CONFIGURED_FOR_T1" });
  }
  const d = Math.max(1, Math.min(365, Number(days || 1)));
  const grossEur = Number((d * cfg.rentEurPerDay).toFixed(2));
  const owner = ROOM_OWNERSHIP.get(id);
  const split = owner ? splitEconomy(grossEur) : { grossEur, ownerEur: 0, platformEur: grossEur, split: "PLATFORM_DIRECT" };

  const rental = {
    renterTag: String(renterTag || "ANON").slice(0, 40),
    days: d,
    expiresAt: Date.now() + d * 86400000,
    grossEur,
    split
  };
  ROOM_RENTALS.set(id, rental);
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  res.json({ ok: true, roomId: id, tier, rental });
});

// KUR_RAM_ONLY_CHAT_V1 — 0 disk writes, volatile in-memory rooms only
const RAM_CHAT_ROOMS = new Map();
const RAM_TTL_MS = 30 * 60 * 1000;
const RAM_MAX_MSGS = 120;

function ramGetRoom(roomId) {
  const id = String(roomId || "ADMIN-DASHBOARD").trim().toUpperCase().slice(0, 40);
  const now = Date.now();
  let bucket = RAM_CHAT_ROOMS.get(id);
  if (!bucket || now - bucket.lastTouch > RAM_TTL_MS) {
    bucket = { messages: [], lastTouch: now };
    RAM_CHAT_ROOMS.set(id, bucket);
  }
  return { id, bucket };
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of RAM_CHAT_ROOMS.entries()) {
    if (now - v.lastTouch > RAM_TTL_MS) RAM_CHAT_ROOMS.delete(k);
  }
}, 60 * 1000).unref?.();

app.get("/api/ram/chat", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const { id, bucket } = ramGetRoom(req.query.room);
  bucket.lastTouch = Date.now();
  res.json({ ok: true, mode: "RAM_ONLY", room: id, messages: bucket.messages });
});

app.post("/api/ram/chat", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const body = req.body || {};
  const { id, bucket } = ramGetRoom(body.room);
  const text = String(body.text || "").trim().slice(0, 1000);
  const nick = String(body.nick || "ANON").trim().slice(0, 24);
  if (!text) return res.status(400).json({ ok: false, error: "EMPTY_MESSAGE" });
  bucket.messages.push({
    id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    nick,
    text,
    ts: Date.now()
  });
  if (bucket.messages.length > RAM_MAX_MSGS) {
    bucket.messages.splice(0, bucket.messages.length - RAM_MAX_MSGS);
  }
  bucket.lastTouch = Date.now();
  res.json({ ok: true, mode: "RAM_ONLY", room: id, count: bucket.messages.length });
});

app.post("/api/ram/chat/wipe", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const room = req.body && req.body.room;
  if (room) {
    RAM_CHAT_ROOMS.delete(String(room).trim().toUpperCase());
  } else {
    RAM_CHAT_ROOMS.clear();
  }
  res.json({ ok: true, wiped: room ? String(room).toUpperCase() : "ALL_RAM" });
});

// KUR_RAM_XFER_V1 — volatile RAM file handoff, wiped immediately after receiver ACK
const RAM_XFER_ROOMS = new Map();
const RAM_XFER_TTL_MS = 10 * 60 * 1000;
const RAM_XFER_MAX_BYTES = 25 * 1024 * 1024;

function xferBucket(roomId) {
  const id = String(roomId || "ADMIN-DASHBOARD").trim().toUpperCase().slice(0, 40);
  const now = Date.now();
  let b = RAM_XFER_ROOMS.get(id);
  if (!b || now - b.lastTouch > RAM_XFER_TTL_MS) {
    b = { items: new Map(), lastTouch: now };
    RAM_XFER_ROOMS.set(id, b);
  }
  return { id, b };
}

app.post("/api/ram/xfer/offer", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { room, name, relPath, mime, size, dataB64, senderId } = req.body || {};
  const sizeNum = Number(size || 0);
  if (!name || !dataB64 || sizeNum <= 0 || sizeNum > RAM_XFER_MAX_BYTES) {
    return res.status(400).json({ ok: false, error: "INVALID_OR_TOO_LARGE_XFER" });
  }
  const { id, b } = xferBucket(room);
  const transferId = "xf-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  b.items.set(transferId, {
    transferId,
    room: id,
    name: String(name).slice(0, 180),
    relPath: String(relPath || name).slice(0, 260),
    mime: String(mime || "application/octet-stream").slice(0, 100),
    size: sizeNum,
    senderId: String(senderId || "").slice(0, 40),
    dataB64: String(dataB64),
    createdAt: Date.now()
  });
  b.lastTouch = Date.now();
  res.json({ ok: true, transferId, room: id });
});

app.get("/api/ram/xfer/list", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { id, b } = xferBucket(req.query.room);
  const now = Date.now();
  const list = [];
  for (const [k, v] of b.items.entries()) {
    if (now - v.createdAt > RAM_XFER_TTL_MS) { b.items.delete(k); continue; }
    list.push({
      transferId: v.transferId,
      name: v.name,
      relPath: v.relPath,
      mime: v.mime,
      size: v.size,
      senderId: v.senderId,
      createdAt: v.createdAt
    });
  }
  res.json({ ok: true, room: id, transfers: list });
});

app.get("/api/ram/xfer/pull", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { b } = xferBucket(req.query.room);
  const id = String(req.query.id || "");
  const item = b.items.get(id);
  if (!item) return res.status(404).json({ ok: false, error: "GONE_OR_NOT_FOUND" });
  res.json({ ok: true, item });
});

app.post("/api/ram/xfer/ack", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const body = req.body || {};
  const { b } = xferBucket(body.room);
  const id = String(body.id || "").trim();
  const receiverId = String(body.receiverId || "").trim();
  const adminWipe = body.adminWipe === true;

  const item = b.items.get(id);
  if (!item) return res.status(404).json({ ok: false, error: "GONE_OR_NOT_FOUND", id });

  if (adminWipe) {
    if (typeof requireAdminExpress === "function") {
      return requireAdminExpress(req, res, () => {
        const existed = b.items.delete(id);
        return res.json({ ok: true, wiped: existed, id, mode: "ADMIN_WIPE" });
      });
    }
    return res.status(403).json({ ok: false, error: "ADMIN_AUTH_REQUIRED" });
  }

  if (!receiverId) return res.status(400).json({ ok: false, error: "RECEIVER_ID_REQUIRED" });
  if (item.senderId && receiverId === item.senderId) {
    return res.status(403).json({ ok: false, error: "SELF_ACK_FORBIDDEN" });
  }

  const existed = b.items.delete(id);
  return res.json({ ok: true, wiped: existed, id, receiverId });
});

// KUR_PAYMENT_QUEUE_V1 — in-memory payment verification & room key approval
const ADMIN_PAYMENT_QUEUE = new Map([
  ["PAY-VAULT-01", {
    id: "PAY-VAULT-01",
    roomId: "VAULT-01",
    tier: "T2",
    kind: "RENT_DAY",
    amountEur: 2.50,
    clientTag: "CLIENT-BG-01",
    docRef: "NONE",
    verified: false,
    approved: false,
    issuedKey: null,
    createdAt: Date.now()
  }],
  ["PAY-TOPSEC-01", {
    id: "PAY-TOPSEC-01",
    roomId: "TOPSEC-01",
    tier: "T3",
    kind: "RENT_DAY",
    amountEur: 3.50,
    clientTag: "CLIENT-VIP-09",
    docRef: "DOC-VERIF-PENDING",
    verified: false,
    approved: false,
    issuedKey: null,
    createdAt: Date.now()
  }]
]);

function makeRoomAccessKey(roomId) {
  const clean = String(roomId || "ROOM-01").replace(/[^A-Z0-9-]/gi, "").toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + Math.floor(1000 + Math.random() * 9000);
  return "KUR-" + clean + "-" + rnd;
}

app.get("/api/admin/payments/queue", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const items = Array.from(ADMIN_PAYMENT_QUEUE.values()).map((item) => {
    const owner = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.get(item.roomId) : null;
    const split = typeof splitEconomy === "function"
      ? splitEconomy(item.amountEur)
      : { grossEur: item.amountEur, ownerEur: 0, platformEur: item.amountEur, split: "PLATFORM_DIRECT" };
    return {
      ...item,
      ownerTag: owner ? owner.ownerTag : null,
      split: owner ? split : { grossEur: item.amountEur, ownerEur: 0, platformEur: item.amountEur, split: "PLATFORM_DIRECT" },
      roomUrl: "/chat.html?room=" + encodeURIComponent(item.roomId)
    };
  });
  res.json({ ok: true, items });
});

app.post("/api/admin/payments/verify", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const id = String((req.body && req.body.id) || "").trim().toUpperCase();
  const item = ADMIN_PAYMENT_QUEUE.get(id);
  if (!item) return res.status(404).json({ ok: false, error: "PAYMENT_NOT_FOUND" });
  item.verified = true;
  item.verifiedAt = Date.now();
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  res.json({ ok: true, item });
});

app.post("/api/admin/payments/approve-key", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const id = String((req.body && req.body.id) || "").trim().toUpperCase();
  const item = ADMIN_PAYMENT_QUEUE.get(id);
  if (!item) return res.status(404).json({ ok: false, error: "PAYMENT_NOT_FOUND" });
  if (item.tier === "T3" && !item.verified) {
    return res.status(400).json({ ok: false, error: "VERIFY_DOC_FIRST_FOR_TOPSEC" });
  }
  if (!item.verified) {
    item.verified = true;
    item.verifiedAt = Date.now();
  }
  item.approved = true;
  item.approvedAt = Date.now();
  if (!item.issuedKey) {
    item.issuedKey = makeRoomAccessKey(item.roomId);
  }
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  const roomUrl = "/chat.html?room=" + encodeURIComponent(item.roomId) + "&key=" + encodeURIComponent(item.issuedKey);
  res.json({ ok: true, item, roomUrl });
});


// KUR_ECONOMY_JSON_REGISTRY_V1 — persist ONLY ownership & payment queue metadata (never RAM chat/xfer)
const fsNode = require("fs");
const pathNode = require("path");
const ECONOMY_REG_DIR = pathNode.join(__dirname, "data");
const ECONOMY_REG_FILE = pathNode.join(ECONOMY_REG_DIR, "economy-registry.json");

function loadEconomyRegistry() {
  try {
    if (!fsNode.existsSync(ECONOMY_REG_FILE)) return;
    const raw = JSON.parse(fsNode.readFileSync(ECONOMY_REG_FILE, "utf8"));
    if (raw && typeof raw.ownership === "object" && raw.ownership !== null && typeof ROOM_OWNERSHIP !== "undefined") {
      ROOM_OWNERSHIP.clear();
      for (const [k, v] of Object.entries(raw.ownership)) {
        ROOM_OWNERSHIP.set(String(k).toUpperCase(), v);
      }
    }
    if (raw && typeof raw.paymentQueue === "object" && raw.paymentQueue !== null && typeof ADMIN_PAYMENT_QUEUE !== "undefined") {
      ADMIN_PAYMENT_QUEUE.clear();
      for (const [k, v] of Object.entries(raw.paymentQueue)) {
        ADMIN_PAYMENT_QUEUE.set(String(k).toUpperCase(), v);
      }
    }
    if (raw && typeof raw.rentals === "object" && raw.rentals !== null && typeof ROOM_RENTALS !== "undefined") {
      ROOM_RENTALS.clear();
      const now = Date.now();
      for (const [k, v] of Object.entries(raw.rentals)) {
        if (v && Number(v.expiresAt || 0) > now) {
          ROOM_RENTALS.set(String(k).toUpperCase(), v);
        }
      }
    }
  } catch (err) {
    console.error("[economy-registry] load error:", err.message);
  }
}

function saveEconomyRegistry() {
  try {
    fsNode.mkdirSync(ECONOMY_REG_DIR, { recursive: true });
    const payload = {
      version: 1,
      updatedAt: Date.now(),
      ownership: typeof ROOM_OWNERSHIP !== "undefined" ? Object.fromEntries(ROOM_OWNERSHIP.entries()) : {},
      paymentQueue: typeof ADMIN_PAYMENT_QUEUE !== "undefined" ? Object.fromEntries(ADMIN_PAYMENT_QUEUE.entries()) : {},
      rentals: typeof ROOM_RENTALS !== "undefined" ? Object.fromEntries(ROOM_RENTALS.entries()) : {}
    };
    const tmpFile = ECONOMY_REG_FILE + ".tmp." + process.pid;
    fsNode.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), "utf8");
    fsNode.renameSync(tmpFile, ECONOMY_REG_FILE);
  } catch (err) {
    console.error("[economy-registry] save error:", err.message);
  }
}

loadEconomyRegistry();
if (fsNode.existsSync(ECONOMY_REG_DIR) && !fsNode.existsSync(ECONOMY_REG_FILE)) {
  saveEconomyRegistry();
} else if (!fsNode.existsSync(ECONOMY_REG_FILE)) {
  saveEconomyRegistry();
}


// KUR_ADMIN_REVOKE_RENTAL_V1
app.post("/api/admin/rentals/revoke", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const roomId = String((req.body && req.body.roomId) || "").trim().toUpperCase();
  if (!roomId) {
    return res.status(400).json({ ok: false, error: "ROOM_ID_REQUIRED" });
  }
  const existed = typeof ROOM_RENTALS !== "undefined" ? ROOM_RENTALS.delete(roomId) : false;
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  return res.json({ ok: true, roomId, revoked: existed });
});


// KUR_CATALOG_AUTO_LEASE_V1
const KUR_ROOM_CATALOG = [
  ...["ADMIRALERROR","LINUXKILLER","MEGATRON","KRAKEN","WAFFENSS","GESTAPO","SECRET","KUROTOFCA","KUROTOVCA","MARAUDER","AKUSAMORAIDJAK","QUANTIUM","MALIHERA","MAJINO","ZIGFRIT","MUSOLINI","GRENADIRSKI","PANZER1","PANZER2","PANZER3"].map((code, i) => ({
    roomId: "ROOM-" + String(i + 1).padStart(2, "0"),
    tier: "T1",
    label: "ROOM",
    code,
    buyEur: 70,
    rentEurPerDay: null,
    requiresDoc: false
  })),
  ...[["VAULT-01","931HHGR"],["VAULT-02","3489FGW"],["VAULT-03","523HDF2"],["VAULT-04","325HDU"],["VAULT-05","3I25EF"],["VAULT-06","252IFE23"],["VAULT-07","342U324"],["VAULT-08","2346JUT"],["VAULT-09","GREWI342"],["VAULT-10","F09DGW"],["VAULT-11","G9D9DWG"],["VAULT-12","DGIGDW"],["VAULT-13","QWRFE"],["VAULT-14","9F0DSWE9F"]].map(([roomId, code]) => ({
    roomId,
    tier: "T2",
    label: "VAULT",
    code,
    buyEur: 185,
    rentEurPerDay: 2.5,
    requiresDoc: false
  })),
  ...[["TOPSEC-01","739204"],["TOPSEC-02","482915"],["TOPSEC-03","915638"],["TOPSEC-04","204871"],["TOPSEC-05","658392"],["TOPSEC-06","391407"],["TOPSEC-07","846259"],["TOPSEC-08","173940"],["TOPSEC-09","528163"],["TOPSEC-10","964028"],["TOPSEC-11","307581"],["TOPSEC-12","641925"],["TOPSEC-13","882314"],["TOPSEC-14","159746"],["TOPSEC-15","704382"]].map(([roomId, code]) => ({
    roomId,
    tier: "T3",
    label: "TOPSEC",
    code,
    buyEur: null,
    rentEurPerDay: 3.5,
    requiresDoc: true
  }))
];

function purgeExpiredLeases() {
  if (typeof ROOM_RENTALS === "undefined") return false;
  const now = Date.now();
  let changed = false;
  for (const [roomId, lease] of ROOM_RENTALS.entries()) {
    if (!lease || Number(lease.expiresAt || 0) <= now) {
      ROOM_RENTALS.delete(roomId);
      if (typeof RAM_CHAT_ROOMS !== "undefined") RAM_CHAT_ROOMS.delete(roomId);
      if (typeof RAM_XFER_ROOMS !== "undefined") RAM_XFER_ROOMS.delete(roomId);
      changed = true;
    }
  }
  if (changed && typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  return changed;
}

setInterval(purgeExpiredLeases, 30000).unref?.();

app.get("/api/rooms/catalog", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (typeof purgeExpiredLeases === "function") purgeExpiredLeases();
  const now = Date.now();
  const items = KUR_ROOM_CATALOG.map((entry) => {
    const rental = typeof ROOM_RENTALS !== "undefined" ? ROOM_RENTALS.get(entry.roomId) : null;
    const owner = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.get(entry.roomId) : null;
    const active = Boolean(rental && Number(rental.expiresAt || 0) > now);
    const isSold = Boolean(owner && owner.status === "OWNER_ROOT_RED" || owner);
    const spec = KUR_TIER_SPECS[entry.tier] || KUR_TIER_SPECS.T1;
    const promoBuyEur = entry.tier === "T1" ? 16 : entry.buyEur;
    return {
      roomId: entry.roomId,
      tier: entry.tier,
      label: entry.label,
      buyEur: entry.buyEur,
      promoBuyEur,
      rentEurPerDay: entry.rentEurPerDay,
      requiresDoc: entry.requiresDoc,
      occupied: active || isSold,
      rentalActive: active,
      rentalExpiresAt: active ? rental.expiresAt : null,
      upgradedTier: active ? (rental.upgradedTier || entry.tier) : null,
      ownershipStatus: isSold ? "OWNER_ROOT_RED" : "ADMIN_GREEN",
      ownershipColor: isSold ? "red" : "green",
      ownerTokenMasked: isSold && owner.ownerToken ? String(owner.ownerToken).slice(0, 8) + "***" : null,
      subRoomsUsed: isSold && Array.isArray(owner.subRooms) ? owner.subRooms.length : 0,
      maxUsers: spec.maxUsers,
      maxSubRooms: spec.maxSubRooms,
      features: spec.features,
      arniaGuard: true,
      maskedCode: entry.code.slice(0, 2) + "***"
    };
  });
  const redCount = items.filter((x) => x.ownershipStatus === "OWNER_ROOT_RED").length;
  res.json({
    ok: true,
    count: items.length,
    greenCount: items.length - redCount,
    redCount,
    items
  });
});

app.post("/api/rooms/autobuild-claim", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  purgeExpiredLeases();
  const body = req.body || {};
  const tier = String(body.tier || "T2").toUpperCase();
  const days = Math.max(1, Math.min(30, Number(body.days || 1)));
  const accessKey = String(body.accessKey || "").trim();
  const verifyKey = String(body.verifyKey || "").trim();
  const secretCode = String(body.secretCode || "").trim();
  const paymentRef = String(body.paymentRef || "").trim();

  if (!paymentRef || !accessKey || !verifyKey || !secretCode) {
    return res.status(400).json({ ok: false, error: "MISSING_PAYMENT_OR_KEYS" });
  }
  // KUR_AUTOBUILD_PAYGATE_V1
  if (typeof ADMIN_PAYMENT_QUEUE === "undefined") {
    return res.status(503).json({ ok: false, error: "PAYMENT_QUEUE_UNAVAILABLE" });
  }
  const payEntry = Array.from(ADMIN_PAYMENT_QUEUE.values()).find(
    (it) => it && String(it.id || it.paymentRef || "").trim() === paymentRef
  );
  if (!payEntry) {
    return res.status(402).json({ ok: false, error: "PAYMENT_NOT_FOUND", paymentRef });
  }
  if (payEntry.approved !== true && payEntry.status !== "APPROVED") {
    return res.status(402).json({ ok: false, error: "PAYMENT_NOT_APPROVED", paymentRef });
  }
  if (tier === "T3" && payEntry.verified !== true) {
    return res.status(402).json({ ok: false, error: "VERIFY_DOC_FIRST_FOR_TOPSEC", paymentRef });
  }
  if (tier !== "T2" && tier !== "T3") {
    return res.status(400).json({ ok: false, error: "AUTOBUILD_ONLY_T2_T3" });
  }

  const now = Date.now();
  const candidates = KUR_ROOM_CATALOG.filter((c) => c.tier === tier);
  const freeRoom = candidates.find((c) => {
    const r = typeof ROOM_RENTALS !== "undefined" ? ROOM_RENTALS.get(c.roomId) : null;
    const o = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.get(c.roomId) : null;
    const busy = Boolean(r && Number(r.expiresAt || 0) > now) || Boolean(o);
    return !busy;
  });

  if (!freeRoom) {
    return res.status(409).json({ ok: false, error: "NO_FREE_ROOM_IN_TIER", tier });
  }

  const rate = tier === "T3" ? 3.5 : 2.5;
  const upgradedTier = tier === "T2" ? "T3_UPGRADED" : "T3_MAX_UPGRADED";
  const expiresAt = now + days * 86400000;
  const lease = {
    roomId: freeRoom.roomId,
    tier,
    upgradedTier,
    days,
    expiresAt,
    paymentRef,
    verified: true,
    codeMatched: secretCode === freeRoom.code,
    grossEur: Number((days * rate).toFixed(2)),
    autoWipeOnExpire: true,
    assignedAt: now
  };

  if (typeof ROOM_RENTALS !== "undefined") ROOM_RENTALS.set(freeRoom.roomId, lease);
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();

  return res.json({
    ok: true,
    roomId: freeRoom.roomId,
    tier,
    upgradedTier,
    expiresAt,
    url: "/chat.html?room=" + encodeURIComponent(freeRoom.roomId) + "&key=" + encodeURIComponent(accessKey)
  });
});


// KUR_ADMIN_SIM_EXPIRE_V1
app.post("/api/admin/rentals/simulate-expire", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const roomId = String((req.body && req.body.roomId) || "").trim().toUpperCase();
  if (!roomId) {
    return res.status(400).json({ ok: false, error: "ROOM_ID_REQUIRED" });
  }
  const hasRental = typeof ROOM_RENTALS !== "undefined" && ROOM_RENTALS.has(roomId);
  if (hasRental) {
    const current = ROOM_RENTALS.get(roomId);
    ROOM_RENTALS.set(roomId, { ...current, expiresAt: Date.now() - 1000 });
    if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  }
  const purged = typeof purgeExpiredLeases === "function" ? purgeExpiredLeases() : false;
  const stillActive = typeof ROOM_RENTALS !== "undefined" && ROOM_RENTALS.has(roomId);
  return res.json({
    ok: true,
    roomId,
    hadRental: hasRental,
    purged,
    stillActive,
    ramChatCleared: typeof RAM_CHAT_ROOMS === "undefined" ? null : !RAM_CHAT_ROOMS.has(roomId),
    ramXferCleared: typeof RAM_XFER_ROOMS === "undefined" ? null : !RAM_XFER_ROOMS.has(roomId)
  });
});


// KUR_ADMIN_PRUNE_PAYMENTS_V1
app.post("/api/admin/payments/prune-approved", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (typeof ADMIN_PAYMENT_QUEUE === "undefined") {
    return res.status(400).json({ ok: false, error: "PAYMENT_QUEUE_MISSING" });
  }
  const before = ADMIN_PAYMENT_QUEUE.size;
  let removed = 0;
  for (const [id, item] of ADMIN_PAYMENT_QUEUE.entries()) {
    if (item && (item.approved === true || item.status === "APPROVED" || item.status === "REVOKED")) {
      ADMIN_PAYMENT_QUEUE.delete(id);
      removed += 1;
    }
  }
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  return res.json({ ok: true, before, removed, remaining: ADMIN_PAYMENT_QUEUE.size });
});


// KUR_ATOMIC_ECONOMY_REG_V1
function writeEconomyRegistryAtomic(filePath, payload) {
  const dir = require("path").dirname(filePath);
  require("fs").mkdirSync(dir, { recursive: true });
  const tmp = filePath + ".tmp." + process.pid;
  require("fs").writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
  require("fs").renameSync(tmp, filePath);
}


// KUR_PRO_2CLIENT_GATE_V1
const KUR_ROOM_PRESENCE = new Map(); // roomId -> Map(clientId -> { lastSeen, role })

function touchPresence(roomId, clientId) {
  const rid = String(roomId || "").trim().toUpperCase();
  const cid = String(clientId || "").trim();
  if (!rid || !cid) return [];
  const now = Date.now();
  if (!KUR_ROOM_PRESENCE.has(rid)) KUR_ROOM_PRESENCE.set(rid, new Map());
  const peers = KUR_ROOM_PRESENCE.get(rid);
  peers.set(cid, { lastSeen: now });
  for (const [k, v] of peers.entries()) {
    if (now - Number(v?.lastSeen || 0) > 25000) peers.delete(k);
  }
  return Array.from(peers.keys());
}

app.post("/api/rooms/presence", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { room, clientId } = req.body || {};
  const peers = touchPresence(room, clientId);
  return res.json({ ok: true, onlineCount: peers.length, peers });
});

app.get("/api/rooms/session-check", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (typeof purgeExpiredLeases === "function") purgeExpiredLeases();
  const roomId = String(req.query.room || "").trim().toUpperCase();
  const key = String(req.query.key || "").trim();
  const catalogEntry = typeof KUR_ROOM_CATALOG !== "undefined"
    ? KUR_ROOM_CATALOG.find((x) => x.roomId === roomId)
    : null;
  const rental = typeof ROOM_RENTALS !== "undefined" ? ROOM_RENTALS.get(roomId) : null;
  const owner = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.get(roomId) : null;
  const now = Date.now();
  const rentalActive = Boolean(rental && Number(rental.expiresAt || 0) > now);

  let approvedKeyMatch = false;
  if (key && typeof ADMIN_PAYMENT_QUEUE !== "undefined") {
    for (const item of ADMIN_PAYMENT_QUEUE.values()) {
      if (item && item.approved && String(item.roomId || "").toUpperCase() === roomId && String(item.issuedKey || "") === key) {
        approvedKeyMatch = true;
        break;
      }
    }
  }

  return res.json({
    ok: true,
    roomId,
    knownRoom: Boolean(catalogEntry),
    tier: catalogEntry ? catalogEntry.tier : null,
    owner: owner || null,
    rentalActive,
    rentalExpiresAt: rentalActive ? rental.expiresAt : null,
    keyProvided: Boolean(key),
    approvedKeyMatch
  });
});


// KUR_INVITE_GATE_FREE_V1
const KUR_INVITE_TOKENS = new Map(); // token -> { roomId, mode, key, verifyCode, passHash, expiresAt, used }
const KUR_FREE_COOLDOWNS = new Map(); // keyOrRoom -> { lastClaimAt, resetAt }

function hashSecret(v) {
  return crypto.createHash("sha256").update(String(v || "")).digest("hex");
}

app.post("/api/admin/invites/create", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const roomId = String(b.roomId || "ROOM-01").trim().toUpperCase();
  const mode = String(b.mode || "PAID").trim().toUpperCase(); // FREE | PAID | VAULT | TOPSEC
  const ttlMinutes = Math.max(5, Math.min(10080, Number(b.ttlMinutes || 1440)));
  const accessKey = String(b.accessKey || "").trim();
  const verifyCode = String(b.verifyCode || "").trim();
  const password = String(b.password || "").trim();

  if (!accessKey || !verifyCode || !password) {
    return res.status(400).json({ ok: false, error: "KEY_VERIFY_PASS_REQUIRED" });
  }

  const token = crypto.randomBytes(12).toString("hex");
  const expiresAt = Date.now() + ttlMinutes * 60000;
  KUR_INVITE_TOKENS.set(token, {
    roomId,
    mode,
    accessKey,
    verifyCode,
    passHash: hashSecret(password),
    expiresAt,
    used: false
  });

  return res.json({
    ok: true,
    token,
    roomId,
    mode,
    expiresAt,
    invitePath: "/chat.html?room=" + encodeURIComponent(roomId) + "&invite=" + encodeURIComponent(token) + "&gate=1"
  });
});

app.post("/api/rooms/invite-unlock", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const token = String(b.token || "").trim();
  const roomId = String(b.roomId || "").trim().toUpperCase();
  const accessKey = String(b.accessKey || "").trim();
  const verifyCode = String(b.verifyCode || "").trim();
  const password = String(b.password || "").trim();
  const clientId = String(b.clientId || "").trim();

  const inv = KUR_INVITE_TOKENS.get(token);
  if (!inv) return res.status(404).json({ ok: false, error: "INVITE_NOT_FOUND" });
  if (Date.now() > inv.expiresAt) {
    KUR_INVITE_TOKENS.delete(token);
    return res.status(410).json({ ok: false, error: "INVITE_EXPIRED" });
  }
  if (roomId && inv.roomId !== roomId) {
    return res.status(400).json({ ok: false, error: "ROOM_MISMATCH" });
  }
  if (accessKey !== inv.accessKey || verifyCode !== inv.verifyCode || hashSecret(password) !== inv.passHash) {
    const arniaHit = typeof arniaRecordStrike === "function" ? arniaRecordStrike(inv.roomId, "BAD_INVITE_CREDS") : null; return res.status(401).json({ ok: false, error: "INVALID_CREDENTIALS", arnia: arniaHit });
  }

  // FREE: 1 claim na 24h, sled 72h reset na free cikala
  let freeInfo = null;
  if (inv.mode === "FREE") {
    const now = Date.now();
    const dayMs = 24 * 3600 * 1000;
    const resetMs = 72 * 3600 * 1000;
    const bucketKey = inv.roomId + ":" + accessKey;
    const prev = KUR_FREE_COOLDOWNS.get(bucketKey);

    if (prev && now - prev.lastClaimAt < dayMs) {
      const retryAt = prev.lastClaimAt + dayMs;
      return res.status(429).json({
        ok: false,
        error: "FREE_24H_LIMIT",
        retryAt,
        resetAt: prev.resetAt
      });
    }

    const resetAt = (!prev || now >= prev.resetAt) ? (now + resetMs) : prev.resetAt;
    KUR_FREE_COOLDOWNS.set(bucketKey, { lastClaimAt: now, resetAt });
    freeInfo = { claimedAt: now, nextFreeAt: now + dayMs, resetAt };
  }

  if (clientId && typeof touchPresence === "function") {
    touchPresence(inv.roomId, clientId);
  }

  const sessionKey = crypto.randomBytes(16).toString("hex");
  return res.json({
    ok: true,
    roomId: inv.roomId,
    mode: inv.mode,
    sessionKey,
    online: true,
    free: freeInfo
  });
});


// KUR_PROMO_OWNERSHIP_ARNIA_V1
const KUR_TIER_SPECS = {
  FREE: {
    label: "FREE",
    maxUsers: 2,
    maxSubRooms: 0,
    features: ["ram-chat", "1-invite-limit"]
  },
  T1: {
    label: "ROOM_PROMO",
    promoBuyEur: 16,
    regularBuyEur: 70,
    maxUsers: 25,
    maxSubRooms: 5,
    features: ["reprogram", "hide-members", "multi-user", "subchats", "limited-subrent-5", "arnia-guard"]
  },
  T2: {
    label: "VAULT",
    buyEur: 185,
    rentEurPerDay: 2.5,
    maxUsers: 1000,
    maxSubRooms: 500,
    features: ["live-voice", "video", "images", "files", "crypto-tokens", "scripts", "reprogram", "hide-members", "subchats", "subrent-500-pairs", "arnia-guard"]
  },
  T3: {
    label: "TOPSEC",
    buyEur: null,
    rentEurPerDay: 3.5,
    maxUsers: 1000,
    maxSubRooms: 500,
    features: ["live-voice", "video", "images", "files", "crypto-tokens", "scripts", "reprogram", "hide-members", "subchats", "subrent-500-pairs", "arnia-guard-strict"]
  }
};

// Arnia Guard state (RAM only)
const KUR_ARNIA_STATE = {
  botName: "ARNIA-GUARD",
  engineHook: "OLLAMA_QWEN25_READY",
  threshold: 5,
  strikesByRoom: new Map(),
  lastWipeAt: null,
  lastWipeReason: null,
  totalWipes: 0
};

function arniaExecutePanicWipe(reason, roomScope) {
  const cleared = [];
  if (typeof RAM_CHAT_ROOMS !== "undefined" && RAM_CHAT_ROOMS && typeof RAM_CHAT_ROOMS.clear === "function") {
    RAM_CHAT_ROOMS.clear();
    cleared.push("RAM_CHAT_ROOMS");
  }
  if (typeof RAM_XFER_ROOMS !== "undefined" && RAM_XFER_ROOMS && typeof RAM_XFER_ROOMS.clear === "function") {
    RAM_XFER_ROOMS.clear();
    cleared.push("RAM_XFER_ROOMS");
  }
  if (typeof KUR_ROOM_PRESENCE !== "undefined" && KUR_ROOM_PRESENCE && typeof KUR_ROOM_PRESENCE.clear === "function") {
    KUR_ROOM_PRESENCE.clear();
    cleared.push("KUR_ROOM_PRESENCE");
  }
  if (typeof KUR_INVITE_TOKENS !== "undefined" && KUR_INVITE_TOKENS && typeof KUR_INVITE_TOKENS.clear === "function") {
    KUR_INVITE_TOKENS.clear();
    cleared.push("KUR_INVITE_TOKENS");
  }
  KUR_ARNIA_STATE.strikesByRoom.clear();
  KUR_ARNIA_STATE.lastWipeAt = Date.now();
  KUR_ARNIA_STATE.lastWipeReason = String(reason || "MANUAL_OR_INTRUSION") + (roomScope ? " [" + roomScope + "]" : "");
  KUR_ARNIA_STATE.totalWipes += 1;
  return { wipedAt: KUR_ARNIA_STATE.lastWipeAt, reason: KUR_ARNIA_STATE.lastWipeReason, cleared };
}

function arniaRecordStrike(roomId, reason) {
  const rid = String(roomId || "GLOBAL").trim().toUpperCase();
  const next = (KUR_ARNIA_STATE.strikesByRoom.get(rid) || 0) + 1;
  KUR_ARNIA_STATE.strikesByRoom.set(rid, next);
  if (next >= KUR_ARNIA_STATE.threshold) {
    return { triggeredWipe: true, strikes: next, wipe: arniaExecutePanicWipe("INTRUSION_THRESHOLD:" + reason, rid) };
  }
  return { triggeredWipe: false, strikes: next, remaining: KUR_ARNIA_STATE.threshold - next };
}

app.get("/api/rooms/tiers", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, tiers: KUR_TIER_SPECS, arniaBot: KUR_ARNIA_STATE.botName });
});

app.get("/api/admin/rooms/ownership", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const owned = [];
  if (typeof ROOM_OWNERSHIP !== "undefined") {
    for (const [roomId, rec] of ROOM_OWNERSHIP.entries()) {
      if (!rec) continue;
      owned.push({
        roomId,
        status: rec.status || "OWNER_ROOT_RED",
        tier: rec.tier || "T1",
        ownerTag: rec.ownerTag || "CLIENT",
        ownerToken: rec.ownerToken || null,
        priceEur: rec.priceEur || null,
        soldAt: rec.soldAt || null,
        maxUsers: rec.maxUsers || 25,
        maxSubRooms: rec.maxSubRooms || 5,
        subRoomsCount: Array.isArray(rec.subRooms) ? rec.subRooms.length : 0,
        arniaGuard: rec.arniaGuard || { enabled: true, mode: "RAM_KILLSWITCH" },
        config: rec.config || {}
      });
    }
  }
  const totalCatalog = typeof KUR_ROOM_CATALOG !== "undefined" ? KUR_ROOM_CATALOG.length : 49;
  res.json({
    ok: true,
    greenCount: Math.max(0, totalCatalog - owned.length),
    redCount: owned.length,
    owned
  });
});

app.post("/api/admin/rooms/sell-promo", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const cryptoMod = require("crypto");
  const b = req.body || {};
  const roomId = String(b.roomId || "").trim().toUpperCase();
  const ownerTag = String(b.ownerTag || "BUYER").trim().slice(0, 48);
  const catalogEntry = typeof KUR_ROOM_CATALOG !== "undefined" ? KUR_ROOM_CATALOG.find((x) => x.roomId === roomId) : null;
  if (!catalogEntry) {
    return res.status(404).json({ ok: false, error: "ROOM_NOT_IN_CATALOG", roomId });
  }
  if (catalogEntry.tier === "T3") {
    return res.status(400).json({ ok: false, error: "TOPSEC_IS_RENT_ONLY" });
  }
  if (typeof ROOM_OWNERSHIP !== "undefined" && ROOM_OWNERSHIP.has(roomId)) {
    return res.status(409).json({ ok: false, error: "ROOM_ALREADY_ROOT_RED", roomId });
  }

  const spec = KUR_TIER_SPECS[catalogEntry.tier] || KUR_TIER_SPECS.T1;
  const priceEur = b.priceEur !== undefined && b.priceEur !== ""
    ? Number(b.priceEur)
    : (catalogEntry.tier === "T1" ? 16 : 185);
  const ownerToken = "OWN-" + cryptoMod.randomBytes(8).toString("hex").toUpperCase();

  const record = {
    roomId,
    tier: catalogEntry.tier,
    status: "OWNER_ROOT_RED",
    ownerTag,
    ownerToken,
    priceEur,
    promo: catalogEntry.tier === "T1" && priceEur === 16,
    soldAt: Date.now(),
    maxUsers: spec.maxUsers,
    maxSubRooms: spec.maxSubRooms,
    features: spec.features,
    subRooms: [],
    config: {
      customTitle: roomId + " (ROOT)",
      hideMembers: true,
      allowOwnerMultiAdd: true,
      voiceEnabled: catalogEntry.tier !== "T1",
      mediaScriptsCrypto: catalogEntry.tier !== "T1"
    },
    arniaGuard: {
      enabled: true,
      botName: "ARNIA-GUARD",
      mode: "RAM_KILLSWITCH",
      qwen25Hook: "PENDING_LOCAL_OLLAMA"
    }
  };

  if (typeof ROOM_OWNERSHIP !== "undefined") ROOM_OWNERSHIP.set(roomId, record);
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();

  return res.json({
    ok: true,
    record,
    ownerUrl: "/chat.html?room=" + encodeURIComponent(roomId) + "&ownerToken=" + encodeURIComponent(ownerToken)
  });
});

app.post("/api/admin/rooms/reclaim", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const roomId = String((req.body && req.body.roomId) || "").trim().toUpperCase();
  if (!roomId) return res.status(400).json({ ok: false, error: "ROOM_ID_REQUIRED" });
  const existed = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.delete(roomId) : false;
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  return res.json({ ok: true, roomId, returnedToGreen: existed });
});

app.post("/api/rooms/owner/config", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const roomId = String(b.roomId || "").trim().toUpperCase();
  const ownerToken = String(b.ownerToken || "").trim();
  const rec = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.get(roomId) : null;
  if (!rec || !rec.ownerToken || rec.ownerToken !== ownerToken) {
    const strike = arniaRecordStrike(roomId, "BAD_OWNER_TOKEN_CONFIG");
    return res.status(403).json({ ok: false, error: "INVALID_OWNER_TOKEN", arnia: strike });
  }
  rec.config = {
    ...(rec.config || {}),
    customTitle: b.customTitle ? String(b.customTitle).slice(0, 64) : (rec.config && rec.config.customTitle) || roomId,
    hideMembers: b.hideMembers !== undefined ? Boolean(b.hideMembers) : Boolean(rec.config && rec.config.hideMembers),
    allowOwnerMultiAdd: b.allowOwnerMultiAdd !== undefined ? Boolean(b.allowOwnerMultiAdd) : true,
    voiceEnabled: rec.tier === "T1" ? false : (b.voiceEnabled !== undefined ? Boolean(b.voiceEnabled) : true)
  };
  ROOM_OWNERSHIP.set(roomId, rec);
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  return res.json({ ok: true, roomId, config: rec.config, maxUsers: rec.maxUsers, maxSubRooms: rec.maxSubRooms });
});

app.post("/api/rooms/subrooms/list", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const roomId = String(b.roomId || "").trim().toUpperCase();
  const ownerToken = String(b.ownerToken || "").trim();
  const rec = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.get(roomId) : null;
  if (!rec || !rec.ownerToken || rec.ownerToken !== ownerToken) {
    return res.status(403).json({ ok: false, error: "INVALID_OWNER_TOKEN" });
  }
  const subs = Array.isArray(rec.subRooms) ? rec.subRooms : [];
  return res.json({
    ok: true,
    roomId,
    tier: rec.tier,
    maxUsers: rec.maxUsers,
    maxSubRooms: rec.maxSubRooms,
    used: subs.length,
    remaining: Math.max(0, (rec.maxSubRooms || 0) - subs.length),
    config: rec.config || {},
    subRooms: subs
  });
});

app.post("/api/rooms/subrooms/create", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const cryptoMod = require("crypto");
  const b = req.body || {};
  const roomId = String(b.roomId || "").trim().toUpperCase();
  const ownerToken = String(b.ownerToken || "").trim();
  const subName = String(b.subName || "SUB").trim().slice(0, 32);
  const rentEur = Math.max(0, Number(b.rentEur || 0));
  const hideMembers = b.hideMembers !== undefined ? Boolean(b.hideMembers) : true;
  const maxPeople = Math.max(2, Number(b.maxPeople || 2));

  const rec = typeof ROOM_OWNERSHIP !== "undefined" ? ROOM_OWNERSHIP.get(roomId) : null;
  if (!rec || !rec.ownerToken || rec.ownerToken !== ownerToken) {
    const strike = arniaRecordStrike(roomId, "BAD_OWNER_TOKEN_SUBROOM");
    return res.status(403).json({ ok: false, error: "INVALID_OWNER_TOKEN", arnia: strike });
  }
  if (!Array.isArray(rec.subRooms)) rec.subRooms = [];
  const cap = Number(rec.maxSubRooms || 5);
  if (rec.subRooms.length >= cap) {
    return res.status(409).json({ ok: false, error: "SUBROOM_LIMIT_REACHED", maxSubRooms: cap });
  }
  const clampedPeople = Math.min(maxPeople, Number(rec.maxUsers || 25));
  const subId = roomId + "-S" + String(rec.subRooms.length + 1).padStart(3, "0");
  const subKey = cryptoMod.randomBytes(6).toString("hex").toUpperCase();
  const sub = {
    subId,
    subName,
    subKey,
    maxPeople: clampedPeople,
    hideMembers,
    rentEur,
    createdAt: Date.now(),
    inviteUrl: "/chat.html?room=" + encodeURIComponent(subId) + "&key=" + encodeURIComponent(subKey)
  };
  rec.subRooms.push(sub);
  ROOM_OWNERSHIP.set(roomId, rec);
  if (typeof saveEconomyRegistry === "function") saveEconomyRegistry();
  return res.json({ ok: true, roomId, sub, remaining: cap - rec.subRooms.length });
});

app.get("/api/admin/arnia/status", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    botName: KUR_ARNIA_STATE.botName,
    engineHook: KUR_ARNIA_STATE.engineHook,
    threshold: KUR_ARNIA_STATE.threshold,
    totalWipes: KUR_ARNIA_STATE.totalWipes,
    lastWipeAt: KUR_ARNIA_STATE.lastWipeAt,
    lastWipeReason: KUR_ARNIA_STATE.lastWipeReason,
    activeStrikes: Object.fromEntries(KUR_ARNIA_STATE.strikesByRoom.entries())
  });
});

app.post("/api/admin/arnia/panic-wipe", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const reason = String((req.body && req.body.reason) || "ADMIN_PANIC_BUTTON");
  const result = arniaExecutePanicWipe(reason, "ALL_ROOMS");
  return res.json({ ok: true, bot: KUR_ARNIA_STATE.botName, ...result });
});

// replaced by KUR_ARNIA_QWEN_BRIDGE_V1


// KUR_ARNIA_QWEN_BRIDGE_V1
const KUR_OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const KUR_ARNIA_MODEL = process.env.ARNIA_QWEN_MODEL || "qwen2.5:7b";

async function arniaInspectWithQwen(payload) {
  const roomId = String((payload && payload.roomId) || "GLOBAL").trim().toUpperCase();
  const reason = String((payload && payload.reason) || "SUSPICIOUS_ACTIVITY").slice(0, 120);
  const attempts = Number((payload && payload.attempts) || 1);

  const heuristicThreat =
    attempts >= 4 ||
    /brute|scan|sql|union|select|drop|script|admin-dashboard|token_dump|exploit/i.test(reason);

  let qwenVerdict = { online: false, risk: heuristicThreat ? "HIGH" : "MEDIUM", action: heuristicThreat ? "WIPE" : "MONITOR" };

  try {
    if (typeof fetch === "function") {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1600);
      const prompt =
        "Return ONLY compact JSON with keys risk (LOW|MEDIUM|HIGH) and action (ALLOW|MONITOR|WIPE). " +
        "Event: room=" + roomId + ", reason=" + reason + ", attempts=" + attempts;

      const resp = await fetch(KUR_OLLAMA_URL + "/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: KUR_ARNIA_MODEL,
          prompt,
          stream: false,
          options: { temperature: 0.1 }
        })
      });
      clearTimeout(timer);

      if (resp.ok) {
        const data = await resp.json();
        const rawTxt = String((data && data.response) || "");
        const match = rawTxt.match(/\{[\s\S]*?\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          qwenVerdict = {
            online: true,
            model: KUR_ARNIA_MODEL,
            risk: ["LOW", "MEDIUM", "HIGH"].includes(String(parsed.risk || "").toUpperCase())
              ? String(parsed.risk).toUpperCase()
              : qwenVerdict.risk,
            action: ["ALLOW", "MONITOR", "WIPE"].includes(String(parsed.action || "").toUpperCase())
              ? String(parsed.action).toUpperCase()
              : qwenVerdict.action
          };
        } else {
          qwenVerdict.online = true;
          qwenVerdict.model = KUR_ARNIA_MODEL;
        }
      }
    }
  } catch {
    // Fallback to RAM heuristic when Ollama is offline
  }

  if (typeof KUR_ARNIA_STATE !== "undefined") {
    KUR_ARNIA_STATE.engineHook = qwenVerdict.online ? ("OLLAMA:" + KUR_ARNIA_MODEL) : "OLLAMA_OFFLINE_FALLBACK";
  }

  if (qwenVerdict.action === "WIPE" && typeof arniaExecutePanicWipe === "function") {
    const wipe = arniaExecutePanicWipe("QWEN_ARNIA_WIPE:" + reason, roomId);
    return { ok: true, wiped: true, qwenVerdict, wipe };
  }

  const strike = typeof arniaRecordStrike === "function"
    ? arniaRecordStrike(roomId, "QWEN:" + reason)
    : { triggeredWipe: false };
  return { ok: true, wiped: Boolean(strike.triggeredWipe), qwenVerdict, strike };
}

app.post("/api/admin/arnia/qwen-scan", requireAdminExpress, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const result = await arniaInspectWithQwen({
    roomId: b.roomId || "GLOBAL",
    reason: b.reason || "MANUAL_QWEN_AUDIT",
    attempts: Number(b.attempts || 1)
  });
  return res.json(result);
});

app.post("/api/rooms/arnia/report-attempt", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const result = await arniaInspectWithQwen({
    roomId: b.roomId || "GLOBAL",
    reason: b.reason || "SUSPICIOUS_ACCESS",
    attempts: Number(b.attempts || 1)
  });
  return res.json({ ok: true, bot: "ARNIA-GUARD", ...result });
});


// KUR_TG_WEBHOOK_STARS_V1
const KUR_TG_WEBHOOK_SECRET = String(process.env.KOF_WEBHOOK_SECRET || "").trim();

app.get("/api/admin/stars/summary", requireAdminExpress, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const fsMod = require("fs");
  const pathMod = require("path");
  const regPath = pathMod.join(process.cwd(), "data", "economy-registry.json");
  let reg = { starsLedger: [], rentals: {}, ownership: {} };
  try {
    if (fsMod.existsSync(regPath)) reg = JSON.parse(fsMod.readFileSync(regPath, "utf8"));
  } catch {}
  const ledger = Array.isArray(reg.starsLedger) ? reg.starsLedger : [];
  const totalStars = ledger.reduce((acc, x) => acc + Number(x.stars || 0), 0);
  const totalEur = ledger.reduce((acc, x) => acc + Number(x.eur || 0), 0);
  return res.json({
    ok: true,
    count: ledger.length,
    totalStars,
    totalEur: Number(totalEur.toFixed(2)),
    recent: ledger.slice(-15).reverse()
  });
});

app.get("/api/telegram/webhook", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, method: "POST_ONLY", endpoint: "/api/telegram/webhook" });
});

app.post("/api/telegram/webhook", async (req, res) => {
  if (KUR_TG_WEBHOOK_SECRET) {
    const hdr = String(req.headers["x-telegram-bot-api-secret-token"] || "");
    if (hdr !== KUR_TG_WEBHOOK_SECRET) {
      return res.status(401).json({ ok: false, error: "BAD_WEBHOOK_SECRET" });
    }
  }
  const update = req.body || {};
  try {
    const botToken = String(process.env.KOF_BOT_TOKEN || "").trim();
    if (botToken && update.pre_checkout_query) {
      await fetch("https://api.telegram.org/bot" + botToken + "/answerPreCheckoutQuery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pre_checkout_query_id: update.pre_checkout_query.id, ok: true })
      });
    }
    if (update.message && update.message.successful_payment) {
      const sp = update.message.successful_payment;
      const fsMod = require("fs");
      const pathMod = require("path");
      const regPath = pathMod.join(process.cwd(), "data", "economy-registry.json");
      let reg = { rentals: {}, ownership: {}, paymentQueue: {}, starsLedger: [] };
      try {
        if (fsMod.existsSync(regPath)) reg = JSON.parse(fsMod.readFileSync(regPath, "utf8"));
      } catch {}
      reg.starsLedger = Array.isArray(reg.starsLedger) ? reg.starsLedger : [];
      const chargeId = sp.telegram_payment_charge_id || ("WH-" + Date.now());
      if (!reg.starsLedger.some((x) => x && x.id === chargeId)) {
        reg.starsLedger.push({
          id: chargeId,
          tgUserId: update.message.from && update.message.from.id,
          stars: Number(sp.total_amount || 0),
          currency: sp.currency || "XTR",
          payload: sp.invoice_payload || "",
          source: "WEBHOOK",
          createdAt: Date.now()
        });
        if (typeof writeEconomyRegistryAtomic === "function") {
          writeEconomyRegistryAtomic(regPath, reg);
        } else {
          fsMod.writeFileSync(regPath, JSON.stringify(reg, null, 2), "utf8");
        }
      }
    }
  } catch {}
  return res.json({ ok: true });
});
