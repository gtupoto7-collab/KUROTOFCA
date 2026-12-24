const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const WebSocket = require("ws");

const PORT = Number(process.env.PORT || 3088);
const PUBLIC_DIR = path.join(__dirname, "public");

const ADMIN_KEYS = new Set([
  "ADMIRALERROR!^%@#$*&:>:ppp:{{%&^$$%+=-0)"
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
  return crypto
    .createHash("sha256")
    .update(String(k).trim())
    .digest("hex")
    .slice(0, 16);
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

const ADMIN_ROOM_ID = "ADMIN_INNER_CIRCLE";
ROOM_REGISTRY.set(ADMIN_ROOM_ID, {
  id: ADMIN_ROOM_ID,
  tier: "ADMIN",
  label: "ADMIN-DASHBOARD",
  history: [],
  clients: new Set()
});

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
  for (const client of room.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(raw);
    }
  }
}


const SUBROOMS = new Map();

function normalizeCode6(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .slice(0, 6);
}

function getSubRoom(parentRoomId, code6) {
  const key = `${parentRoomId}::${code6}`;
  if (!SUBROOMS.has(key)) {
    SUBROOMS.set(key, {
      key,
      parentRoomId,
      code6,
      history: [],
      clients: new Set()
    });
  }
  return SUBROOMS.get(key);
}

function broadcastSubRoom(subRoom, payload) {
  const raw = JSON.stringify(payload);
  for (const c of subRoom.clients) {
    if (c.readyState === WebSocket.OPEN) {
      c.send(raw);
    }
  }
}

function syncCode6Status(parentRoomId, code6) {
  if (!code6) return;
  const sub = getSubRoom(parentRoomId, code6);
  const count = sub.clients.size;
  const matched = count >= 2;
  broadcastSubRoom(sub, {
    type: "code6_status",
    code6,
    count,
    matched,
    history: matched ? sub.history : []
  });
}


const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8"
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  let filePath = path.join(PUBLIC_DIR, urlPath === "/" ? "index.html" : urlPath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocket.Server({ server });

wss.on("connection", (ws) => {
  ws.authed = false;
  ws.roomId = null;
  ws.isAdmin = false;
  ws.user = "ANON";

  ws.on("message", (raw) => {
    let data;
    try {
      data = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (data.type === "auth") {
      const resolved = resolveAuth(data.pass);
      if (!resolved) {
        ws.send(JSON.stringify({ type: "auth_fail" }));
        return;
      }

      if (ws.roomId && ROOM_REGISTRY.has(ws.roomId)) {
        ROOM_REGISTRY.get(ws.roomId).clients.delete(ws);
      if (ws.subCode6) {
        const prevSub = getSubRoom(ws.roomId, ws.subCode6);
        prevSub.clients.delete(ws);
        syncCode6Status(ws.roomId, ws.subCode6);
      }
      }

      ws.authed = true;
      ws.roomId = resolved.room.id;
      ws.isAdmin = resolved.isAdmin;
      ws.user = String(data.user || (resolved.isAdmin ? "ADMIN" : "ANON")).slice(0, 24);
      resolved.room.clients.add(ws);
      ws.subCode6 = "";

      ws.send(
        JSON.stringify({
          type: "auth_ok",
          tier: resolved.room.tier,
          label: resolved.room.label,
          isAdmin: resolved.isAdmin,
          history: resolved.room.history,
          rooms: resolved.isAdmin ? getAdminStats() : undefined
        })
      );
      return;
    }

    if (!ws.authed || !ws.roomId) {
      ws.send(JSON.stringify({ type: "auth_fail" }));
      return;
    }

    const room = ROOM_REGISTRY.get(ws.roomId);
    if (!room) return;

    if (data.type === "set_code6") {
      const code6 = normalizeCode6(data.code6);
      const prevCode = ws.subCode6;
      if (prevCode && prevCode !== code6) {
        const prevSub = getSubRoom(room.id, prevCode);
        prevSub.clients.delete(ws);
        syncCode6Status(room.id, prevCode);
      }
      ws.subCode6 = code6;
      if (!code6) {
        ws.send(JSON.stringify({ type: "code6_status", code6: "", count: 0, matched: false, history: [] }));
        return;
      }
      const sub = getSubRoom(room.id, code6);
      sub.clients.add(ws);
      syncCode6Status(room.id, code6);
      return;
    }

    if (data.type === "msg") {
      if (!ws.isAdmin) {
        const code6 = normalizeCode6(ws.subCode6);
        if (code6.length !== 6) {
          ws.send(JSON.stringify({ type: "code6_status", code6, count: 0, matched: false, error: "NEED_6_CHARS" }));
          return;
        }
        const sub = getSubRoom(room.id, code6);
        if (sub.clients.size < 2) {
          ws.send(JSON.stringify({ type: "code6_status", code6, count: sub.clients.size, matched: false, error: "WAITING_MATCH" }));
          return;
        }
        const text = String(data.text || "").trim().slice(0, 2000);
        if (!text) return;
        const entry = { user: ws.user, text, ts: Date.now() };
        sub.history.push(entry);
        if (sub.history.length > 200) sub.history.shift();
        broadcastSubRoom(sub, { type: "msg", ...entry });
        return;
      }
      const text = String(data.text || "").trim().slice(0, 2000);
      if (!text) return;
      const entry = {
        user: ws.user,
        text,
        ts: Date.now()
      };
      room.history.push(entry);
      if (room.history.length > 200) room.history.shift();
      broadcastRoom(room.id, { type: "msg", ...entry });
      return;
    }

    if (data.type === "clear_all") {
      room.history = [];
      broadcastRoom(room.id, { type: "cleared" });
      return;
    }

    if (data.type === "admin_wipe" && ws.isAdmin && data.targetRoomId) {
      const target = ROOM_REGISTRY.get(String(data.targetRoomId));
      if (target) {
        target.history = [];
        broadcastRoom(target.id, { type: "cleared" });
        ws.send(JSON.stringify({ type: "admin_stats", rooms: getAdminStats() }));
      }
      return;
    }

    if (data.type === "admin_stats" && ws.isAdmin) {
      ws.send(JSON.stringify({ type: "admin_stats", rooms: getAdminStats() }));
    }
  });

  ws.on("close", () => {
    if (ws.roomId && ROOM_REGISTRY.has(ws.roomId)) {
      ROOM_REGISTRY.get(ws.roomId).clients.delete(ws);
    }
  });
});

server.listen(PORT, () => {
  console.log(`KUROTOFCA server listening on :${PORT}`);
});
